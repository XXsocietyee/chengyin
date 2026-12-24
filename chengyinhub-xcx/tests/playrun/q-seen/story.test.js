'use strict'
// A：剧情选择的短选项再放大（两三个字的 64）、整组在屏高 58% 上下、隔 56 以上；能动 0.8 秒后轮流从头描到尾示范，手一碰就停。没开掷骰的一处不变。
// XCX=改以前那一份 跑，会红。
const test = require('node:test'), A = require('node:assert/strict'), path = require('node:path')
const C = path.join(path.resolve(process.env.XCX || path.join(__dirname, '../../..')), 'pages/playrun/components')
const { Model } = require(path.join(C, 'q-story/engine/model.js')), S = require(path.join(C, 'q-shell/layout.js'))
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'], SIZES = [[320, 568], [390, 844], [407, 904], [430, 932]]
function play(labels, o) {
  const s = { t: 0, ev: [] }, x = Object.assign({ W: 390, H: 844 }, o), low = x.H < 600
  const f = S.whole(S.frame({ w: x.W, h: x.H, dpr: 2, safe: low ? 0 : 34 }, { contentTop: low ? 64 : 94, actionTop: low ? 20 : 50, actionRight: 100, mid: low ? 40 : 66 }))
  s.m = Model(Object.assign({ W: x.W, H: x.H, top: f.top + (low ? 4 : 10), bottom: f.bottom - (low ? 0 : 6), look: 'stardust', dice: true, reduced: false, data: { stepId: 'a', q: '门关着', body: '里面有人说话，声音很轻。', hints: [], options: labels.map((label, i) => ({ id: 'o' + i, label })) },
    measure: (t, z) => Array.from(t).reduce((a, c) => a + (c > '\u2e7f' ? z : z * 0.55), 0), now: () => s.t, on: (n, v) => s.ev.push([n, v]) }, o))
  s.f = f; s.x = x; s.o = () => s.m.z.m.o; s.got = () => s.ev.filter((e) => e[0] === 'answer').length
  s.run = (sec) => { for (let i = 0; i < Math.round(sec * 60); i += 1) { s.t += 1 / 60; s.m.step(1 / 60, s.t) } }
  while (s.m.z.st === 'in') s.run(1 / 60)
  return s
}
const box = (s) => { const L = s.o(), a = L[0], b = L[L.length - 1]; return { mid: (a.y + b.y + b.h) / 2 / s.x.H, gaps: L.slice(1).map((r, i) => r.y - L[i].y - L[i].h), low: b.y + b.h } }

