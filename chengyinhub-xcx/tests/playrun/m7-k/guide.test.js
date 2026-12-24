'use strict'
// 宠物的时机：假钟，一毫秒一毫秒走。对着网页 proto/run/site/pet.js:44-51、162、182 的数。
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const X = path.join(__dirname, '../../..'), { guide, distance, faceStyle, FACE } = require(path.join(X, 'pages/play/utils/dice-pet.js'))
const { createPet } = require(path.join(X, 'pages/playrun/components/run-pet/core.js')), { createLines, PETS } = require(path.join(X, 'pages/playrun/components/run-pet/pets.js')), { layout } = require(path.join(X, 'pages/playrun/components/run-pet/bubble.js'))

function rig(o = {}) {
  let t = 0, id = 0; const jobs = new Map(), log = [], view = { line: '' }, id0 = o.pet || 'peng', lines = createLines(id0)
  // 真的 run-pet 行为，只是没有画布
  const body = createPet({ base: () => t, W: 390, H: 844, pet: id0, mode: 'corner', reduced: !!o.reduced, data: { tucked: !!o.tucked }, onView: (v) => Object.assign(view, v), emit() {} })
  const g = guide({ now: () => t, later: (f, ms) => { jobs.set(++id, [t + ms, f]); return id }, drop: (k) => jobs.delete(k), pet: (n, a) => { log.push([t, n, ...a]); body[n](...a) }, line: (k) => { log.push([t, 'line', k]); return lines(k) } })
  const go = (ms) => { for (const end = t + ms; t < end;) { t += 10; for (const [k, j] of [...jobs]) if (j[0] <= t) { jobs.delete(k); j[1]() } body.step() } }
  return { g, go, log, body, view, get t() { return t }, act: () => body.actor.want, said: (k) => log.filter((l) => l[1] === 'line' && l[2] === k).length }
}

test('滑的时候走，停 420 毫秒后站住', () => {
  const r = rig(); r.g.show(false); r.go(1000); assert.equal(r.act(), 'idle')
  for (let i = 0; i < 20; i++) { r.g.scroll(); r.go(50) } assert.equal(r.act(), 'walk'); r.go(250); assert.equal(r.act(), 'walk'); r.go(320); assert.equal(r.act(), 'idle')
})
test('程序自己滚的不走：回故事 1.2 秒、做完一站 0.9 秒', () => {
  const r = rig(); r.g.show(false); r.go(500); r.g.skip(1200); r.go(1100); r.g.scroll(); assert.notEqual(r.act(), 'walk'); r.go(200); r.g.scroll(); assert.equal(r.act(), 'walk')
  r.go(1000); r.g.done(); r.go(300); r.g.scroll(); assert.notEqual(r.act(), 'walk'); r.go(100); assert.equal(r.act(), 'cheer'); assert.equal(r.said('ok'), 1); r.go(2900); assert.equal(r.act(), 'idle')
})
test('22 秒没人理就睡，点页面别处它醒来说一句；没睡时点了不说', () => {
  const r = rig(); r.g.show(false); r.go(21000); r.g.touch(); assert.equal(r.said('wake'), 0); r.go(21500); assert.equal(r.act(), 'idle', '点过就重新数'); r.go(1200); assert.equal(r.act(), 'sleep')
  r.g.touch(); assert.equal(r.act(), 'idle'); assert.equal(r.said('wake'), 1); assert.ok(r.view.line)
})
test('快到站：半路说一句、90 米内一直闻、到了欢呼，每站各一次', () => {
  const r = rig(), at = (m, here) => ({ stop: 7, m, m0: 400, here: !!here }); r.g.show(false); r.g.leg(at(400)); r.go(500); assert.equal(r.act(), 'idle')
  r.g.leg(at(190)); assert.equal(r.act(), 'talk'); r.go(2000); r.g.leg(at(85)); assert.equal(r.act(), 'sniff'); assert.equal(r.said('near'), 1); r.go(5000); assert.equal(r.act(), 'sniff', '一直闻着')
  r.g.scroll(); assert.equal(r.act(), 'walk'); r.go(700); assert.equal(r.act(), 'sniff'); r.g.leg(at(15, true)); assert.equal(r.act(), 'cheer'); r.go(2500); assert.equal(r.act(), 'idle')
  r.g.leg(at(80)); r.go(100); r.g.leg(at(15, true)); r.go(3000); assert.equal(r.said('near'), 1); assert.equal(r.said('here'), 1); assert.equal(r.said('walk'), 1)
  r.g.leg({ stop: 8, m: 60, m0: 300, here: false }); assert.equal(r.said('near'), 2, '下一站重新来')
})
test('没有下一站、没有定位：不闻、不提距离，照样睡', () => {
  const r = rig(); r.g.show(false); r.g.leg(null); r.go(3000); r.g.leg({ stop: 1, m: null, m0: 0, here: false }); r.go(3000); assert.equal(r.act(), 'idle'); assert.equal(r.log.filter((l) => l[1] === 'line').length, 0); r.go(20000); assert.equal(r.act(), 'sleep')
})
test('旧玩法在正文里开着时不提醒', () => { const r = rig(); r.g.show(false); r.g.game(true); r.g.leg({ stop: 1, m: 40, m0: 400, here: false }); r.go(3000); assert.equal(r.said('near'), 0); r.g.game(false); assert.equal(r.said('near'), 1) })
test('头一回从右边走进来，走完才提醒', () => {
  const r = rig(); r.g.show(true); assert.deepEqual(r.log[0].slice(1), ['enter', { from: 'right' }]); assert.ok(/^translate|transform/.test(r.view.move)); r.g.leg({ stop: 1, m: 60, m0: 100, here: false }); r.go(1000); assert.equal(r.act(), 'walk'); assert.equal(r.said('near'), 0); r.go(2500); assert.equal(r.said('near'), 1)
})
test('收着：话都不说，也不会自己出来；减弱动态照样醒、照样提醒', () => {
  const r = rig({ tucked: true }); r.g.show(false); r.g.leg({ stop: 1, m: 60, m0: 100, here: false }); r.go(4000); r.g.done(); r.go(4000); assert.equal(r.view.line, ''); assert.equal(r.body.tucked, true)
  const q = rig({ reduced: true }); q.g.show(false); q.g.leg({ stop: 1, m: 60, m0: 100, here: false }); assert.ok(q.view.line); q.go(25000); assert.equal(q.act(), 'sleep'); q.g.touch(); assert.equal(q.act(), 'idle')
})
test('收场以后一个定时器都不留', () => { const r = rig(); r.g.show(false); r.go(100); r.g.hide(); const n = r.log.length; r.go(40000); assert.equal(r.log.length, n) })

