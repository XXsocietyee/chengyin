'use strict'
// K：照片尽量大（左右 20、两张之间 16、整块上下居中，取最小那张最大的，差不到一成取行数少的）；没到的一点不画，到了才淡进来，露过面的不挪；读正文时就开始取下一题的图。
const test = require('node:test'), A = require('node:assert/strict'), path = require('node:path')
const X = path.resolve(process.env.XCX || path.join(__dirname, '../../..')), D = path.join(X, 'pages/playrun/components/q-image/engine')
const S = require(path.join(D, 'shape.js')), { createModel } = require(path.join(D, 'model.js')), ahead = require(path.join(D, 'ahead.js')), { open, sleep } = require('../m7-q/kit.js')
const box = (r) => ({ l: r.x - r.w, r: r.x + r.w, t: r.y - r.h, b: r.y + r.h }), least = (R) => Math.min(...R.map((r) => Math.sqrt(4 * r.w * r.h)))
for (const [W, H] of [[320, 320], [390, 560], [407, 610], [430, 640]]) for (const n of [2, 3, 4]) test(`${W} 宽 ${n} 张：横的、竖的、混着，都比原来大，隔 16，居中，圈不压旁边`, () => {
  for (const ar of [[4 / 3, 4 / 3, 4 / 3, 4 / 3], [0.75, 0.75, 0.75, 0.75], [4 / 3, 0.75, 1, 0.75]].map((a) => a.slice(0, n))) {
    const R = S.layout(ar, 34, 34 + H, W, true), old = S.layout(ar, 34, 34 + H, W), B = R.map(box); A.ok(least(R) >= least(old) * 0.9 - 0.1, `${least(R)} ${least(old)}`)
    const l = Math.min(...B.map((b) => b.l)), r = Math.max(...B.map((b) => b.r)), t = Math.min(...B.map((b) => b.t)), b = Math.max(...B.map((q) => q.b)); A.ok(l >= 19.9 && r <= W - 19.9); A.ok(Math.abs((t + b) / 2 - 34 - H / 2) < 1); A.ok(t >= 33.9 && b <= 34 + H + 0.1); A.ok(r - l > W - 41 || b - t > H - 3, '还没顶满')
    R.forEach((p, i) => { A.ok(Math.abs(p.w / p.h - ar[i]) < 0.01); S.ring(p, i, 90, 1, null, 5).forEach((q) => B.forEach((o, j) => { if (j !== i) A.ok(q[0] + q[2] <= o.l || q[0] - q[2] >= o.r || q[1] + q[2] <= o.t || q[1] - q[2] >= o.b, `第 ${i + 1} 张的圈压到第 ${j + 1} 张`) })) })
  }
})
const model = (o) => { const s = { t: 0 }; s.m = createModel(Object.assign({ n: 3, look: 'paper', dice: true, W: 390, H: 640, y0: 34, y1: 600, now: () => s.t, kick() {}, answer() {}, settle() {}, feel() {}, busy() {}, step() {}, ready() {}, changed() {} }, o)); s.run = (sec) => { for (let i = 0; i < sec * 60; i += 1) { s.t += 1 / 60; s.m.step(1 / 60, s.t) } }; return s }
test('没到的一点不画：没有框、不明暗；到了一张只有它自己淡进来；露过面的不挪', () => {
  const s = model(), g = s.m.g; s.run(3); A.ok(g.on.every((v) => v === 0)); A.equal(g.wave, undefined); A.equal(s.m.step(1 / 60, s.t + 1 / 60), false, '什么都没有还在一帧帧画')
  for (const f of ['draw.js', 'glsl.js']) A.doesNotMatch(require('fs').readFileSync(path.join(D, f), 'utf8'), /strokeRect\(-r\.w|hold\(|uWv/, f + ' 还画着空框')
  const R = g.R.map((r) => Object.assign({}, r)); R[1] = S.inBox(R[1], 0.75); s.m.part(R, [false, true, false], [false, false, false]); const was = [g.R[1].x, g.R[1].y, g.R[1].w]; A.deepEqual(was, [R[1].x, R[1].y, R[1].w], '头一张该直接在自己的位置上')
  s.run(0.1); A.ok(g.on[1] > 0 && g.on[1] < 1, '一下子就出来了'); s.run(1); A.deepEqual([...g.on], [0, 1, 0]); A.deepEqual([g.R[1].x, g.R[1].y, g.R[1].w], was)
})
test('减少动态：到了直接在', () => { const s = model({ reduced: true }), g = s.m.g; s.run(1.7); s.m.part(g.R, [true, false, false], [false, false, false]); s.run(0.05); A.equal(g.on[0], 1) })
test('进题前就到齐的：不出占位，跟着整张浮上来', () => { const s = model(); s.m.ready([1, 1, 1], []); A.deepEqual([...s.m.g.on], [1, 1, 1]) })
for (const [n, gap] of [[3, 0], [4, 0], [3, 0.03], [3, 0.3], [4, 0.6]]) for (const reduced of [false, true]) test(`${n} 张隔 ${gap} 秒接连到${reduced ? '，减少动态' : ''}：每张都是自己的宽高，不拉扁`, () => {
  const s = model({ n, reduced }), g = s.m.g, ar = Array(n).fill(4 / 3), here = Array(n).fill(false), none = Array(n).fill(false)
  for (let i = 0; i < n; i += 1) { ar[i] = 0.75; here[i] = true; const R = S.layout(ar, 34, 600, 390, true).map((r) => Object.assign({ a: 0 }, r)); if (i < n - 1) s.m.part(R, here.slice(), none); else s.m.ready(ar.slice(), none, R); if (gap) s.run(gap) }
  s.run(1.5); g.R.forEach((r, i) => A.ok(Math.abs(r.w / r.h - 0.75) < 0.01, `第 ${i + 1} 张成了 ${(r.w / r.h).toFixed(2)}`)); A.ok([...g.on].every((v) => v === 1))
})
test('没开掷骰：摆法照旧', () => { const R = S.layout([1, 1, 1], 34, 594, 390); A.ok(Math.min(...R.map((r) => r.x - r.w)) >= 25.9); A.equal(model({ dice: false }).m.g.on, undefined) })

const url = (i) => `https://x.test/${'abc'[i]}.jpg`
test('读正文时就取下一题的图；每张 1.5 秒，读了 5 秒再点开，图已经在手上，不再发一遍', async (t) => {
  const asked = [], jobs = [], w = await open({ dice: true, rolls: [15], kinds: ['image'] }); t.after(() => { ahead.stop(); if (!w.page._playDisposed) w.close() })
  global.wx.createOffscreenCanvas = () => ({ width: 1, height: 1, getContext: () => null, createImage() { const im = { width: 240, height: 180 }; let src = ''; Object.defineProperty(im, 'src', { get: () => src, set(v) { src = v; if (/x\.test/.test(v)) { asked.push(v); jobs.push(() => im.onload && im.onload()) } } }); return im } })
  await w.opening(); w.page.data.nodes.forEach((n) => { n.advancedConfig = { qa: { enabled: true, mode: 'PICK', options: [0, 1, 2].map((i) => ({ id: 'abc'[i], label: 'abc'[i], img: url(i) })) } } })
  w.page.openChapterFull(); await sleep(30); A.deepEqual(asked, [0, 1, 2].map(url), '读正文时没去取'); jobs.forEach((f) => f()); await sleep(5); w.page.openChapterFull(); await sleep(20); A.equal(asked.length, 3, '重铺一遍又取了')
  const live = require(path.join(D, 'ahead.js'))   // 页面开起来以后模块是新的一份
  const got = await Promise.race([Promise.all([0, 1, 2].map((i) => live.take(url(i)))), sleep(20)]); A.ok(got && got.every((im) => im && im.width === 240), '点开时图不在手上')
})
