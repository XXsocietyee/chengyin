/* 手里那颗：占屏宽三成三、镜头是平的；扔出去平顺接回场景的镜头；停稳以后和场景里别的东西同一套 */
const test = require('node:test'), {assert, scene, makeDie, until, frozen, seed} = require('./help'), {VX, qv} = require('../engine/geom');
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'], SIZES = [[407, 888], [390, 844], [430, 932], [375, 812]];
/* 着色器拿到的那两块矩阵，自己乘一遍 */
const spot = (d, v) => { const {modelMatrix: m, vp} = d.body.U, w = [0, 1, 2].map(j => m[j] * v[0] + m[4 + j] * v[1] + m[8 + j] * v[2] + m[12 + j]), c = [0, 1, 3].map(j => vp[j] * w[0] + vp[4 + j] * w[1] + vp[8 + j] * w[2] + vp[12 + j]); return [c[0] / c[2], c[1] / c[2]]; };
const px = (S, d, v) => { const [x, y] = spot(d, v); return [(x + 1) / 2 * S.view.W, (1 - y) / 2 * S.view.H]; };
const span = a => Math.max(...a) - Math.min(...a);
/* 不管骰子怎么转：在它身上横、竖、朝人各伸一个半径，看画到哪 */
const cross = (S, d) => { const q = d.body.q, back = v => qv([-q[0], -q[1], -q[2], q[3]], v); return [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]].map(v => px(S, d, back(v))); };

test('四套外观、几种屏、几颗幸运：手里那颗都占屏宽三成三上下（五颗幸运是尖角朝人，轮廓窄一点）；小屏不比以前大', () => {
  for (const look of LOOKS) for (const [W, H] of SIZES) for (const luck of [0, 3, 5]) {
    const S = scene({gl: true, look, W, H}), d = makeDie(S, {luck}); for (let i = 0; i < 90; i++) S.tick(16);
    const w = span(VX.map(v => px(S, d, v)[0])) / W; assert.ok(w > .29 && w < .37, `${look} ${W}×${H} 幸运 ${luck} 占 ${w}`); S.free();
  }
  for (const [W, H] of [[375, 667], [320, 568]]) { const S = scene({gl: true, W, H}), d = makeDie(S, {}); for (let i = 0; i < 90; i++) S.tick(16); assert.equal(d.size, 1); S.free(); }
});
test('上半和下半一样大：不再上收下鼓。停稳以后和场景同一个镜头', async () => {
  const S = scene({gl: true, W: 407, H: 888}), d = makeDie(S, {}); for (let i = 0; i < 90; i++) S.tick(16);
  const lean = () => { const V = S.view, p = d.body.mid, r = d.body.R * d.size, e = V.eye(), D = -p[2] - V.dz, L = Math.hypot(...e.map((v, i) => v - p[i])), up = [0, D / L, -(e[1] - p[1]) / L], q = d.body.q, at = k => px(S, d, qv([-q[0], -q[1], -q[2], q[3]], up.map(v => v * k))), o = px(S, d, [0, 0, 0]); return {top: o[1] - at(1)[1], low: at(-1)[1] - o[1], r: r * V.f / D}; };
  const a = lean(); assert.ok(Math.abs(a.top / a.low - 1) < .01 && Math.abs(a.top / a.r - 1) < .01, JSON.stringify(a));
  d.throw([0, -1]); await until(S, d.land(7)); S.tick(16); assert.deepEqual([d.body.near, d.size], [0, 1]);
  const p = d.body.p, m = S.view.proj(...p), o = px(S, d, [0, 0, 0]); assert.ok(Math.hypot(m.x - o[0], m.y - o[1]) < .01); assert.deepEqual([...d.body.U.vp], [...S.view.matrix()]); S.free();
});
test('扔出去、弹回手里：屏上的大小和位置一帧一帧连着，影子一直贴着底', async () => {
  for (const v of [[0, 0], [.4, -1], [-1.5, -3], [2, -.5]]) {
    const S = scene({gl: true, W: 407, H: 888}), d = makeDie(S, {}); for (let i = 0; i < 90; i++) S.tick(16);
    let was = null, step = null; const look = () => {
      const y0 = d.body.p[1]; S.tick(16); const jump = Math.abs(d.body.p[1] - y0);   // 骰子自己这一帧上下走了多少：贴地的那一截在这段路上慢慢收掉，只许是它的一小份
       const V = S.view, c = cross(S, d), k = V.f / (-d.body.p[2] - V.dz), s = V.proj(...d.body.p), at = d.at(); assert.ok(Math.hypot(at.x - c[0][0], at.y - c[0][1]) < .01, '报的位置就是画的位置');
      /* 减掉滚和跳本身：只剩镜头和大小在换的那一份 */
      const now = [(c[1][0] - c[2][0]) / 2 / k / 2.05, (c[4][1] - c[3][1]) / 2 / k / 2.05, (c[0][1] - s.y) / k]; if (was) { const e = now.map((q, i) => q - was[i]); assert.ok(e.every((q, i) => Math.abs(q) < .035 + (i === 2 ? jump * .25 : 0)), '一帧换太多 ' + e); if (step) assert.ok(e.every((q, i) => Math.abs(q - step[i]) < (i === 2 ? .02 + jump * .25 : .02)), '忽快忽慢 ' + e + ' ← ' + step); step = e; } was = now;
      const floor = V.proj(d.body.p[0], d.body.p[1] - d.r, d.body.p[2]), foot = V.proj(...d.body.mid.map((q, i) => i === 1 ? q - d.r * d.size : q)); if (d.body.p[1] - d.r < .001) assert.ok(Math.abs(floor.y - foot.y) < .1);
    };
    look(); d.throw(v); for (let i = 0; i < 70; i++) look(); assert.equal(d.size, 1); const p = d.abort(); for (let i = 0; i < 60; i++) look(); await p; assert.ok(d.size < .8); S.free();
  }
});
test('画小了，滚法、停在哪、哪一面都不变', () => frozen(async () => {
  for (let k = 1; k <= 6; k++) {
    const run = async plain => { seed(k); const S = scene({W: 407, H: 888}), d = makeDie(S, {random: Math.random}); if (plain) d.body.small = () => 1; for (let i = 0; i < 40; i++) S.tick(16); d.throw([.3, -1.4]); const {r} = await until(S, d.land(k * 3)); const o = [r, d.body.p, d.body.q]; S.free(); return JSON.stringify(o); };
    assert.equal(await run(false), await run(true));
  }
}));
test('减弱动态不过渡：手里是小的，停下就是场景里的', async () => {
  const S = scene({reduced: true, W: 407, H: 888}), d = makeDie(S, {}); S.tick(16); assert.ok(d.size < .8); d.throw(); await d.land(4); S.tick(16); assert.equal(d.size, 1); S.free();
});
