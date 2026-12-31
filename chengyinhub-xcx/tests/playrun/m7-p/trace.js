'use strict'
// 真页面走一遍，记下页面写了什么、请求了什么、取了哪些分包、震了几下。改前改后各跑一次可以整份比：
//   node tests/playrun/m7-p/trace.js > a.json
const { open, sleep, fetched } = require('../story-page/kit.js')
const XMAS = 9920001   // utils/xmas-gate.js 的第一条
const LOOKS = { 星尘: { style: 'STARDUST' }, 纸本: { style: 'PAPER', palette: 'BLUE' }, 末世: { style: 'SURVIVAL' }, 城市: { style: 'CYBER' }, 老主题: null }
const CASES = Object.entries(LOOKS).map(([name, look]) => ({ name, topic: 9, look })).concat({ name: '圣诞', topic: XMAS, look: { style: 'STARDUST', palette: 'XMAS' } })
// 时刻和随机编号每次都不一样，别的都要一样
const flat = (v) => JSON.stringify(v, (k, x) => (typeof x === 'function' ? 'fn' : typeof x === 'number' && x > 1e11 ? 'time' : typeof x === 'string' ? x.replace(/\b1[5-9]\d{11}\b/g, 'time').replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, 'uuid') : x))

/** 定时器谁先到每次不一样：页面写的、请求的按内容排好、去重再比；震动按先后比 */
const sorted = (a) => [...new Set(a)].sort()

/** tweak(diceRun, page) 在走之前改页面，给对照用 */
async function walk(c, tweak) {
  const rnd = Math.random; Math.random = () => 0.5
  const n = fetched.length, w = await open({ topic: c.topic, look: c.look, dice: false }), out = [], buzz = [], page = w.page
  const setData = page.setData; page.setData = (p, cb) => { out.push('set ' + flat(p)); setData(p, cb) }
  wx.vibrateShort = (o) => { buzz.push(o.type) }; wx.loadFontFace = (o) => { out.push('font ' + o.family) }
  const dr = require('../../../pages/play/utils/dice-run.js'), undo = tweak && tweak(dr)
  await w.enter()
  // 两边都走到正文并发出节日请求后再模拟到站，避免一次还在异步取分包就关页。
  await w.until(() => page.data.chapterFull && w.log.includes('GET /api/festival/overlay'), '正文和节日覆盖层请求')
  page.setData({ reducedMotion: false })
  for (let i = 1; i <= 2; i += 1) { dr.ping('/api/play/arrive', { code: 200 }); page.onComplete(9000 + i, { nodeId: 9000 + i, firstTime: true, done: i }); await sleep(30); w.done.add(i); page.loadData(); await sleep(60) }
  page.onDoneStopTap({ currentTarget: { dataset: { nodeid: 9001 } } })
  const r = { set: sorted(out), buzz, log: sorted(w.log), packs: fetched.slice(n), dice: page.data.dice, stage: !!w.stage.c, carol: page.data.carol, paras: page.data.chapterParas.length }
  w.close(); if (undo) undo(); await sleep(30); Math.random = rnd; return r
}
module.exports = { CASES, walk }
if (require.main === module) (async () => { const o = {}; for (const c of CASES) o[c.name] = await walk(c); process.stdout.write(JSON.stringify(o, null, 1)); process.exit(0) })()
