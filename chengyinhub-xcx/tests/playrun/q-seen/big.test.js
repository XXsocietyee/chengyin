'use strict'
// E、F：分类两边的名字和东西一样大、站在各自那半的正中；排序、配对、分类整块占题面以下空当的 65%～80%、中心在屏高 55% 上下、字 26 起步。手点的地方跟着走。没开掷骰的照旧。
const test = require('node:test'), A = require('node:assert/strict'), path = require('node:path')
const C = path.join(path.resolve(process.env.XCX || path.join(__dirname, '../../..')), 'pages/playrun/components')
const O = require(path.join(C, 'q-order/layout.js')), M = require(path.join(C, 'q-match/engine/model.js')), T = require(path.join(C, 'q-match/engine/type.js')), G = require(path.join(C, 'q-sorting/layout.js')), K = require(path.join(C, 'q-sorting/model.js')), S = require(path.join(C, 'q-shell/layout.js'))
const SIZES = [[320, 568], [390, 844], [407, 904], [430, 932]], LOOKS = ['stardust', 'paper', 'survival', 'cyber'], measure = (f, t) => { const z = parseFloat(/(\d+(\.\d+)?)px/.exec(f)[1]); return Array.from(t).reduce((a, c) => a + (c > '\u2e7f' ? z : z * 0.55), 0) }
const SHORT = ['钥匙', '伞', '帽子', '早班车票'], LONG = ['写着名字的课本，封皮已经磨破了', '磨花了的硬币', '绣着地址的手帕，叠得很整齐', '单只的旧手套', '早班车票', '没有寄出去的信封', '发卡', '一把很旧的黑雨伞']
const space = (w, h, kind) => { const low = h < 600, f = S.frame({ w, h, dpr: 2, safe: low ? 0 : 34 }, { contentTop: low ? 64 : 94, actionTop: low ? 20 : 50, actionRight: 100, mid: low ? 40 : 66 }), a = S.area(f, 32.4, kind, true), stem = f.qTop + 32.4; return { a, stem, free: a.bottom - stem } }
const fill = (at, top, h, H, min) => { A.ok(h / at.free >= (min || 0.65) && h / at.free <= 0.81, `占 ${(h / at.free).toFixed(2)}`); A.ok(Math.abs((top + h / 2) / H - 0.55) < 0.06, `中心 ${((top + h / 2) / H).toFixed(3)}`) }

