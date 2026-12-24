'use strict'
// 第 97 条：长选项描过的停手不退；过八成再停手自己描完；不到的接着描能续上；改描别的才慢慢退。短选项照旧。两个短选项放大、往中间挪。选字的字块离底边 34。
// 样例都是自己编的，不是真实路线的字。
const test = require('node:test'), A = require('node:assert/strict'), path = require('node:path')
const HERE = path.resolve(process.env.XCX || path.join(__dirname, '../../..')), C = path.join(HERE, 'pages/playrun/components')
const { Model } = require(path.join(C, 'q-story/engine/model.js')), S = require(path.join(C, 'q-shell/layout.js'))
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'], LONG = ['把门边那把旧伞撑开，走进雨里，去对岸找点灯的人', '留在屋里，把十七封没寄出的信按日期重新排一遍吧'], MID = ['先把窗户关上再说吧', '去问问楼下的那个人'], SHORT = ['敲门', '推门']
const wide = (t, z) => Array.from(t).reduce((a, c) => a + (c > '\u2e7f' ? z : z * 0.55), 0)
function play(labels, o) {
  const s = { t: 0, ev: [] }, x = Object.assign({ W: 390, H: 844 }, o)
  const f = S.whole(S.frame({ w: x.W, h: x.H, dpr: 2, safe: 0 }, { contentTop: 94, actionTop: 50, actionRight: 100, mid: 66 }))
  s.m = Model(Object.assign({ W: x.W, top: f.top + 10, bottom: f.bottom - 6, look: 'stardust', dice: true, reduced: false, data: { stepId: 'a', q: '雨还没停', body: '屋里只剩一盏灯，你站在门边。', hints: [], options: labels.map((label, i) => ({ id: 'o' + i, label })) }, measure: (t, z) => wide(t, z), now: () => s.t, on: (n, v) => s.ev.push([n, v]) }, x))
  s.f = f; s.got = () => s.ev.filter((e) => e[0] === 'answer').map((e) => e[1].index); s.r = (i) => s.m.z.m.o[i]
  s.run = (sec) => { for (let i = 0; i < Math.round(sec * 60); i += 1) { s.t += 1 / 60; s.m.step(1 / 60, s.t) } }
  s.spot = (r, a) => { const l = r.lines.find((q) => a <= q.a0 + q.w) || r.lines[r.lines.length - 1]; return [l.x + a - l.a0, l.y + r.lh / 2] }
  /** 从 from 描到第 i 句的 part 成，松手 */
  s.write = (i, part, keep) => { const r = s.r(i); s.m.down(s.spot(r, r.s)); for (let a = r.s; a <= r.L * part && s.m.z.dn; a += 4) { s.m.move(s.spot(r, a)); s.run(1 / 60) } s.run(0.3); if (!keep) s.m.up() }
  s.run(3); return s
}
for (const look of LOOKS) for (const W of [320, 390, 430]) test(`${look} ${W}：长选项只差最后一个字停手，自己描完、交上；没有退`, () => {
  const s = play(LONG, { look, W, H: W * 2.16 }), r = s.r(0); A.ok(r.lines.length >= 2); s.write(0, (r.L - r.fs) / r.L); const at = r.s; A.ok(at > r.L * 0.8 && !s.got().length)
  let low = at; for (let i = 0; i < 60 && !s.got().length; i += 1) { s.run(1 / 30); low = Math.min(low, r.s) } A.deepEqual(s.got(), [0]); A.ok(low >= at - 0.01)
})
for (const look of LOOKS) test(`${look}：不到八成停在那里等，十秒都不退；从停的地方接着描到底`, () => {
  const s = play(LONG, { look }), r = s.r(0); s.write(0, 0.55); const at = r.s; s.run(10); A.ok(Math.abs(r.s - at) < 0.01, `${at} → ${r.s}`); A.deepEqual(s.got(), []); A.ok(s.r(1).gone < 0.05, '等着的时候另一句看不清')
  s.write(0, 0.7); A.ok(r.s > at); s.run(5); A.ok(r.s >= r.L * 0.68); s.write(0, 1); s.run(1); A.deepEqual(s.got(), [0])
})
test('改描别的一条：停着的那条跟着一点点退，不是一下子没了；最后交的是后描的', () => {
  const s = play(LONG), r = s.r(0), q = s.r(1); s.write(0, 0.6); s.run(2); const at = r.s, seen = []; A.ok(at > r.L * 0.5, '已经退了')
  s.m.down(s.spot(q, q.s)); for (let a = q.s; a < q.L * 0.7; a += 4) { s.m.move(s.spot(q, a)); s.run(1 / 60); seen.push(r.s) }
  A.ok(seen[2] > at * 0.95); A.ok(seen.every((v, i) => !i || seen[i - 1] - v < 24), '一下子掉了一截'); s.run(0.5); A.ok(r.s <= r.lo + 1, `还留着 ${r.s}`)
  for (let a = q.L * 0.7; a <= q.L; a += 4) { s.m.move(s.spot(q, a)); s.run(1 / 60) } s.run(1); s.m.up(); s.run(1); A.deepEqual(s.got(), [1])
})
test('碰了一下别的一句又回来：原来描的还在', () => { const s = play(LONG), r = s.r(0); s.write(0, 0.6); s.run(2); const at = r.s; A.ok(at > r.L * 0.5, '已经退了'); s.m.down(s.spot(s.r(1), 60)); s.run(0.05); s.m.up(); s.run(3); A.ok(Math.abs(r.s - at) < 1); A.deepEqual(s.got(), []); s.write(0, 1); s.run(1); A.deepEqual(s.got(), [0]) })
test('电话打进来那种打断：过了八成也不替人交，停着；按返回能存下写到哪', () => {
  const s = play(LONG), r = s.r(0); s.write(0, 0.9, true); s.m.up(true); s.run(5); A.deepEqual(s.got(), []); A.ok(r.s >= r.L * 0.85); const k = s.m.save(); A.equal(k.id, 'o0'); A.ok(k.at > 0.8)
})
test('一行的中长选项也不退；点一下只渗一点的照旧退', () => {
  const s = play(MID), r = s.r(0); s.write(0, 0.6); const at = r.s; s.run(5); A.ok(Math.abs(r.s - at) < 0.01)
  const p = play(LONG), q = p.r(0); p.m.down(p.spot(q, q.L * 0.6)); p.run(0.1); p.m.up(); p.run(4); A.ok(Math.abs(q.s - q.s0) < 1); A.deepEqual(p.got(), [])
})
test('短选项手感不变：停手 0.75 秒以后退回去，过八成也不自己描完', () => { const s = play(['走去敲一敲门', '在楼下等']), r = s.r(0); s.write(0, 0.85); const at = r.s; A.ok(at < r.L - 5 && at > r.L * 0.8); s.run(0.6); A.ok(Math.abs(r.s - at) < 0.01); s.run(3); A.ok(Math.abs(r.s - r.s0) < 1); A.deepEqual(s.got(), []) })
test('没开掷骰：长的短的都照旧退，字号不动，起笔过 76（真机 89）', () => { for (const L of [LONG, ['走去敲一敲门', '在楼下等']]) { const s = play(L, { dice: false }), r = s.r(0); s.write(0, 0.85); s.run(5); A.ok(Math.abs(r.s - r.s0) < 1); A.equal(r.lines[0].x, 76); A.equal(r.fs, s.m.z.z.o); A.deepEqual(s.got(), []) } })

