'use strict'
// 整趟每一屏的先后：从点「开始」到最后一屏，按顺序记下屏上最上面的是哪一屏。骰子那层再分到开局、分点、掷、题、结局。
const assert = require('node:assert/strict'), { walkStep, open, sleep } = require('./kit.js'), { layerOf } = require('./order.js')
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
  record(p, rows); w.twice = !!o.twice; w.away = !!o.away; w.rows = rows; w.o = o; w.at = o.at || (() => {})
  p.goBackDetail = () => { w.left = true }
  if (o.enter) { const note = { look: o.style.toUpperCase(), pal: 'default', pet: 'peng', at: [195, 420], pic: '/交接.png' }; require('../../../subpackagePass/enter/run.js').give(note); w.app.globalData.enter = { pic: note.pic, since: Date.now() }; p._enterStart() }   // 从票夹演着进来：票夹留下的口信
  p.loadData(true); await w.until(() => p.data.storyIntro.show || p.data.chapterFull || o.enter, '出发页'); if (p.data.storyIntro.show) p.setData({ 'storyIntro.brief': true })
  if (o.box) { o.box.now = w; return o.box.w }
  const box = o.box = { now: w }; box.w = new Proxy({}, { get: (_, k) => box.now[k], set: (_, k, v) => { box.now[k] = v; return true } })   // 退出再进换了一页，手里的还是这一个
  return box.w
}
/** 关掉这一页，同一个人、同一台手机再进来。返回新一页记下的屏 */
async function again(w) { const rows = [], o = Object.assign({}, w.o, { user: w.user, done: w.done, store: w.kept(), rolls: null }); w.close(); await visit(o, rows); return rows }
/** 按返回一直按到离开：依次回到过哪几屏 */
async function back(w) {
  const path = []
  for (let i = 0; !w.left; i += 1) {
    if (i > 3) throw new Error('按返回出不去：' + path.join(' → '))
    if (i) path.push(screenOf(w.page.data))
    const pet = w.scene === 'pet'
    w.page.openLeaveConfirm(); await ms(1500)
    if (pet) assert.equal(w.page.data.leavePop.show, true, '宠物模式返回要确认离开')
    if (w.page.data.leavePop.show) w.page.onLeaveConfirm({ detail: { value: 1 } })
  }
  return path
}
/** 点一下。twice：同一下手快点了两次；away：点完就切到后台再回来 */
async function press(w, f) { f(); if (w.twice) { try { f() } catch (e) { if (!/没有动作/.test(e.message)) throw e } } if (w.away) { w.hide(); await ms(400); w.show() } }
async function roll(w, key) { await w.tap('run-duel'); await w.until(() => w.run[key], '掷出'); if (!w.run[key].final) await w.tap('run-duel', 1); await w.tap('run-duel') }
const act = (w, kind) => press(w, () => w.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind, from: null } } }))

