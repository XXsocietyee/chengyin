'use strict'
// 罗盘卡用的假页面：真的 utils/dice-next.js，钟自己拨；busy：先看一眼再到点，手机忙的时候就是这样。页面方法只有它会叫到的那几样
const path = require('node:path'), X = path.join(__dirname, '../../..')
const N = require(path.join(X, 'pages/play/utils/dice-next.js'))

function open(o = {}) {
  let t = 100000; const log = [], real = global.setTimeout, q = []
  global.wx = { getWindowInfo: () => ({ windowWidth: o.W || 390, windowHeight: 844 }) }
  const nodes = [1, 2, 3].map((i) => ({ nodeId: i, name: '第' + i + '件', chapterId: 7, done: false, lat: 31 + i / 100, lng: 121, address: '样例' }))
  const page = {
    _loc: { latitude: 31, longitude: 121 }, _penFree: 0,
    data: { chapterFull: true, order: '', chapter: { id: 7 }, nodes, nextNode: nodes[0], gpsOk: true, flowCompass: { needle: 40, state: 'far', text: '150 米' }, storyDistText: '150 米', chapterParas: [{ kind: 'text', text: '明早八点。', in: true }], chrome: { contentTop: 100 }, dice: { on: true, scene: 'story' } },
    onDiceFeel() {}, onStoryTap() { log.push('翻页') }, onStoryDone() { log.push('到站') }, openNextStopNav() { log.push('地图') }, openMapPopup() { log.push('弹层') }, onNavTap() { log.push('小地图') },
    createSelectorQuery() { const r = [], h = { select: (s) => { r.push(s === '#nextSeat' ? page.seat || null : s === '.chfull__scroll' ? { scrollTop: page.top || 0, scrollHeight: 2000, height: 844 } : null); return h }, boundingClientRect: (f) => { if (f) f(r[r.length - 1]); return h }, fields: () => h, exec: (f) => { if (f) f(r) } }; return h },
  }
  Object.assign(page.data, o.data); Object.assign(page.data.dice, o.dice); Object.assign(page, o.page)
  global.setTimeout = (f, ms) => { const j = { f, at: t + (ms || 0) }; q.push(j); return j }; const clear = global.clearTimeout; global.clearTimeout = (j) => { const i = q.indexOf(j); if (i >= 0) q.splice(i, 1) }
  const every = global.setInterval; global.setInterval = () => 0
  const c = N.create(page, (p) => { log.push(p); Object.keys(p).forEach((k) => { page.data.dice[k] = p[k] }) }, () => t)
  global.setInterval = every
  const w = { page, log, c, d: page.data, get card() { return page.data.dice.next }, get mode() { return c.mode },
    go(ms) { for (let i = 0; i < ms; i += 100) { t += 100; if (o.busy) c.tick(); q.filter((j) => j.at <= t).forEach((j) => { q.splice(q.indexOf(j), 1); j.f() }); if (!o.busy) c.tick() } return w },
    scroll(y) { page.top = y; c.scroll({ detail: { scrollTop: y } }); return w },
    did: (k) => log.filter((x) => x === k).length,
    close() { c.free(); global.setTimeout = real; global.clearTimeout = clear } }
  return w
}
module.exports = { open, N, X }
