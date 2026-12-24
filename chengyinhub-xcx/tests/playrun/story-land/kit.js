'use strict'
// q-stuck/kit.js 的真页面，再加：每 16 毫秒、每次 setData 以后各记一份页面数据，照真的 index.wxml 排成树，看顶栏、图标、进度、老站卡。
const fs = require('node:fs'), path = require('node:path')
const { start, sleep, now, X } = require('../q-stuck/kit.js'), draw = require('../story-page/film-draw.js')
const cls = (n) => String((n[2] || {}).class || ''), has = (n, c) => (' ' + cls(n) + ' ').includes(' ' + c + ' ')
const walk = (list, f, up) => list.forEach((n) => { if (n[1] === '#') return; if (f(n, up || []) !== false) walk(n[3], f, (up || []).concat([n])) })
const find = (list, c) => { let r = null; walk(list, (n) => { if (!r && has(n, c)) r = n; return !r }); return r }
const text = (n) => (n ? (n[1] === '#' ? n[2] : n[3].map(text).join('')).trim() : '')
/** 图标：用遮罩图画的、用底图画的。key 变了就是重新建的节点 */
const ICON = /\b(cyi--[\w-]+|ptb-bag|kk-badge__i|cyb)\b/
function read(d) {
  const t = draw.tree(draw.PLAY, d, (n) => null), full = find(t, 'chfull'), hd = full && find([full], 'fx-story__hd'), o = { full: !!full, icons: {}, cards: [] }
  if (!full || !hd) return o
  o.page = cls(full).replace(/\s+/g, ' ').trim() + '|' + (full[2].style || ''); o.hd = cls(hd).replace(/\s+/g, ' ').trim(); o.style = hd[2].style || ''
  o.keys = []; walk([hd], (n) => { o.keys.push(n[0]) })
  o.compass = !!find([hd], 'fx-story__compass'); o.title = text(find([hd], 'fx-story__t')); o.prog = text(find([hd], 'theme-gpill')); o.bar = ((find([hd], 'theme-gpill__i') || [])[2] || {}).style; o.dist = text(find([hd], 'compass__dist')); o.acts = (find([hd], 'fx-story__acts') || [0, 0, 0, []])[3].map((n) => n[0]).join()
  walk(t, (n, up) => { const m = ICON.exec(cls(n)); if (m) o.icons[n[0]] = m[1]; if (has(n, 'chfull__game-cue') && !up.some((q) => /height:0;[^"]*overflow:hidden/.test((q[2] || {}).style || ''))) o.cards.push(text(n)) })
  return o
}
/** 从现在起记，stop() 停下。l = [{ at, d }]，d 是那一刻页面数据的副本 */
function watch(w) {
  const l = [], t0 = Date.now(), set = w.page.setData, snap = (why) => l.push({ at: Date.now() - t0, why, s: JSON.stringify(w.page.data), on: !!(w.shell && w.shell.data.on), fly: !!(w.shell && (w.shell.data.st || {}).fly) })
  let on = true; snap('0'); w.page.setData = (p, cb) => { set(p, cb); if (on) snap(Object.keys(p).join()) }
  ;(async () => { let next = t0; while (on) { if (Date.now() >= next) { snap(''); next += 16 } await sleep(1) } })()
  return { l, stop() { on = false; w.page.setData = set; let was = '', r = null; return l.map((x) => { if (x.s !== was) { was = x.s; r = read(JSON.parse(x.s)) } return Object.assign({ at: x.at, why: x.why, on: x.on, fly: x.fly, data: x.s }, r) }) } }
}
/** 真路线那样的站：要走到，有坐标，隔一百来米一站；整块按 Skyline 走 */
async function road(o) {
  const w = await start(Object.assign({ kinds: ['choice'], jump: true, cut: true, placed: true }, o, { body: (d) => { d.nodes.forEach((n, i) => { n.latitude = 31.2 + i * 0.001; n.longitude = 121.4; n.address = '路 ' + (i + 1) + ' 号' }); if (o && o.body) o.body(d) } })), p = w.page
  global.wx.showModal = (m) => setImmediate(() => m.success && m.success({ confirm: true }))
  global.wx.getLocation = (g) => g.success({ accuracy: 10, latitude: 31.2 + w.done.size * 0.001, longitude: 121.4 })
  const ico = path.join(X, 'pages/playrun/story/icons.js'), put = p._diceGot; if (fs.existsSync(ico)) p._diceGot = function (kit) { put.call(this, kit); this._diceSet({ ico: require(ico).icons(require(path.join(X, 'pages/play/utils/look-colors.js')).colorsFor(this._look)) }) }   // 真机由 dice-run.js 在 Skyline 上给，这里没有 Skyline
  p.data.sky = true; p._playOwner = p._playMember(); p._boundPlayOwner = () => p._playOwner
  await w.opening(); await w.until(() => p.data.order === 'read' && !p.data.chapterGate.show && !p.data.chEnter, '正文露出来', 9000); w.clear(); w.jumpy = true; await sleep(100)
  w.go = async () => { await w.until(() => { if (w.ph === 'play') return true; if (!p.data.advancedPlay.show && !p.data.quiz.data && w.scene === 'story') p.onStoryDone(); return false }, '题打开', 6000) }
  w.read = () => w.until(() => w.shell && w.ph === 'read' && w.shell._m.view().ready, '能点继续', 6000)
  /** 做完第 1 到 n 站，回到故事 */
  w.past = async (n, kind) => { for (let i = 1; i <= n; i += 1) { await w.go(); await w.give(kind || 'choice', true); await w.read(); w.shell.onNext(); await w.until(() => w.done.has(i) && p.data.nodes[i - 1].done && !p.data.advancedPlay.show && w.scene === 'story', '第 ' + i + ' 站', 6000); await sleep(150); if (p._chapterTrailNext) { p.onStoryDone(); await w.until(() => !p._chapterTrailNext, '下一章'); await w.door() } } }
  return w
}
module.exports = { road, start, sleep, now, X, read, watch, walk, find, text, has, cls, draw }
