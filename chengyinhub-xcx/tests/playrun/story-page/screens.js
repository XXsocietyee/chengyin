'use strict'
// 整趟每一屏的先后：从点「开始」到最后一屏，按顺序记下屏上最上面的是哪一屏。骰子那层再分到开局、分点、掷、题、结局。
const assert = require('node:assert/strict'), { open, sleep } = require('./kit.js'), { layerOf } = require('./order.js')
const ms = (n) => new Promise((r) => setTimeout(r, n))   // 页面里的毫秒

/** 屏名。空底（下一屏还没画出来）记成 wait，不算一屏 */
function screenOf(d) {
  const l = layerOf(d)
  if (l === 'story' && d.dice.on && ['duel', 'quiz', 'ball', 'pet'].includes(d.dice.scene)) return d.dice.scene   // 故事页倒成地面，上面是骰子、题
  if (l !== 'dice') return l === 'story' && d.chapter && d.chapter.ending ? 'tale' : l
  return d.dice.plain ? 'plain' : d.dice.scene === 'read' ? 'wait' : d.dice.scene
}
function record(page, rows) {
  const raw = page.setData, t0 = Date.now(), at = [], look = () => { const s = screenOf(page.data); if (at.length ? at[at.length - 1][1] !== s : s !== 'map') at.push([Math.round(Date.now() - t0), s]); if (s !== 'wait' && (s !== 'map' || rows.length) && rows[rows.length - 1] !== s) rows.push(s) }
  rows.at = at
  page.setData = function (p, cb) { raw.call(page, p, () => { look(); if (cb) cb() }) }
  return look
}
const LINE = { path: [[0, 0], [1, 1]], stopPts: [[0, 0], [1, 1]] }
const END = { id: 900, name: '尾声', blocks: [{ type: 'text', key: 'z', content: '故事讲完了。' }] }

async function visit(o, rows) {
  const w = await open(Object.assign({ rolls: [15, 19, 18], ending: END, stay: true, look: { style: o.style.toUpperCase(), palette: 'DEFAULT' } }, o)), p = w.page
  Object.assign(p.data, { lookOn: true, reducedMotion: !!o.reduced, lookClass: 'look--' + o.style + ' look-dice' }); Object.defineProperty(p, '_flyLayout', { get: () => LINE, set() {} })   // 这条路线有图可飞
  p._playOwner = p._playMember()
  const sel = p.selectComponent; p.selectComponent = (s) => (s === '#routeFly' ? { seek() {} } : sel(s))
  global.wx.createVideoContext = () => ({ play() {}, pause() {}, stop() {}, seek() {} })
  record(p, rows); w.twice = !!o.twice; w.away = !!o.away
  if (o.enter) { const note = { look: o.style.toUpperCase(), pal: 'default', pet: 'peng', at: [195, 420], pic: '/交接.png' }; require('../../../subpackagePass/enter/run.js').give(note); w.app.globalData.enter = { pic: note.pic, since: Date.now() }; p._enterStart() }   // 从票夹演着进来：票夹留下的口信
  p.loadData(true); await w.until(() => p.data.storyIntro.show || p.data.chapterFull || o.enter, '出发页'); if (p.data.storyIntro.show) p.setData({ 'storyIntro.brief': true })
  return w
}
/** 点一下。twice：同一下手快点了两次；away：点完就切到后台再回来 */
async function press(w, f) { f(); if (w.twice) { try { f() } catch (e) { if (!/没有动作/.test(e.message)) throw e } } if (w.away) { w.page.onHide(); await ms(400); w.page.onShow() } }
async function roll(w, key) { await w.tap('run-duel'); await w.until(() => w.run[key], '掷出'); if (!w.run[key].final) await w.tap('run-duel', 1); await w.tap('run-duel') }
const act = (w, kind) => press(w, () => w.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind, from: null } } }))

const LEGS = {
  async start() {},   // 点「开始」进来就是骰子，没有出发页
  async open(w) { await w.until(() => w.scene === 'open', '开局', 12000); await roll(w, 'start'); await w.tap('run-open'); await w.until(() => w.scene === 'points', '分点') },
  async points(w) { await w.tap('run-points'); await w.until(() => w.run.stat, '分好点'); await w.tap('run-points') },
  async map(w) { await w.until(() => w.page.data.routeFly.show, '路线地图'); await ms(2000); await press(w, () => w.page.onRouteFlyGo()) },
  async gate(w) { await w.until(() => w.page.data.chapterGate.show, '第一章的开场'); await ms(1500); if (w.page.data.chapterGate.show) await press(w, () => w.page.continueChapterGate()); await w.until(() => w.page.data.order === 'read', '正文') },
  async mid(w) { await walk(w, 'mid'); await act(w, 'mid'); await w.until(() => w.scene === 'duel', '路上那颗'); await roll(w, 'mid'); await w.until(() => w.scene === 'story', '回故事') },
  async end(w) { await walk(w, 'end'); await act(w, 'end'); await roll(w, 'end'); await w.until(() => w.scene === 'ending' || w.scene === 'read', '结局'); if (w.scene === 'ending') await w.tap('story-ending') },
  async tale(w) { await w.until(() => w.page.data.chapter.ending && w.page.data.chapterParas.some((x) => x.text === '故事讲完了。'), '结局讲完'); await press(w, () => w.page.onStoryDone()); await w.until(() => w.scene === 'ending', '最后一屏'); await w.tap('story-ending') },
  async passport(w) {
    let went = 0; global.wx.navigateBack = global.wx.redirectTo = global.wx.reLaunch = () => { went += 1 }
    await w.until(() => w.scene === 'passport', '护照'); await ms(500); w.stage.c.onDone({ currentTarget: { dataset: { part: 'run-passport' } }, detail: {} }); await ms(100); assert.equal(went, 1, '演完没回票夹')
  },
}
async function walk(w, kind) {
  await w.until(() => w.run, '骰子那层接上', 20000)
  for (let g = 0; w.run.canRoll !== kind; g += 1) {
    if (g > 20) throw new Error('走不到 ' + kind)
    if (w.page.data.chapterGate.show) { await ms(1500); w.page.continueChapterGate(); await ms(400) }
    if (w.page.data.routeFly.show) { await ms(2000); w.page.onRouteFlyGo(); await ms(400) }
    if (w.scene === 'ball') { await w.tap('run-ball'); await w.until(() => !w.run.zero.length && w.scene === 'story', '回故事') } else await w.stop()
  }
  await sleep(150)
}
async function legs(w, names) { for (const n of names) await LEGS[n](w) }
module.exports = { visit, legs, LEGS, ms }