for (const [w, h] of SIZES) {
  test(`${w}×${h} 排序：三四条的 26 号字，离纸边 28，整块占位、居中；八条长的不出屏`, () => {
    for (const mat of LOOKS) for (const n of [3, 4]) { const at = space(w, h, 'order'), L = O.layout(SHORT.slice(0, n), at.a, mat, 'x', measure, false, true); A.equal(L.fs, 26); A.ok(L.tx >= Math.round(28 * Math.min(1, w / 390))); if (w >= 390) fill(at, L.top, L.H, h); A.ok(L.top + L.H <= at.a.bottom); A.ok(L.top >= at.a.top + 38) }
    const at = space(w, h, 'order'), L = O.layout(LONG, at.a, 'paper', 'x', measure, false, true); A.ok(L.top + L.H <= at.a.bottom + 0.5); A.ok(L.rows * L.lh <= L.h); A.ok(L.h >= 40); if (w >= 390) A.ok(L.fs >= 18, `${L.fs}`)
  })
  test(`${w}×${h} 分类：名字和东西一样大、各在半边正中；整块占位、居中`, () => {
    for (const look of LOOKS) for (const names of [['找得到', '找不到'], ['写着名字能找到主人', '什么记号也没有']]) for (const list of [SHORT, LONG.slice(1, 6), LONG]) {
      const at = space(w, h, 'sorting'), items = list.map((label, i) => ({ id: 'i' + i, label })), m = K.createModel({ data: { bins: names.map((label, i) => ({ id: 'b' + i, label })), items, step: false, done: null }, area: at.a, look, face: 'x', measure, dice: true, now: () => 0 }), L = m.G.L
      A.ok(L.bot <= at.a.bottom && L.top >= at.a.top); if (L.tall) continue; A.ok(L.nm.mid, '名字还贴着角'); A.equal(L.nm.px, L.s); A.ok(/^(500|600) /.test(L.nm.hf)); L.nm.hl.forEach((q) => { A.ok(q.w / 2 <= L.nm.mid - 12, '名字出了自己那半'); if (L.s > 18) A.ok(q.L.length <= 2) })
      L.rows.forEach((r, i) => { A.ok(r.y1 < L.bot); if (i) A.ok(r.y0 - L.rows[i - 1].y1 >= 14) }); if (w >= 390) { A.ok(L.s >= 18, `${L.s}`); if (list === SHORT) { A.ok(L.s >= (names[0].length > 8 ? 24 : 26)); fill(at, L.top, L.bot - L.top, h) } }
      m.hits().slice(1).forEach((k, i) => A.ok(k.top <= L.rows[i].y0 && k.top + k.h >= L.rows[i].y1, '手点的地方没跟着字'))
    }
  })
  test(`${w}×${h} 配对：整块占位、居中；两边条数不一样也各自居中，不出屏`, () => {
    const at = space(w, h, 'match'); for (const [N, R] of [[2, 2], [3, 3], [4, 4], [3, 4], [3, 5], [2, 5], [6, 7]]) {
      const top = at.a.top, L = M.layout(R, w, top, at.a.bottom, { N, mid: h * 0.55 }), left = L.y + N * L.H / 2, y0 = L.y + (L.rest - L.lead) * L.H, right = y0 + R * L.H / 2
      A.ok(Math.abs(left - right) < 1, `左 ${left} 右 ${right}`); A.ok(y0 >= top - 1 && L.y + (R - L.lead) * L.H <= at.a.bottom + 1, '碰过以后出屏了'); if (w >= 390 && R < 6) fill(at, y0, R * L.H, h, 0.6); A.ok(L.H >= 40)
    }
  })
}
test('配对的字：短的 26 号，一行一行在自己那半张里居中', () => {
  const g = { font: '', measureText(t) { return { width: measure(this.font, t) } } }; for (const mat of LOOKS) { const F = T.setType(g, ['下雨', '锁门', '伞', '信封'], mat, 178, 150, 'x', { N: 2, lw: 178, rw: 178, big: 1 }); A.equal(F.z, 26); A.ok(F.mid) }
  const F = T.setType(g, ['信写好了，寄不出去', '那句话只录过一遍', '邮票', '录音带'], 'cyber', 178, 122, 'x', { N: 2, lw: 178, rw: 178, big: 1 }); A.ok(F.z >= 18); F.l.forEach((l) => l.forEach((t) => A.ok(measure(`500 ${F.z}px x`, t) <= 122.6)))
})
for (const [N, R] of [[3, 3], [3, 4], [3, 5]]) test(`配对 ${N} 对 ${R}：从上到下都拖得上、点得上，全连上以后停在左边那几行`, () => {
  for (const by of ['拖', '点']) {
    const H = 100, L = M.layout(R, 390, 200, 800, { N, mid: 464 }), log = [], end = [], m = M.createModel({ mat: 'cyber', N, SN: R, H, xs: L.xs, sw: L.sw, y: 0, lead: L.lead, rest: L.rest, step: true, kick() {}, moved() {}, all() {}, busy() {}, count() {}, feel() {}, bite: (k, i) => log.push([k, i]), settle: (d) => end.push(d) }); let t = 0
    const run = (sec) => { for (let i = 0; i < sec * 60; i += 1) { t += 1 / 60; m.step(1 / 60, t) } }; run(2)
    for (let k = 0; k < N; k += 1) {
      const i = R - 1 - k, s = m.g.S[i], y = s.y + H / 2; A.ok(m.down(1, [L.xs + 60, y]), '没拿住'); A.ok(k > 0 || L.rest === 0 || m.g.rest === 0)
      if (by === '拖') { const to = k * H + H / 2; for (let q = 1; q <= 20; q += 1) { m.move(1, [L.xs + 60 - 30 * q / 20, y + (to - y) * q / 20]); run(1 / 60) } run(0.5); m.up(1) } else { m.up(1); m.down(1, [40, k * H + H / 2]); m.up(1); run(0.8) }
      A.deepEqual(log[k], [k, i]); m.receive({ ok: true, rows: [k] }); run(1.2); A.ok(Math.abs(s.y - k * H) < 1); A.equal(new Set(m.g.S.map((q) => q.slot)).size, R, '两条叠在一格')
    }
    run(4); A.ok(end.some((d) => d.ok)); A.equal(end.find((d) => d.ok).at.h, N * H + 16)
  }
})
test('配对：做到一半退出再进，条还在原来那几格', () => {
  const mk = () => M.createModel({ mat: 'paper', N: 3, SN: 4, H: 100, xs: 180, sw: 356, y: 0, lead: 0, rest: -0.5, step: true, kick() {}, moved() {}, all() {}, busy() {}, count() {}, feel() {}, bite() {}, settle() {} }), a = mk(), b = mk(); a.g.S[0].slot = 2; a.g.S[2].slot = 0; b.restore({ slots: a.kept().slots }); A.deepEqual(b.g.S.map((s) => s.slot), [2, 1, 0, 3])
})
test('没开掷骰：三种都照旧', () => {
  const at = space(390, 844, 'order'), L = O.layout(SHORT, at.a, 'paper', 'x', measure); A.equal(L.fs, 21); A.equal(L.h, 92); A.equal(L.tx, 12); const q = M.layout(4, 390, 200, 800); A.equal(q.H, 126); A.equal(q.lead, undefined)
  const s = G.sheet({ measure, W: 390, H: 844, face: 'x', look: 'paper', names: ['找得到', '找不到'], items: SHORT.map((label, i) => ({ id: i, label })), top: 220, bot: 780 }); A.equal(s.s, 18); A.equal(s.nm.mid, undefined); A.equal(s.top, 220)
})