for (const look of LOOKS) for (const W of [320, 360, 390, 430]) test(`${look} ${W}：两个短选项放大、在屏正中，起笔过 76，描得完`, () => {
  const s = play(SHORT, { look, W, H: Math.round(W * 2.16) }), r = s.r(0), l = r.lines[0]; A.ok(r.fs >= s.m.z.z.o * 1.3, `${r.fs}`); A.ok(l.x >= 76); A.ok(Math.abs(l.x + l.w / 2 - W / 2) <= 6, `中心 ${l.x + l.w / 2}`); s.m.z.runs.forEach((q) => A.ok(q.y + q.h <= s.f.bottom)); s.write(0, 1); s.run(1); A.deepEqual(s.got(), [0])
})
test('选过短的再走一段：写的那句大小、位置不跳；结局排回来也在原处', () => {
  const s = play(SHORT), l = s.r(0).lines[0], x = l.x, fs = s.r(0).fs; s.write(0, 1); s.run(1); s.m.next({ stepId: 'b', q: '', body: '门开了一条缝。', options: LONG.map((label, i) => ({ id: 'p' + i, label })), hints: [] }); s.run(4); A.equal(s.m.z.prev.lines[0].x, x); A.equal(s.m.z.prev.fs, fs)
  s.write(1, 1); s.run(1); const y = s.r(1).lines[0].x; s.m.end('天亮了。'); s.run(4); A.equal(s.m.z.st, 'over'); A.deepEqual(s.m.z.runs.map((r) => [r.lines[0].x, r.fs]), [[x, fs], [y, s.m.z.z.o]]); A.deepEqual(s.ev.find((e) => e[0] === 'over')[1].said.map((q) => q.x), [x, y])
})

test('选字：字块最后一排离安全区以上的底边 34 起；没开掷骰的不动；320×568 字多也放得下', () => {
  const { tray, board } = require(path.join(C, 'q-spell/model.js'))
  for (const [w, h, safe] of [[320, 568, 0], [320, 693, 0], [360, 800, 0], [390, 844, 34], [407, 904, 24], [430, 932, 34]]) for (const n of [6, 8, 12]) {
    const f = S.frame({ w, h, dpr: 2, safe }, { contentTop: h < 600 ? 64 : 94, actionTop: h < 600 ? 20 : 50, actionRight: 100, mid: h < 600 ? 40 : 66 }), a = S.area(f, 32.4, 'spell', true), area = Object.assign({}, a, { bottom: a.bottom - 2 }), L = tray(n, area, w < 350 ? 64 : 76)
    A.ok(h - safe - (L.y + L.h) >= 34, `${w}×${h} ${n} 块：${h - safe - L.y - L.h}`); A.ok(L.size >= 44); const B = board(Array.from('失物招领处'), area, L.y - 12, 'paper', 2, w < 350 ? 64 : 76); A.ok(Math.min(B.cw, B.ch) / 2 >= 32, `${w}×${h} ${n} 块：匾上一格 ${Math.min(B.cw, B.ch) / 2}`); A.ok(B.y + B.H <= L.y)
    A.equal(S.area(f, 32.4, 'spell').bottom, f.bottom)
  }
})
