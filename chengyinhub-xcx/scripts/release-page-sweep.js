#!/usr/bin/env node
'use strict'
// 发版前真机环境体检(2026-12-09):在微信开发者工具里把 app.json 的每一页打开一遍,收运行时报错。
//
// 为什么要有它:单测跑在 Node 里,很多只在微信运行时出现的错测不出来 —— 例如 Behavior() 在微信里返回标识串,
// behaviors/count-pop.js 往上挂属性在严格模式抛错,cy-badge 整个加载失败、所有页签角标消失(#230),2 万条单测全绿。
//
// 用法(在 Mac 上,开发者工具已登录):
//   1. 打开自动化端口(用自己的端口,别占业主窗口):
//      /Applications/wechatwebdevtools.app/Contents/MacOS/cli auto --project <小程序目录或其副本> --auto-port 9487 --trust-project
//   2. node scripts/release-page-sweep.js [--ws ws://127.0.0.1:9487] [--wait 2500]
//   结果写 scripts/prerelease-sweep-result.json;有页面报运行时错误 → 退出码 1。
// 只看「代码坏了」这一类:TypeError / ReferenceError / 组件找不到 / 栈溢出等;接口 401、空数据之类不算。
// 不带业务参数打开页面,只能覆盖加载期;页面里的交互仍要走查。
const fs = require('fs')
const path = require('path')
const automator = require('miniprogram-automator')

const ROOT = path.resolve(__dirname, '..')
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d }
const WS = arg('--ws', process.env.WS_ENDPOINT || 'ws://127.0.0.1:9487')
const WAIT = Number(arg('--wait', 2500))
const BAD = /TypeError|ReferenceError|SyntaxError|is not defined|is not a function|Cannot read prop|Cannot create property|Component is not found|not found in path|Maximum call stack|RangeError/
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

async function main() {
  const app = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8'))
  const tabs = new Set(((app.tabBar && app.tabBar.list) || []).map((t) => t.pagePath))
  const pages = app.pages.concat(...(app.subPackages || app.subpackages || []).map((s) => s.pages.map((p) => s.root.replace(/\/$/, '') + '/' + p)))
  const mp = await automator.connect({ wsEndpoint: WS })
  let cur = null
  const errs = {}
  const rec = (t) => { if (cur && BAD.test(t)) (errs[cur] = errs[cur] || []).push(t.replace(/\s+/g, ' ').slice(0, 300)) }
  mp.on('console', (m) => { if (m.type === 'error' || m.type === 'warn') rec((m.args || []).map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ')) })
  mp.on('exception', (e) => rec('EXC ' + (e.message || '') + ' ' + String(e.stack || '').split('\n').slice(0, 2).join(' ')))
  await mp.evaluate(() => { const a = getApp(); if (a && a.resolvePrivacyAuthorization) a.resolvePrivacyAuthorization({ event: 'agree' }); return 1 })
  const results = []
  for (const p of pages) {
    cur = '/' + p
    let detail = ''
    try { await Promise.race([tabs.has(p) ? mp.switchTab('/' + p) : mp.reLaunch('/' + p), wait(12000)]) } catch (e) { detail = 'navigate: ' + e.message }
    await wait(WAIT)
    const list = errs[cur] || []
    results.push({ page: cur, status: list.length ? 'FAIL' : 'PASS', detail: detail || list.slice(0, 3).join(' | '), errors: list.length, warns: 0 })
  }
  mp.disconnect()
  const fail = results.filter((r) => r.status === 'FAIL')
  const out = { total: results.length, pass: results.length - fail.length, redirect: 0, fail: fail.length, pagesWithErrors: fail.length, results }
  fs.writeFileSync(path.join(__dirname, 'prerelease-sweep-result.json'), JSON.stringify(out, null, 2) + '\n')
  console.log('opened ' + results.length + ' pages; with runtime errors: ' + fail.length)
  for (const f of fail) console.log('  ' + f.page + '  ' + f.detail)
  if (fail.length) process.exitCode = 1
}

main().catch((e) => { console.error('sweep failed: ' + e.message); process.exitCode = 2 })
