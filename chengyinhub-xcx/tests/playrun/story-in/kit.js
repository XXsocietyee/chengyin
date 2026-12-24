'use strict'
// m7-q/kit.js 的真页面、真玩法组件、真题壳，换成真路线那样的站：要走到，不写 locationRequired:false。
// 另外记三样：站点卡出过没有（cards）、问过玩家什么（asked）、每 50 毫秒屏上有没有东西（film）。
const Q = require('../m7-q/kit.js'), { sleep } = Q
const HERE = { latitude: 31.2, longitude: 121.4 }

/** 这一刻屏上是什么。照 index.wxml 的显示条件：外观转场、玩法自己的「准备中」面板、站点卡盖在故事上面 */
function onScreen(w) {
  const d = w.page.data, a = d.advancedPlay || {}, k = d.playKit || {}
  if (w.cover) return 'cover'
  if (d.sheet.show) return 'card'
  const panel = a.show && !((k.kit && (d.chapterFull || k.show)) || (a.inline && !k.kit))
  if (panel) return 'panel'
  if (w.shell && w.shell.data.on) return 'quiz'
  if (d.screen === 'gamePlay' || k.kit && k.show && !k.quiz) return 'play'
  return d.chapterFull && !d.storyMap && !d.dice.veil && !d.dice.quiet && !d.quiz.veil ? 'story' : 'none'
}

/** o.at 'lat' = 站有坐标；o.sky = 真机的 Skyline，内嵌都改整屏；o.say(弹窗) 替玩家按哪一个，不给就是按确认 */
async function open(o) {
  o = Object.assign({ dice: true, rolls: [15], placed: true, at: 'lat', kinds: ['choice'] }, o)
  const body = (d) => { d.nodes.forEach((n) => { if (o.at === 'lat') { n.latitude = 31.2; n.longitude = 121.4 } }); if (o.body) o.body(d) }
  const w = await Q.open(Object.assign({}, o, { body })), p = w.page
  if (o.bare) { const norm = p.normNode; p.normNode = function (n, i, m) { return norm.call(this, Object.assign({}, n, { advancedConfigJson: null }), i, m) } }
  w.asked = []; w.cards = 0; w.toasts = []; w.film = []; w.sheets = []; w.tx = 0
  global.wx.showModal = (m) => { w.asked.push(m.title); const yes = o.say ? o.say(m, w) : true; if (yes === 'wait') { w.late = m; return } setImmediate(() => m.success && m.success({ confirm: !!yes, cancel: !yes })) }
  global.wx.showToast = (m) => { w.toasts.push(m.title) }
  global.wx.getLocation = (g) => { w.fixes = (w.fixes || 0) + 1; if (o.gps && !o.gps(w)) g.fail({ errMsg: 'getLocation:fail auth deny' }); else g.success(Object.assign({ accuracy: 10 }, o.away || HERE)) }
  p.data.sky = !!o.sky; p._playOwner = p._playMember(); p._boundPlayOwner = () => p._playOwner
  // 外观转场：盖上、换掉、再揭开，真机约 0.7 秒
  const find = p.selectComponent; p.selectComponent = (s) => (s === '#lookTx' ? { run(swap) { w.tx += 1; w.cover = true; setTimeout(swap, 350); setTimeout(() => { w.cover = false }, 700) } } : find(s))
  const set = p.setData; p.setData = (patch, cb) => { set(patch, cb); if (p.data.sheet.show) w.cards += 1; if (p.data.startModeSheetShow && patch.startModeSheetShow) w.sheets.push(p.data.startModeSheetItems.slice()) }
  const arrive = p.arrive; w.sent = []; p.arrive = (id, via) => { w.sent.push(Object.assign({ n: Number(id) - 9000 }, p._startModeParams())); if (o.lost && o.lost(w)) { p.recordArrivalNetworkFailure('打卡请求没有送达', { type: 'arrive', nodeId: id, via }); return } arrive(id) }
  p.diegetic = (m) => { w.toasts.push(m) }
  /** 点一下，一直看到 till：每 50 毫秒（页面里的）记一次 */
  w.watch = async (go, till, why) => { await w.until(() => ['story', 'quiz'].includes(onScreen(w)), '手点下去以前故事在屏上'); w.tx = 0; const t0 = Date.now(), rows = [], look = () => { const s = onScreen(w), l = rows[rows.length - 1]; if (!l || l[1] !== s) rows.push([Math.round(Date.now() - t0), s]) }; look(); const t = setInterval(look, 5); go(); look(); try { await w.until(() => { look(); return till() }, why, 8000) } finally { clearInterval(t) } w.film = rows; return rows }
  w.node = (n) => p.data.nodes.find((x) => x.nodeId === 9000 + n)
  /** 章末那一行：读完这一章的，先过到下一章 */
  w.end = () => p.onStoryDone()
  w.ready = async (n) => { await w.until(() => p.data.nextNode && p.data.nextNode.nodeId === 9000 + n && p.data.order === 'read' && !w.kit.kit && !p.data.quiz.data, '轮到第 ' + n + ' 站', 8000); if (p._chapterTrailNext) { w.end(); await sleep(150); if (p.data.chapterGate.show) { p.continueChapterGate(); await sleep(60) } } await sleep(30) }
  w.can = () => w.ph === 'play'
  return w
}
/** 从点下去到题出来：站点卡一次没出，屏上一直有故事或题 */
const clean = (assert, w) => { assert.equal(w.cards, 0, '出了站点卡'); assert.equal(w.tx, 0, '盖了外观转场'); const bad = w.film.filter((r) => !['story', 'quiz'].includes(r[1])); assert.deepEqual(bad, [], '中间空了：' + JSON.stringify(w.film)) }
module.exports = { ...Q, open, clean, onScreen, HERE }