for (const look of LOOKS) for (const [W, H] of SIZES) {
  test(`${look} ${W}×${H}：四个字以内的字号 60 上下、放不下才小，整组中心在 58% 上下，隔 56 以上`, () => {
    for (const L of [['敲门', '推门'], ['敲门', '推门', '车票'], ['早班车票', '钥匙']]) {
      const s = play(L, { look, W, H }), b = box(s)
      s.o().forEach((r) => { A.equal(r.lines.length, 1); const most = Math.max(...L.map((t) => t.length)), want = Math.min(H > 600 ? 60 : 40, (W - 76 - 44 * W / 390) / most - 1.5); A.ok(r.fs >= want && r.fs <= 72, `${L} 字号 ${r.fs}`); A.ok(r.lines[0].x >= 76); A.ok(r.lines[0].x + r.lines[0].w <= W - 36) })
      A.ok(Math.abs(b.mid - 0.58) < (H > 600 ? 0.035 : 0.06), `中心 ${b.mid}`); A.ok(b.low <= s.f.bottom); if (W >= 390) b.gaps.forEach((g) => A.ok(g >= 56, `隔 ${g}`)); else b.gaps.forEach((g) => A.ok(g >= 30, `隔 ${g}`))
    }
  })
  test(`${look} ${W}×${H}：五到八个字的一行放下，左右都留够`, () => {
    for (const L of [['把信封塞进门缝里', '坐早班车去对岸'], ['先去找钥匙', '戴上帽子走']]) {
      const s = play(L, { look, W, H }); s.o().forEach((r) => { const l = r.lines[0]; A.equal(r.lines.length, 1); A.ok(l.x >= 76 && l.x + l.w <= W - 44 * Math.min(1, W / 390) + 0.5, `${l.x} ${l.w}`) })
      const n = Math.max(...L.map((t) => t.length)), room = W - 76 - 44 * W / 390; A.ok(s.o()[0].fs >= Math.min(40, room / n) - 1.5, `${s.o()[0].fs}`)
    }
  })
}
test('示范：能动以后 0.8 秒开始，一条一条从头描到尾再退掉，不交；两轮以后停下', () => {
  const s = play(['敲门', '推门', '车票']); s.run(0.75); s.o().forEach((r) => A.ok(r.s <= r.lo + 0.5)); const order = []
  for (let i = 0; i < 60 * 8.4; i += 1) { s.run(1 / 60); s.o().forEach((r, k) => { if (r.s > r.L - 1.5 && order[order.length - 1] !== k) order.push(k) }) }
  A.deepEqual(order, [0, 1, 2]); A.equal(s.got(), 0); s.o().forEach((r) => A.ok(r.s <= r.lo + 0.5)); A.ok(s.m.demo()); s.run(9); A.equal(s.m.demo(), false); A.equal(s.got(), 0)
})
test('示范描到一半手碰下去：示范停，手下那条从起头算，别的退掉；示范过的不会当成已经写了交出去', () => {
  for (const at of [1.6, 2.1]) for (const i of [0, 1]) {
    const s = play(['敲门', '推门']); s.run(at); const r = s.o()[i], q = s.o()[1 - i]; A.ok(s.o()[0].s > s.o()[0].lo + 20)
    s.m.down([r.lines[0].x + r.L - 4, r.y + r.lh / 2]); s.run(0.3); A.ok(!s.m.z.lure); A.equal(s.got(), 0); A.ok(r.s <= r.s0 + 40); A.ok(q.s <= q.lo + 0.5, '另一条还留着'); s.m.up(); s.run(3); A.equal(s.got(), 0); for (let n = 0; n < 2; n += 1) { A.equal(s.m.demo(), true, '没写成，手停了再演（hint-q）'); s.run(7) } A.equal(s.m.demo(), false); A.equal(s.got(), 0)
  }
})
test('读屏点按：示范到一半也从头写完，只交一次', () => { const s = play(['敲门', '推门']); s.run(1.7); s.m.tap(1); s.run(1.5); A.equal(s.got(), 1) })
test('减少动态：不示范，第一个字描好停着', () => { const s = play(['敲门', '推门'], { reduced: true }), at = s.o().map((r) => r.s); s.run(6); A.deepEqual(s.o().map((r) => r.s), at); A.ok(at.every((v) => v > 20)); A.equal(s.m.demo(), false) })
test('长选项字号照旧，整组只往下挪不往上提；示范还是探一小截', () => {
  const L = ['把门留着，等她自己来拿', '抱上录音机，给她送过河去'], s = play(L), r = s.o()[0]; A.ok(r.fs <= 28.5); A.ok(box(s).mid > 0.5); A.ok(box(s).low <= s.f.bottom); let far = 0; for (let i = 0; i < 400; i += 1) { s.run(1 / 60); far = Math.max(far, r.s - r.lo) } A.ok(far > 30 && far < 60)
})
test('正文很长、四条短选项：放得下，不出屏，不压正文', () => {
  for (const [W, H] of SIZES) { const s = play(['敲门', '推门', '车票', '钥匙'], { W, H, data: { stepId: 'a', q: '还有十分钟', body: '搬东西的车就要到了。录音机还放在窗台上，你打算怎么办？车灯照进来，照在那盘带子上，她还没有来。', hints: [], options: ['敲门', '推门', '车票', '钥匙'].map((label, i) => ({ id: 'o' + i, label })) } }); A.ok(s.m.z.fits); const z = s.m.z.m; A.ok(z.o[0].y >= z.b.y + z.b.h + 10); A.ok(box(s).low <= s.f.bottom); box(s).gaps.forEach((g) => A.ok(g >= 11)) }
})
test('四条短的、正文又长：先缩选项，正文一号不缩', () => {
  const d = (n) => ({ stepId: 'a', q: '还有十分钟', body: '搬东西的车就要到了。录音机还放在窗台上，你打算怎么办？', hints: [], options: ['敲门', '推门', '车票', '钥匙'].slice(0, n).map((label, i) => ({ id: 'o' + i, label })) })
  const a = play([], { data: d(2) }), b = play([], { data: d(4) }); A.equal(a.o()[0].fs, 64); A.ok(b.o()[0].fs < 64 && b.o()[0].fs >= 40, `${b.o()[0].fs}`); A.equal(b.m.z.m.b.fs, a.m.z.m.b.fs); A.equal(b.m.z.m.t.fs, a.m.z.m.t.fs)
})
test('没开掷骰：字号、示范照旧，起笔过 76', () => {
  const s = play(['敲门', '推门'], { dice: false }), r = s.o()[0]; A.equal(r.lines[0].x, 76); A.equal(r.fs, s.m.z.z.o); let far = 0; for (let i = 0; i < 400; i += 1) { s.run(1 / 60); far = Math.max(far, r.s - r.lo) } A.ok(far < 47)
})
