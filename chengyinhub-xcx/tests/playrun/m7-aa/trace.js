'use strict'
// 没开掷骰的主题、圣诞颂歌：走同一串操作，把每一步以后页面的全部数据、发过的请求、滚到哪、念过哪几段记下来。
// 直接跑 = 打印这一份；原分支（feat/dice-run 324d59f53）上录的存在 trace.base.json（dice/tests-10 重录：逐字段比过，只多了 tail、trailOff、remindOff、finFit 四个空初值），same.test.js 拿现在的逐字比。
const path = require('node:path'), fs = require('node:fs'), X = path.join(__dirname, '../../..')
let seed = 7; Math.random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
const kit = require('../story-page/kit.js'), { sleep } = kit
const TIME = /(at|time|now|clock|elapsed)$/i
const clean = (v) => JSON.parse(JSON.stringify(v, (k, x) => (typeof x === 'function' || (typeof x === 'number' && (x > 1e11 || TIME.test(k))) ? '#' : x) ?? null))

async function walk(o) {
  // 指纹场景里每站均未用提示，显式给出记录，和缺失记录区分。
  seed = 7; const out = [], went = [], body = (d) => { d.nodes.forEach(n => { n.usedHints = [] }); if (o.carol) d.carol = true; d.chapters.forEach((c) => c.blocks.forEach((b) => { if (b.type === 'text') b.voice = 'https://x.test/' + b.key + '.mp3' })); d.chapters.forEach((c, i) => c.blocks.splice(1, 0, { type: 'image', key: 'p' + i, url: 'https://x.test/p' + i + '.jpg' })) }
  const w = await kit.open({ user: 'trace', topic: 9, dice: false, body, look: { style: o.style, palette: 'DEFAULT' } }), p = w.page
  const pin = (q) => { const f = q._applyLook, set = () => { Object.assign(q.data, { carol: !!o.carol, reducedMotion: !!o.reduced, lookOn: true, lookClass: 'look--' + o.style.toLowerCase() }); q._look = { style: o.style, palette: 'DEFAULT' } }; q._applyLook = function () { f.apply(this, arguments); set() }; q._syncStoryFx = () => {}; q.showChapterGate = () => {}; set(); return set }, again = pin(p)
  const rects = (n) => Array.from({ length: n }, (_, i) => ({ top: 150 + i * 90, bottom: 220 + i * 90, height: 70, width: 340, left: 24 }))
  p.createSelectorQuery = global.wx.createSelectorQuery = () => { const r = []; let s = ''; const q = { in: () => q, select: (x) => { s = x; return q }, selectAll: (x) => { s = x; return q }, scrollOffset: () => q, node: () => q, fields: () => { r.push({ top: 0, bottom: 844, height: 844, width: 390, scrollTop: 0, scrollHeight: 3000, node: { scrollTo: (a) => went.push(a.top) } }); return q }, boundingClientRect: () => { r.push(s === '.hero' ? [{ top: 260, bottom: 700, height: 440, width: 390, left: 0 }] : s === '.st-line' || s === '.chfull__para' ? rects(p.data.chapterParas.length) : { top: 0, bottom: 844, height: 844, width: 390, left: 0 }); return q }, exec: (f) => setImmediate(() => f && f(r)) }; return q }
  const mark = async (name, ms = 260) => { again(); await sleep(ms); const d = clean(p.data); delete d.dice; out.push({ name, data: d, log: w.log.slice(), went: went.slice(), narr: p._storyNarration ? [p._storyNarration.held(), p._storyNarration.isOn()] : null }) }
  await w.enter(); let seen = 0; for (let i = 0; i < 400 && !o.reduced && !(seen && !p.data.chEnter); i += 1) { seen = seen || p.data.chEnter ? 1 : 0; await sleep(4) }   // 开场那一下演完再记，机器忙闲都一样
  await mark('进故事', o.reduced ? 260 : 20)
 
  p._tapSettledAt = Date.now(); p.onStoryTap({ target: { dataset: { hero: 'https://x.test/p0.jpg', cap: '' } }, detail: { y: 300 } }); await mark('刚滑停点图')
  p.onStoryTap({ target: { dataset: { hero: 'https://x.test/p0.jpg', cap: '' } }, detail: { y: 300 } }); await mark('再点图'); p.closeHeroPic(); await mark('关图')
  p.onChapterScroll({ detail: { scrollTop: 420, scrollHeight: 3000 } }); await mark('滑'); p.skipReveal(); await mark('点一下')
  for (let i = 0; i < 3; i += 1) { await w.stop(); await mark('走完第 ' + (i + 1) + ' 站') }
  if ((p.data.chapterPrior[0] || {}).id) { p.onPriorUnfold({ currentTarget: { dataset: { id: p.data.chapterPrior[0].id } } }); await mark('翻回前一章') }
  p.openLeaveConfirm(); await mark('按返回'); const kept = w.kept(), done = w.done; w.close()
  const b = await kit.open({ user: 'trace', topic: 9, dice: false, body, done, store: kept, look: { style: o.style, palette: 'DEFAULT' } }); pin(b.page); const land = []; b.page._landAt = (x) => land.push(x)
  await b.enter(); await sleep(260); const d = clean(b.page.data); delete d.dice; out.push({ name: '重进', data: d, log: b.log.slice(), went: land }); b.close()
  return out
}
const CASES = { 星尘: { style: 'STARDUST' }, 纸本: { style: 'PAPER' }, 纸本减弱动态: { style: 'PAPER', reduced: true }, 末世: { style: 'SURVIVAL' }, 城市: { style: 'CYBER' }, 圣诞颂歌: { style: 'STARDUST', carol: true } }
module.exports = { walk, CASES }
/** 每一步一个指纹。红了先看是不是这条线该变的；确实该变（别的任务改了没开掷骰的主题），就在改完的分支上 node trace.js --save 重录 */
// kitGrace 只记「玩法包到没到之前就先放正文」，随包到的先后变，不是画面：算指纹时按关着算。别的字段一个不放过
const flat = (x) => (x.data && x.data.kitGrace ? { ...x, data: { ...x.data, kitGrace: false } } : x)
const sum = (steps) => Object.fromEntries(steps.map((x) => [x.name, require('node:crypto').createHash('sha256').update(JSON.stringify(flat(x))).digest('hex').slice(0, 16)]))
module.exports.sum = sum
if (require.main === module) (async () => { const all = {}; for (const k of Object.keys(CASES)) all[k] = await walk(CASES[k]); if (process.argv[2] === '--save') fs.writeFileSync(path.join(__dirname, 'trace.base.json'), JSON.stringify(Object.fromEntries(Object.entries(all).map(([k, v]) => [k, sum(v)])), null, 1) + '\n'); else fs.writeFileSync(process.argv[2], JSON.stringify(all)); process.exit(0) })()