test('五只都一样：说话的气泡不会碰到「边走边听」（离底 26、高 48）', () => {
  let worst = 1e9
  for (const id of Object.keys(PETS)) for (const [W, H] of [[320, 568], [375, 667], [390, 844], [430, 932]]) for (const k of ['on', 'wake', 'near', 'here', 'walk', 'ok', 'poke']) {
    const line = createLines(id), seen = {}
    const body = createPet({ base: () => 0, W, H, pet: id, mode: 'corner', data: {}, onView: (v) => Object.assign(seen, v), emit() {} })
    for (let i = 0; i < 4; i++) { const t = line(k); assert.ok(!t.includes('{pet}')); if (id !== 'peng') assert.ok(!t.includes('阿蓬')); body.say(t); worst = Math.min(worst, /bottom:/.test(seen.say) ? Number(/bottom:(-?\d+)px/.exec(seen.say)[1]) : H - Number(/top:(\d+)/.exec(seen.say)[1]) - Number(/min-height:(\d+)/.exec(seen.say)[1])) }
  }
  assert.ok(worst > 26 + 48, '气泡最低离底 ' + worst)
})
test('下一站：别的章的、结局章、走完了都不算', () => {
  const loc = { latitude: 31.2, longitude: 121.4 }, n = { nodeId: 5, chapterId: 1, lat: 31.2009, lng: 121.4 }, d = { nextNode: n, chapter: { id: 1 }, flowCompass: { state: 'far' } }
  const a = distance(d, loc); assert.ok(a.m > 95 && a.m < 105); assert.equal(a.here, false); assert.equal(distance({ ...d, flowCompass: { state: 'here' } }, loc).here, true); assert.equal(distance(d, null).m, null)
  for (const x of [{ nextNode: null }, { allDone: true }, { chapter: { id: 2 } }, { chapter: { id: 1, ending: true } }]) assert.equal(distance({ ...d, ...x }, loc), null)
})
test('头像：阿蓬和网页裁的是同一块；五只都在一格里，不裁到旁边', () => {
  const s = faceStyle('peng', 'x'), [px, py, sx, sy] = s.match(/[\d.]+(?=%)/g).map(Number), box = 42, w = sx / 100 * box, h = sy / 100 * box
  assert.ok(Math.abs(w - 2720 * 0.262) < 2.5); assert.ok(Math.abs((box - w) * px / 100 + 93 * 0.262) < 1); assert.ok(Math.abs((box - h) * py / 100 + 808 * 0.262) < 1)
  for (const id of Object.keys(PETS)) { const [x, y, e] = FACE[id]; assert.ok(x >= 0 && x + e <= 340 && y >= 0 && y + e <= 360, id); assert.match(faceStyle(id, 'x', 'cyber'), /border-radius:8px/) }
})
