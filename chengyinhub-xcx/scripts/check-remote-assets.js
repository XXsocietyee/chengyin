#!/usr/bin/env node
'use strict'
// 线上图片 / 视频地址体检(2026-12-09):小程序代码里引用的 OSS 与静态资源地址逐个 HEAD,404 即报。
// 起因:圣诞寻树 3 张树照片 + 章节门 2 张针织底图从没上传,玩家看到空白,直到人工逐个请求才发现。
//
// 收集三类地址:
//   1) 代码里写死的完整地址;
//   2) 「常量 = 'https://…/'」+ 「常量 + '文件名'」拼出来的地址(章节门针织图等);
//   3) 首页圣诞片 / 开屏广告 / 行动横幅 —— 直接 require 模块读它们导出的列表(与运行时同一份);
//      圣诞寻树图鉴:img 基址 + 每棵树的图片名 + .jpg。
// 用法:node scripts/check-remote-assets.js [--list]   (--list 只列地址不请求)
const fs = require('fs')
const path = require('path')
const { execFile } = require('child_process')

const ROOT = path.resolve(__dirname, '..')
const HOSTS = /^https:\/\/(www\.chengyinhub\.com|chengyin-oss\.oss-cn-shanghai\.aliyuncs\.com)\//
const EXT = /\.(png|jpe?g|webp|gif|svg|mp4|mp3|m4a|aac|wav)$/i
const SKIP = new Set(['node_modules', 'miniprogram_npm', 'tests', 'scripts', 'docs', '.git'])

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name) || e.name.startsWith('.')) continue
    const full = path.join(dir, e.name)
    if (e.isDirectory()) walk(full, out)
    else if (/\.(js|json|wxml|wxss|wxs)$/.test(e.name)) out.push(full)
  }
  return out
}

function collect() {
  const urls = new Map() // url -> first file that uses it
  const add = (u, f) => { if (HOSTS.test(u) && EXT.test(u.split('?')[0]) && !urls.has(u)) urls.set(u, path.relative(ROOT, f)) }
  for (const f of walk(ROOT)) {
    const src = fs.readFileSync(f, 'utf8')
    for (const m of src.matchAll(/https:\/\/[^\s'"`)\\]+/g)) add(m[0], f)
    // const X_BASE = 'https://…/';  … X_BASE + 'name.jpg'
    for (const b of src.matchAll(/(?:const|let|var)\s+(\w+)\s*=\s*'(https:\/\/[^']+\/)'/g)) {
      const re = new RegExp('\\b' + b[1] + "\\s*\\+\\s*'([^']+)'", 'g')
      for (const m of src.matchAll(re)) add(b[2] + m[1], f)
    }
  }
  // 运行时拼出来的列表:按小程序环境最小桩 require,读真导出
  global.wx = global.wx || { getStorageSync: () => '', getSystemInfoSync: () => ({}), getAccountInfoSync: () => ({ miniProgram: { envVersion: 'release' } }) }
  global.getApp = global.getApp || (() => ({ globalData: {} }))
  try {
    const xm = require(path.join(ROOT, 'utils/index/home-xmas.js'))
    for (const c of [].concat(xm.CLIPS || [], xm.ADS || [])) { add(c.src, 'utils/index/home-xmas.js'); add(c.poster, 'utils/index/home-xmas.js') }
  } catch (e) { console.error('home-xmas.js 读不出:' + e.message); process.exitCode = 2 }
  try {
    const book = require(path.join(ROOT, 'subpackageJourney/pages/xmas/xmas-book.js'))
    for (const city of Object.values(book.cities || {})) {
      for (const t of Object.values(city.t || {})) if (Array.isArray(t) && t[1]) add(book.img + t[1] + '.jpg', 'subpackageJourney/pages/xmas/xmas-book.js')
    }
  } catch (e) { console.error('xmas-book.js 读不出:' + e.message); process.exitCode = 2 }
  return urls
}

// 用 curl 发 HEAD:CI 与本机都走系统代理(Node 自带 https 不读 HTTPS_PROXY)
function head(url) {
  return new Promise((resolve) => {
    execFile('curl', ['-s', '-o', '/dev/null', '-I', '-m', '20', '--retry', '2', '--retry-all-errors', '-w', '%{http_code}', url],
      (err, out) => resolve(Number(String(out || '').trim()) || 0))
  })
}

async function main() {
  const urls = collect()
  if (process.argv.includes('--list')) { for (const [u, f] of urls) console.log(u + '  <- ' + f); return }
  const bad = []
  const list = [...urls]
  for (let i = 0; i < list.length; i += 8) {
    const batch = list.slice(i, i + 8)
    const codes = await Promise.all(batch.map(([u]) => head(u)))
    batch.forEach(([u, f], k) => { if (codes[k] !== 200) bad.push({ code: codes[k], url: u, file: f }) })
  }
  console.log('checked ' + list.length + ' remote assets; missing ' + bad.length)
  for (const b of bad) console.log((b.code || 'ERR') + '  ' + b.url + '  <- ' + b.file)
  if (bad.length) process.exitCode = 1
}

main()
