#!/usr/bin/env node
'use strict'
// 从开局玩到纪念卡。node chengyinhub-xcx/tests/playrun/e2e/walk.js [--case 全赢] [--log] [--selftest]
// 退出码：1 有没过的；2 没有没过的，但有未交付或未验的；0 全过
const path = require('path'), { spawnSync } = require('child_process')
const { ROOT, find, boot } = require('./contract.js'), { Bad } = require('./player.js'), CASES = require('./cases.js')
const arg = (k) => { const i = process.argv.indexOf(k); return i < 0 ? '' : process.argv[i + 1] || '1' }

// 真页面：pages/play 加 run-stage 对着同一个假服务器走，story-page/page.test.js 里同名的测试过了才算过
const PARTS = [
  ['每一步演对的组件、先后不乱、没掷完不露点数', '真页面从开局走到结局'],
  ['断网不自动重发，能先读正文', '断网进来'],
  ['组件演到一半杀掉重进', '关掉重进'],
  ['没配置的旧主题：不取分包、不挂组件、不发 /run/ 请求', '没有掷骰的主题'],
]
function runCases(call, only) {
  const t = {}
  return { t, rows: CASES.filter((c) => !only || c[0].includes(only) || c[1].includes(only)).map(([id, name, fn]) => {
    try { const r = fn(call, t); return r && r.skip ? [id, name, '未验', r.skip] : [id, name, '过', r || ''] } catch (e) { return [id, name, '没过', e instanceof Bad ? e.message : '脚本出错 ' + e.stack] }
  }) }
}

// 自证：把服务器故意弄坏，对应的那条必须报没过
const on = (test, change) => (call) => { const seen = {}; return (u, m, p, a) => { const r = call(u, m, p, a), op = p.split('/').pop(); if (!p.startsWith('/dev/') && r.data && test(op, r, seen, u)) { const c = JSON.parse(JSON.stringify(r)); change(c.data, seen, u); return c } return r } }
const BREAK = [
  ['重发开局又掷了一次', '7 重复', on((op, r, s, u) => op === 'start' && (s[u] = (s[u] || 0) + 1) > 1, (d) => { d.start.n = 2 })],
  ['没掷完就下发结局', '1 全赢', on((op, r) => r.data.phase === 'PLAY', (d) => { d.ending = { version: 'whole', lines: [] } })],
  ['中途换了宠物', '10 宠物', on((op, r) => op !== 'start' && r.data.phase === 'PLAY', (d) => { d.pet = d.pet === 'mian' ? 'peng' : 'mian' })],
  ['走完了却不让掷', '2 全输', on((op, r) => r.data.canRoll === 'end', (d) => { d.canRoll = '' })],
  ['名字没换', '1 全赢', on((op, r) => !!r.data.side, (d) => { d.side.title = '{pet}' })],
  ['支线带了答案', '1 全赢', on((op, r) => !!r.data.side, (d) => { d.side.question.config.answer = 'a' })],
  ['旧主题多了字段', '9 旧主题', on((op, r) => r.data.enabled === false, (d) => { d.phase = 'START' })],
  ['做了没回，其实没做', '5 断网', (call) => (u, m, p, a) => call(u, m, p, p === '/dev/fail' && a.code === 'LOST' ? Object.assign({}, a, { code: 'DROP' }) : a)],
  ['没发出去，其实做了', '5 断网', (call) => (u, m, p, a) => call(u, m, p, p === '/dev/fail' && a.code === 'DROP' ? Object.assign({}, a, { code: 'LOST' }) : a)],
  ['能读写别人的局', '8 别人的局', (call) => (u, m, p, a) => { const b = Object.assign({}, a); if (u === 'thief') return call('owner', m, p, b); return call(u, m, p, b) }],
  ['换手机后玩家写的话没了', '6 重进', on((op, r) => op === 'state' && r.data.echo && r.data.echo.length, (d) => { d.echo = [] })],
  ['道具用一次加两次', '11 道具', on((op, r) => op === 'item' && r.data.stat, (d) => { d.stat.sta += 1 })],
  ['连线错一对扣两颗心', '13 逐项判题', on((op, r) => op === 'check' && r.data.judge && r.data.judge.result === 'wrong', (d) => { d.stat.hp -= 1 })],
  ['归零还能掷', '4 归零', on((op, r) => !!(r.data.zero || []).length, (d) => { d.zero = []; d.canRoll = '' })],
]

function main() {
  const t0 = Date.now(), dir = find(), only = arg('--case')
  if (process.argv.includes('--selftest')) {
    const clean = new Set(runCases(boot(dir)).rows.filter((r) => r[2] === '过').map((r) => r[0] + r[1]))
    const bad = BREAK.filter(([name, id, wrap]) => { const hit = runCases(wrap(boot(dir))).rows.filter((r) => r[2] === '没过' && clean.has(r[0] + r[1])), ok = hit.some((r) => r[0] === id && !r[3].startsWith('脚本出错')); console.log(`${ok ? '抓到' : '漏了'}  ${name}  ${ok ? hit.find((r) => r[0] === id)[3] : ''}`); return !ok })
    console.log(`自证 ${BREAK.length - bad.length}/${BREAK.length}，${Date.now() - t0} 毫秒`); process.exit(bad.length ? 1 : 0)
  }
  const { t, rows } = runCases(boot(dir), only)
  if (process.argv.includes('--log') && t.log) console.log(t.log.map((l, i) => `${i + 1}. ${l}`).join('\n') + '\n')
  if (!only) {
    const out = spawnSync(process.execPath, ['--test', '--test-reporter=tap', path.join(__dirname, '../story-page/page.test.js')], { encoding: 'utf8', env: Object.assign({}, process.env, { DICE_CONTRACT: dir }) }).stdout
    PARTS.forEach(([name, key]) => { const l = out.split('\n').find((x) => /^(not )?ok \d/.test(x) && x.includes(key)); rows.push(['真页面', name, !l ? '未验' : l.startsWith('ok') ? '过' : '没过', '']) })
  }
  rows.forEach((r) => console.log(`${r[2]}  ${r[0]}  ${r[1]}${r[3] ? '（' + r[3] + '）' : ''}`))
  const n = (s) => rows.filter((r) => r[2] === s).length
  console.log(`\n过 ${n('过')} · 没过 ${n('没过')} · 未交付 ${n('未交付')} · 未验 ${n('未验')}，${Date.now() - t0} 毫秒。答题和到站用 /dev 代替，服务器和子组件的画面是假的`)
  process.exit(n('没过') ? 1 : n('未交付') + n('未验') ? 2 : 0)
}
main()