/** 停在 name 这一屏了：用例自己要在这里做点什么（切后台、退出再进）。没有就什么都不做 */
const stand = (w, name) => w.at(w, name)
function swipe(w, pane) {
  const currentTarget = { dataset: { pane } }, x = pane === 'story' ? 260 : 100
  w.page.onDiceHand({ type: 'touchstart', currentTarget, touches: [{ clientX: x, clientY: 300 }] })
  w.page.onDiceHand({ type: 'touchend', currentTarget, changedTouches: [{ clientX: 360 - x, clientY: 300 }] })
}
const LEGS = {
  async start() {},   // 点「开始」进来就是骰子，没有出发页
  async open(w) { await w.until(() => w.scene === 'open', '开局', 12000); await stand(w, 'open'); await roll(w, 'start'); await w.tap('run-open'); await w.until(() => w.scene === 'points', '分点') },
  async points(w) { await stand(w, 'points'); await w.tap('run-points'); await w.until(() => w.run.stat, '分好点'); await w.tap('run-points') },
  async plain(w) { for (const t of ['再试一次', '掷', '就这样分']) await plain(w, t) },   // 没连上：开局换成按钮版
  async map(w) { await w.until(() => w.page.data.routeFly.show, '路线地图'); await stand(w, 'fly'); await ms(2000); await press(w, () => w.page.onRouteFlyGo()) },
  async gate(w) { const up = () => w.until(() => w.page.data.chapterGate.show, '第一章的开场'); await up(); await stand(w, 'gate'); if (w.page.data.routeFly.show && !w.page.data.chapterGate.show) { await ms(2000); w.page.onRouteFlyGo(); await up() } await ms(1500); if (w.page.data.chapterGate.show) await press(w, () => w.page.continueChapterGate()); await w.until(() => w.page.data.order === 'read', '正文') },
  async read(w) { await w.until(() => w.scene === 'story', '故事'); await ms(1500); await stand(w, 'story') },
  /** 读完第一章去第二章：「第一章完成」那一屏，再是第二章的门 */
  async next(w) {
    while (!w.page._chapterTrailNext) await w.stop()
    const was = String(w.page.data.chapter.id); w.page.onStoryDone(); const g = () => w.page.data.chapterGate
    await w.until(() => g().show && g().endOnly, '第一章完成'); await stand(w, 'over')
    if (g().endOnly) { await ms(1500); w.page.continueChapterGate() }
    if (!g().show && String(w.page.data.chapter.id) !== was) return clear(w)   // 完成屏上退出再进：直接在第二章正文里，不再放一遍门
    await w.until(() => g().show && !g().endOnly, '第二章的门'); await stand(w, 'gate2'); await clear(w)
  },
  async mid(w) {
    await walk(w, 'mid'); const go = async () => { await act(w, 'mid'); await w.until(() => w.scene === 'duel', '路上那颗') }
    await go(); await stand(w, 'duel'); if (w.scene !== 'duel') await go(); await roll(w, 'mid'); await w.until(() => w.scene === 'story', '回故事')
  },
  /** 支线的题、宠物模式：不点就不会来 */
  async side(w) {
    const go = async () => { await ms(300); w.page.onDiceAct({ detail: { type: 'open-question', payload: { where: 'side' } } }); await w.until(() => w.scene === 'quiz', '支线的题') }
    await go(); await stand(w, 'quiz'); if (w.scene !== 'quiz') await go(); await w.tap('q-shell'); await w.until(() => w.run.side.done, '支线做完'); await w.continueSide()
  },
  async pet(w) { await ms(300); swipe(w, 'story'); await w.until(() => w.scene === 'pet', '宠物模式'); await stand(w, 'pet'); if (w.scene === 'pet') { swipe(w, 'pet'); await w.until(() => w.scene === 'story', '回故事') } },
  async end(w) { await walk(w, 'end'); await act(w, 'end'); await roll(w, 'end'); await w.until(() => w.scene === 'ending' || w.scene === 'read', '结局'); if (w.scene === 'ending') { await stand(w, 'solo'); if (w.scene === 'ending') await w.tap('story-ending') } },
  async tale(w) { const told = () => w.until(() => w.page.data.chapter.ending && w.page.data.chapterParas.some((x) => x.text === '故事讲完了。'), '结局讲完'); await told(); await stand(w, 'tale'); await told(); await press(w, () => w.page.onStoryDone()); await w.until(() => w.scene === 'ending', '最后一屏'); await stand(w, 'last'); await w.tap('story-ending') },
  async passport(w) {
    let went = 0; global.wx.navigateBack = global.wx.redirectTo = global.wx.reLaunch = () => { went += 1 }
    await w.until(() => w.scene === 'passport', '护照'); await ms(500); await stand(w, 'passport'); if (w.scene !== 'passport') return; w.stage.c.onDone({ currentTarget: { dataset: { part: 'run-passport' } }, detail: {} }); await ms(100); assert.equal(went, 1, '演完没回票夹')
  },
}
/** 按钮版上的按钮 */
async function plain(w, t) { const b = () => (w.page.data.dice.plain || [])[0]; await w.until(() => b() && !w.page.data.dice.wait && b().btns[0] && b().btns[0].t === t, '按钮「' + t + '」', 20000); await press(w, () => w.page.onPlainTap({ currentTarget: { dataset: { b: 0, i: 0 } } })) }
/** 后面几章的开场、章间的骑行盖着：先过了它，底下的点不到 */
async function clear(w) {
  if (w.page.data.chapterGate.show) { await ms(1500); w.page.continueChapterGate(); await ms(400) }
  if (w.page.data.routeFly.show) { await ms(2000); w.page.onRouteFlyGo(); await ms(400) }
}
async function walk(w, kind) {
  await w.until(() => w.run, '骰子那层接上', 20000)
  for (let g = 0; w.run.canRoll !== kind; g += 1) {
    if (g > 20) throw new Error('走不到 ' + kind)
    await clear(w)
    await walkStep(w, stand)
  }
  await sleep(150); await clear(w)
}
async function legs(w, names) { for (const n of names) await LEGS[n](w) }
module.exports = { visit, legs, LEGS, ms, again, back, screenOf }
