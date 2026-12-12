'use strict';
// WEATHER-LIVE 1211(业主 12-11「天气是死的」):活天气模型 pages/playkit/utils/weather-live.js。
// 钉住:五种天的参数与原型 weather.js 一致、闪电的节奏与频闪、粒子数按屏幕缩放、停 / 续、减弱动态 = 一帧不动、
// 页面这一头的回落(没载到 / 离屏画布不可用 / 圣诞 / 减弱动态都走原来的静帧 + wfx),以及不留任何定时器。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
global.wx = global.wx || {};
const WL = require('../../pages/playkit/utils/weather-live.js');
const protoWorld = require('../../pages/play/utils/proto-world.js');
const themeLook = require('../../pages/play/utils/theme-look.js');
const playLook = require('../../pages/play/utils/play-look.js');

const W = 390, H = 844, KINDS = ['clear', 'rain', 'storm', 'snow', 'fog'];
/** 可复现的随机数 */
function seq(seed) { let a = seed; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }
/** 记账的假画布上下文:只记调了什么,不真画 */
function fakeCtx() {
  const calls = [];
  const grad = () => ({ addColorStop() {} });
  const ctx = new Proxy({ calls }, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return (...a) => { calls.push([k, a]); return grad(); };
      return (...a) => { calls.push([k, a]); };
    },
    set(t, k, v) { t[k] = v; if (k === 'fillStyle' || k === 'strokeStyle' || k === 'globalAlpha') calls.push(['=' + k, [v]]); return true; },
  });
  return ctx;
}
const fakeOffscreen = () => (w, h) => ({ width: w, height: h, getContext: () => fakeCtx() });
/** 从 0 起每 33ms 走一帧,走 secs 秒 */
function run(m, secs, o) { for (let now = 1000, end = 1000 + secs * 1000; now <= end; now += 33) WL.step(m, now, o); return m; }

test('五种天的参数就是原型 weather.js 的,与 proto-world 静帧同一份;作者能选的每种天气都有', () => {
  assert.deepEqual(WL.WX, protoWorld.WX);
  assert.deepEqual(Object.keys(WL.WX).sort(), KINDS.slice().sort());
  for (const [v] of themeLook.WEATHERS) assert.ok(WL.WX[v.toLowerCase()], '每章 / 主题天气 ' + v);
  for (const pal of Object.keys(protoWorld.WEATHER_OF)) assert.ok(WL.WX[protoWorld.WEATHER_OF[pal]], '末世配色 ' + pal);
  assert.deepEqual(WL.VEIL.storm, [4, 6, 14, 0.22]);
  assert.match(read('pages/play/utils/proto-world.js'), /const VEIL = \{ clear: \[13, 31, 66, 0\.34\], snow: \[13, 23, 41, 0\.42\], storm: \[4, 6, 14, 0\.22\], rain: \[14, 26, 40, 0\.3\], fog: \[240, 242, 240, 0\.34\] \};/);
  for (const k of KINDS) assert.deepEqual(Object.keys(WL.VEIL).includes(k), true);
});

test('粒子数:390×844 上就是原型的数,按屏幕面积缩放,低端机六成', () => {
  assert.deepEqual(WL.counts('storm', W, H, false), { drops: 170, flakes: 0, motes: 0, leaves: 0, streams: 0, discs: 260, haze: 0, splashes: 16 });
  assert.equal(WL.counts('rain', W, H, false).drops, 54, '原型 round(170 × .32)');
  assert.equal(WL.counts('snow', W, H, false).flakes, 230);
  const clear = WL.counts('clear', W, H, false);
  assert.deepEqual([clear.motes, clear.leaves, clear.streams, clear.discs], [46, 7, 6, 0]);
  assert.equal(WL.counts('fog', W, H, false).haze, 90);
  // 小屏少、大屏多,但封在 0.6–1.5 倍
  assert.equal(WL.counts('storm', 320, 568, false).drops, Math.round(170 * 0.6));
  assert.equal(WL.counts('storm', 1024, 1366, false).drops, Math.round(170 * 1.5));
  assert.ok(WL.counts('snow', 360, 760, false).flakes < 230);
  // 低端机
  assert.equal(WL.counts('storm', W, H, true).drops, Math.round(170 * 0.6));
  assert.equal(WL.counts('snow', W, H, true).flakes, Math.round(230 * 0.6));
  assert.deepEqual([WL.counts('clear', W, H, true).leaves, WL.counts('clear', W, H, true).streams], [4, 6 - 2]);
  for (const k of KINDS) {
    const m = WL.create(k, W, H, {}), n = WL.counts(k, W, H, false);
    assert.deepEqual([m.drops.length, m.flakes.length, m.motes.length, m.leaves.length, m.streams.length], [n.drops, n.flakes, n.motes, n.leaves, n.streams], k);
  }
});

test('频闪:每一下 0.03s 全亮、0.2s 内落到 0;三连闪和两连闪的起点照原型', () => {
  assert.equal(WL.strobeK(-0.01, [0, 0.12]), 0);
  assert.equal(WL.strobeK(0, [0, 0.12]), 1);
  assert.equal(WL.strobeK(0.029, [0, 0.12]), 1);
  assert.ok(Math.abs(WL.strobeK(0.115, [0]) - 0.5) < 1e-9, '线性落');
  assert.equal(WL.strobeK(0.12, [0, 0.12]), 1, '第二下又全亮');
  assert.ok(WL.strobeK(0.31, [0, 0.12]) < 0.1);
  assert.equal(WL.strobeK(0.33, [0, 0.12]), 0, '闪完就暗回去');
  assert.equal(WL.strobeK(0.5, null), 0);
  assert.equal(WL.PULSE, 0.2);
});

test('雷暴:第一道闪在 4–8s,之后隔 14–26s(业主 12-11:不能一直打闪);闪电从天顶劈到 92% 屏高、带分叉;字被照亮(litAt)', () => {
  const m = WL.create('storm', W, H, { rnd: seq(7) });
  assert.ok(m.flashAt >= 4 && m.flashAt <= 8);
  const realNow = Date.now; let clock = 9000000; Date.now = () => (clock += 33);
  test.after(() => { Date.now = realNow; });
  const strikes = [];
  let lastT = -9, lit = 0, maxK = 0, glows = 0, lastGlow = -9;
  for (let now = 1000; now <= 121000; now += 33) {
    WL.step(m, now, {});
    if (m.flashT !== lastT) {
      lastT = m.flashT; strikes.push(m.flashT);
      assert.ok(m.litAt > 0 && m.litAt !== lit, '每道闪都换一个 litAt'); lit = m.litAt;
      assert.ok(m.strobe.length === 2 || m.strobe.length === 3);
      assert.equal(m.strobe[0], 0);
      if (m.strobe.length === 3) { assert.ok(m.strobe[1] >= 0.09 && m.strobe[1] <= 0.15); assert.ok(m.strobe[2] >= 0.26 && m.strobe[2] <= 0.36); } else assert.equal(m.strobe[1], 0.12);
      assert.deepEqual(m.bolt[0].slice(1), [0], '从天顶起');
      assert.ok(m.bolt[0][0] >= W * 0.2 && m.bolt[0][0] <= W * 0.85);
      assert.ok(m.bolt[m.bolt.length - 1][1] >= H * 0.92);
      for (const f of m.forks) assert.equal(f.length, 5, '分叉四节');
      assert.equal(m.k, 1, '打闪的那一帧全亮');
    }
    if (m.glowT !== lastGlow) { lastGlow = m.glowT; glows++; }
    maxK = Math.max(maxK, m.k);
    assert.ok(m.k >= 0 && m.k <= 1 && m.glow >= 0 && m.glow <= 0.16);
    if (m.t - m.flashT > 0.6) assert.equal(m.k, 0, '闪完是暗的');
  }
  assert.ok(strikes.length >= 4 && strikes.length <= 9, '两分钟 ' + strikes.length + ' 道');
  assert.ok(strikes[0] >= 4 && strikes[0] <= 8.1);
  for (let i = 1; i < strikes.length; i++) { const gap = strikes[i] - strikes[i - 1]; assert.ok(gap >= 14 && gap <= 26.1, 'gap ' + gap); }
  assert.ok(m.forks.length >= 0 && maxK === 1);
  assert.ok(glows >= 16 && glows <= 41, '远处的闪隔 3–7s:' + glows);
  // 别的天不打闪
  for (const k of ['clear', 'rain', 'snow', 'fog']) { const o = run(WL.create(k, W, H, { rnd: seq(3) }), 20, {}); assert.equal(o.litAt, 0, k); assert.equal(o.k, 0, k); }
  Date.now = realNow;
});

test('雨:往下落、跟风往左斜,近的比远的快;雷暴比小雨斜;阵性让疏密和斜度慢慢变;近处的落到屏底会溅', () => {
  const m = WL.create('storm', W, H, { rnd: seq(5) });
  const far = m.drops[0], near = m.drops[m.drops.length - 1];
  assert.ok(far.z < near.z, '按景深排好');
  const y0 = [far.y, near.y], x0 = near.x;
  WL.step(m, 1000, {}); WL.step(m, 1033, {});
  assert.ok(near.y - y0[1] > far.y - y0[0] && far.y > y0[0]);
  assert.ok(near.x < x0);
  const light = WL.create('rain', W, H, { rnd: seq(5) });
  const slants = [], shown = []; let splashed = 0;
  for (let now = 1000; now <= 41000; now += 33) { WL.step(m, now, {}); WL.step(light, now, {}); slants.push(m.slant); shown.push(m.shown); splashed = Math.max(splashed, m.splashes.length); assert.ok(m.slant > light.slant); }
  assert.ok(Math.min(...slants) >= 0.5 * 0.78 - 1e-9 && Math.max(...slants) <= 0.5 * 1.22 + 1e-9);
  assert.ok(Math.max(...slants) - Math.min(...slants) > 0.08, '斜度在变');
  assert.ok(Math.min(...shown) >= Math.round(170 * 0.76) && Math.max(...shown) === 170 && Math.min(...shown) < 170, '疏密在变,最密就是原型的密度');
  assert.ok(splashed > 0 && splashed <= m.N.splashes);
  for (const d of m.drops) assert.ok(d.y <= H + 40 + 110 && d.y >= -60);
});

test('雪左右摆着落、晴天的风线 / 光尘 / 叶子往右吹,滚字是一阵风', () => {
  const s = WL.create('snow', W, H, { rnd: seq(2) }), f = s.flakes[3], y0 = f.y;
  const xs = [];
  for (let now = 1000; now <= 9000; now += 33) { const before = f.y; WL.step(s, now, {}); if (f.y > before) xs.push(f.x); }
  assert.ok(f.y !== y0);
  assert.ok(xs.some((x, i) => i && x > xs[i - 1]) && xs.some((x, i) => i && x < xs[i - 1]), '左右摆');
  const c = WL.create('clear', W, H, { rnd: seq(2) }), leaf = c.leaves[0], lx = leaf.x, mote = c.motes[0], mx = mote.x;
  WL.step(c, 1000, {}); WL.step(c, 1033, {});
  assert.ok(leaf.x > lx && mote.x > mx);
  assert.equal(Math.round(c.wgust * 100), 100);
  for (let now = 1066; now < 2000; now += 33) WL.step(c, now, { v: 60 });
  assert.ok(c.wgust > 2.5 && c.wgust <= 4, '滚得快 = 风大(最多 4 倍)');
  for (let now = 2000; now < 5000; now += 33) WL.step(c, now, { v: 0 });
  assert.ok(c.wgust < 1.05, '停手后缓回去');
});

test('画:末世先铺满天色并盖阅读纱,别的风格只画会动的;云带两层速度不同且首尾相接', () => {
  const sky = WL.create('storm', W, H, { sky: true, rnd: seq(1), offscreen: fakeOffscreen() });
  const over = WL.create('storm', W, H, { sky: false, rnd: seq(1), offscreen: fakeOffscreen() });
  assert.ok(sky.far && sky.near && over.far, '云带烘在离屏画布上');
  assert.equal(sky.far.width, W * 2);
  assert.equal(sky.far.height, Math.round(H * 0.44 + 120) + 6);
  assert.equal(sky.near.height, Math.round(H * 0.44 * 0.8 + 120) + 6 + 14, '近层低 14px,错在离屏里');
  const tiles = (m, secs) => { run(m, secs, {}); const c = fakeCtx(); WL.draw(m, c); return c.calls; };
  const a = tiles(sky, 0.1), full = (calls) => calls.filter((x) => x[0] === 'fillRect' && x[1][0] === 0 && x[1][1] === 0 && x[1][2] === W && x[1][3] === H).length;
  assert.equal(a.find((x) => x[0] === 'fillRect')[1].join(), [0, 0, W, H].join(), '末世第一笔是整屏天色');
  assert.ok(full(a) >= 2, '天色 + 阅读纱');
  const b = tiles(over, 0.1);
  assert.equal(full(b), 0, '别的风格不铺底、不盖纱');
  const imgs = (calls) => calls.filter((x) => x[0] === 'drawImage');
  assert.equal(imgs(a).length, 4, '远、近两层云各贴两张');
  const [f0, f1, n0, n1] = imgs(a).map((x) => x[1][1]);
  assert.equal(f1 - f0, W * 2); assert.equal(n1 - n0, W * 2);
  assert.ok(f0 <= 0 && f1 > 0 && f1 <= W * 2, '两张接起来盖住整屏');
  const later = imgs(tiles(sky, 30)).map((x) => x[1][1]);
  assert.ok(later[0] < f0 && later[2] < n0, '云在漂');
  assert.ok(Math.abs((n0 - later[2]) / (f0 - later[0]) - 9 / 4) < 0.01, '近层 9px/s、远层 4px/s');
  // 漂过一整条云带(2W)回到原位:接缝不跳
  const m2 = WL.create('snow', W, H, { sky: true, rnd: seq(1), offscreen: fakeOffscreen() });
  m2.t = (W * 2) / 4 - 0.001; const c1 = fakeCtx(); WL.draw(m2, c1);
  m2.t = (W * 2) / 4 + 0.001; const c2 = fakeCtx(); WL.draw(m2, c2);
  const x1 = imgs(c1.calls)[1][1][1], x2 = imgs(c2.calls)[0][1][1];
  assert.ok(Math.abs(x1 - x2) < 0.02, '第二张接替第一张的位置:' + x1 + ' / ' + x2);
  // 每种天都画得出来(晴 / 雾没有云带)
  for (const k of KINDS) for (const s of [true, false]) {
    const m = run(WL.create(k, W, H, { sky: s, rnd: seq(4), offscreen: fakeOffscreen() }), 3, {}), c = fakeCtx();
    assert.doesNotThrow(() => WL.draw(m, c), k);
    assert.ok(c.calls.length > 4, k);
    assert.equal(c.calls.filter((x) => x[0] === 'save').length, c.calls.filter((x) => x[0] === 'restore').length, k + ' save / restore 成对');
  }
  assert.ok(WL.create('clear', W, H, { sky: true, offscreen: fakeOffscreen() }).sun && !WL.create('clear', W, H, { sky: false, offscreen: fakeOffscreen() }).sun);
  assert.ok(WL.create('fog', W, H, { sky: true, offscreen: fakeOffscreen() }).hz);
});

test('打闪时才整屏提亮(最多 .18,只一层薄光)并画闪电;低端机不用 shadowBlur', () => {
  for (const lite of [false, true]) {
    const m = WL.create('storm', W, H, { sky: false, lite, rnd: seq(9) });
    while (m.flashT < 0) WL.step(m, (m.last || 1000) + 33, {});
    const c = fakeCtx(); WL.draw(m, c);
    assert.ok(c.calls.some((x) => x[0] === '=fillStyle' && x[1][0] === 'rgba(205,214,255,0.180)'), '整屏 .18');
    assert.ok(c.calls.filter((x) => x[0] === 'stroke').length >= 2 + 5, '闪电 + 五档雨');
    assert.equal('shadowBlur' in c, !lite);
    run(m, 0.7, {});
    if (m.k === 0) { const d = fakeCtx(); WL.draw(m, d); assert.ok(!d.calls.some((x) => x[0] === '=fillStyle' && /^rgba\(205,214,255/.test(x[1][0])), '闪完不提亮'); }
  }
});

test('停 / 续:停着一帧不动;续上不补那段时间;帧间隔再长也只算 0.1s', () => {
  const m = WL.create('storm', W, H, { rnd: seq(11) });
  run(m, 1, {});
  const snap = () => JSON.stringify([m.t, m.drops, m.flashAt, m.flashT, m.k]);
  WL.pause(m);
  const before = snap();
  for (let now = 3000; now < 60000; now += 500) WL.step(m, now, {});
  assert.equal(snap(), before, '停着:时钟、雨、闪电都不动');
  WL.resume(m);
  const t0 = m.t;
  WL.step(m, 600000, {});
  assert.ok(Math.abs(m.t - t0 - 0.016) < 1e-9, '续上的第一帧只走 16ms');
  WL.step(m, 600033, {});
  assert.ok(Math.abs(m.t - t0 - 0.049) < 1e-9);
  WL.step(m, 700000, {});
  assert.ok(Math.abs(m.t - t0 - 0.149) < 1e-9, '中间断了 100 秒也只算 0.1s,不会一下打一串闪');
});

test('减弱动态 = 一帧不动:不走时钟、不打闪,画出来每次都一样', () => {
  for (const k of KINDS) {
    const m = WL.create(k, W, H, { sky: true, rnd: seq(6), offscreen: fakeOffscreen() });
    const c0 = fakeCtx(); WL.step(m, 1000, { reduced: true }); WL.draw(m, c0);
    for (let now = 1033; now < 31000; now += 33) WL.step(m, now, { reduced: true, v: 40 });
    const c1 = fakeCtx(); WL.draw(m, c1);
    assert.equal(m.t, 0, k); assert.equal(m.litAt, 0, k); assert.equal(m.k, 0, k);
    assert.equal(JSON.stringify(c1.calls), JSON.stringify(c0.calls), k + ' 静帧');
    assert.ok(c0.calls.length > 4, k);
  }
});

/** 页面桩:只有活天气那一头用到的东西 */
function fakePage(o) {
  const page = Object.assign({ data: Object.assign({ reducedMotion: false, wfxKind: '', wfxOff: false, chapter: { atmosphereClass: '' } }, o.data), lit: [], sets: [] }, playLook.methods());
  page._look = themeLook.normalizeLook(o.look || { style: 'SURVIVAL' });
  page._lookKey = JSON.stringify(page._look);
  page.setData = function (p) { this.sets.push(p); Object.assign(this.data, p); };
  page._lookLightUp = function (at) { this.lit.push(at); };
  return page;
}

test('页面这一头:画得了就画并让 CSS 雨雪让位;减弱动态 / 圣诞 / 老主题 / 没设天气 / 离屏画布不可用都回落', () => {
  const prev = global.wx;
  global.wx = { createOffscreenCanvas: (o) => ({ width: o.width, height: o.height, getContext: () => fakeCtx() }), getDeviceInfo: () => ({ benchmarkLevel: 30 }) };
  try {
    // 末世:整张天
    const p = fakePage({ data: { wfxKind: 'pour' } }), L = {}, c = fakeCtx();
    assert.equal(WL.frame(p, L, c, W, H, 'storm'), true);
    assert.ok(L.on && L.at > 0 && L.w.sky && !L.w.lite);
    assert.equal(p.data.wfxOff, true);
    assert.equal(c.calls.find((x) => x[0] === 'fillRect')[1].join(), [0, 0, W, H].join());
    const model = L.w;
    WL.frame(p, L, fakeCtx(), W, H, 'storm');
    assert.equal(L.w, model, '同一场天气不重烘');
    assert.equal(p.sets.length, 1, 'wfxOff 只写一次');
    WL.frame(p, L, fakeCtx(), W, H, 'snow');
    assert.notEqual(L.w, model, '本章换了天气就换一场');
    // 打闪照亮字
    L.w = null; WL.frame(p, L, fakeCtx(), W, H, 'storm'); L.w.flashAt = 0; L.w.t = 1; L.w.last -= 33; WL.frame(p, L, fakeCtx(), W, H, 'storm');
    assert.equal(p.lit.length >= 1 && p.lit[p.lit.length - 1], L.w.litAt);
    // 减弱动态:不画,wfx 回来(它自己在减弱动态下是静的)
    p.data.reducedMotion = true;
    assert.equal(WL.frame(p, L, fakeCtx(), W, H, 'storm'), false);
    assert.equal(L.on, false); assert.equal(p.data.wfxOff, false);
    // 别的风格:读本章天气;浅底用深色雨雪;不铺底
    const paper = fakePage({ look: { style: 'PAPER', palette: 'WHITE' }, data: { wfxKind: 'rain', chapter: { atmosphereClass: 'atmosphere--default look-wx--rain' } } }), L2 = {}, c2 = fakeCtx();
    assert.equal(WL.frame(paper, L2, c2, W, H), true);
    assert.ok(!L2.w.sky && L2.w.light && L2.w.wx === 'rain');
    assert.ok(c2.calls.some((x) => x[0] === '=strokeStyle' && /^rgba\(60,70,84,/.test(x[1][0])));
    // 末世实际走 over:借天气种类(storm),不铺整张不透明的天,天色仍是静帧
    const sv = fakePage({ data: { wfxKind: 'pour' } }), Lo = {}, co = fakeCtx();
    assert.equal(WL.frame(sv, Lo, co, W, H, 'storm', true), true);
    assert.ok(!Lo.w.sky && Lo.w.wx === 'storm' && !Lo.w.sun);
    assert.ok(!co.calls.some((x) => x[0] === 'fillRect' && x[1].join() === [0, 0, W, H].join()), '不铺满屏底');
    const city = fakePage({ look: { style: 'CYBER' }, data: { chapter: { atmosphereClass: 'look-wx--snow' } } }), L3 = {};
    assert.equal(WL.frame(city, L3, fakeCtx(), W, H), true);
    assert.ok(!L3.w.light && L3.w.flakes.length === 230);
    // 没设天气 / 圣诞 / 老主题
    assert.equal(WL.frame(fakePage({ look: { style: 'CYBER' } }), {}, fakeCtx(), W, H), false);
    assert.equal(WL.frame(fakePage({ look: { style: 'STARDUST', palette: 'XMAS' }, data: { wfxKind: 'xmas', chapter: { atmosphereClass: 'look-wx--rain' } } }), {}, fakeCtx(), W, H), false);
    const legacy = fakePage({ data: { chapter: { atmosphereClass: 'look-wx--rain' } } }); legacy._look.legacy = true;
    assert.equal(WL.frame(legacy, {}, fakeCtx(), W, H), false);
    // 低端机
    global.wx.getDeviceInfo = () => ({ benchmarkLevel: 12 });
    const L4 = {}; WL.frame(fakePage({}), L4, fakeCtx(), W, H, 'storm');
    assert.ok(L4.w.lite && L4.w.drops.length === 102);
    // 离屏画布不可用 / 烘的时候出错:记下、回落、不再试
    global.wx = {};
    const L5 = {}, p5 = fakePage({ data: { wfxKind: 'pour', wfxOff: true } });
    assert.equal(WL.frame(p5, L5, fakeCtx(), W, H, 'storm'), false);
    assert.ok(L5.dead && !L5.on); assert.equal(p5.data.wfxOff, false, 'CSS 雨丝回来');
    let made = 0; const warn = console.warn, warned = [];
    global.wx = { createOffscreenCanvas: () => { made++; throw new Error('no 2d'); } };
    console.warn = (...a) => warned.push(a);
    try {
      const L6 = {};
      assert.equal(WL.frame(fakePage({}), L6, fakeCtx(), W, H, 'storm'), false);
      assert.equal(WL.frame(fakePage({}), L6, fakeCtx(), W, H, 'storm'), false);
      assert.equal(made, 1, '只试一次'); assert.equal(warned.length, 1, '出错有记录,不是悄悄吞掉');
    } finally { console.warn = warn; }
  } finally { global.wx = prev; }
});

test('被盖住 / 进后台回来(隔了很久才有下一帧):从停下的那一帧接着走', () => {
  const prev = global.wx, now = Date.now;
  global.wx = { createOffscreenCanvas: (o) => ({ width: o.width, height: o.height, getContext: () => fakeCtx() }) };
  let clock = 5000000; Date.now = () => clock;
  try {
    const p = fakePage({}), L = {};
    for (let i = 0; i < 30; i++) { WL.frame(p, L, fakeCtx(), W, H, 'storm'); clock += 33; }
    const t0 = L.w.t; clock += 5 * 60 * 1000;
    WL.frame(p, L, fakeCtx(), W, H, 'storm');
    assert.ok(Math.abs(L.w.t - t0 - 0.016) < 1e-9, '五分钟后回来只走一帧');
  } finally { global.wx = prev; Date.now = now; }
});

test('接线:画布在字下面、封顶 30 帧 / 像素比 2、按需异步载入、不留定时器', () => {
  const src = read('pages/playkit/utils/weather-live.js'), js = read('pages/play/index.js'), look = read('pages/play/utils/play-look.js'), wxml = read('pages/play/index.wxml'), wxss = read('pages/play/index.wxss');
  // 模型自己不起定时器、不要帧:帧由粒子循环给,它在 _stopStoryDust / 页面卸载时已经收干净
  assert.doesNotMatch(src.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, ''), /setTimeout|setInterval|requestAnimationFrame|\bPage\(|\bComponent\(/);
  assert.doesNotMatch(look.split('_wxLive(ctx, W, H, sky, over) {')[1].split('_applyLook(raw)')[0], /setTimeout|setInterval|requestAnimationFrame/);
  // 活天气画在远景画布 #stBack 上:z-index 0,在正文 .chfull__stage(z 1)下面
  assert.match(wxss, /^\.fx-story__dust\{ position:absolute; left:0; right:0; top:0; bottom:0; width:100%; height:100%; z-index:0; \}/m);
  assert.match(wxss, /^\.chfull__stage\{position:absolute;inset:0;z-index:1;\}/m);
  assert.ok(wxml.indexOf('id="stBack" class="fx-story__dust"') < wxml.indexOf('class="chfull__stage"'));
  assert.match(wxss, /^\.pw-glass \{[^}]*z-index: 1;/m, '末世那层玻璃纹压在整张天上面');
  // 画布接手后,字下的 CSS 雨雪撤掉(星点不撤);接不了(wfxOff 假)照旧
  assert.match(wxml, /<view class="wfx wfx--\{\{wfxKind\}\}" wx:if="\{\{wfxKind && !\(wfxOff && wfxKind !== 'star'\)\}\}"/);
  // 30 帧:距上一帧不到 FRAME_MS 就不清、不画
  assert.equal(WL.FRAME_MS, 30); assert.equal(WL.MAX_DPR, 2);
  assert.match(js, /const wl = !near && that\._wxl; if \(wl && wl\.on && Date\.now\(\) - wl\.at < 30\) \{ that\['_raf' \+ id\] = cv\.requestAnimationFrame\(loop\); return; \}/);
  assert.ok(js.indexOf('const wl = !near && that._wxl;') < js.indexOf('ctx.clearRect(0, 0, W, H); if (protoWorld.handles(that._look))'));
  assert.ok(js.indexOf('if (that._chfullCovered() || that._themeHidden) { that[\'_dustWait\' + id] = setTimeout(loop, 400); return; }') < js.indexOf('const wl = !near && that._wxl;'), '被盖住 / 进后台先停');
  assert.match(js, /const dpr = Math\.min\(near \? 3 : 2, \(wx\.getWindowInfo && wx\.getWindowInfo\(\)\.pixelRatio\) \|\| 2\);/);
  // 分包:模型在 playkit,pages/play 只按需异步载入
  assert.match(look, /require\.async\('\.\.\/\.\.\/playkit\/utils\/weather-live\.js'\)/);
  assert.ok(!fs.existsSync(path.join(ROOT, 'pages/play/utils/weather-live.js')));
  for (const m of src.matchAll(/require\(['"]([^'"]+)['"]\)/g)) assert.ok(fs.existsSync(path.join(ROOT, 'pages/playkit/utils', m[1])), m[1] + ' 在 playkit 内');
  assert.ok(JSON.parse(read('app.json')).preloadRule['pages/play/index'].packages.includes('subpackagePlaykit'));
});

test('play-look:没载到模型就回落到原来的静帧闪电;载到了末世走活天气,城市等也有 _fallWx', () => {
  const calls = [];
  const page = fakePage({});
  assert.equal(typeof page._fallWx, 'function', '城市等不走原型 World 的风格:粒子循环里调的 _fallWx 存在');
  assert.equal(page._wxLive(fakeCtx(), W, H, 'storm'), false, '没载到');
  page._wxl = { p: 1, m: { frame: (pg, L, ctx, w, h, sky) => { calls.push(sky); return true; } } };
  assert.equal(page._wxLive(fakeCtx(), W, H, 'storm'), true);
  page._syncChapterWx = () => {};
  page._fallWx(fakeCtx(), W, H);
  assert.deepEqual(calls, ['storm', undefined]);
  const src = read('pages/play/utils/play-look.js');
  assert.match(src, /live = !!sky && this\._wxLive\(ctx, W, H, sky, true\);/, '末世只借天气种类,不铺整张不透明的天(开发者工具里画布压在正文之上)');
  assert.match(src, /protoWorld\.draw\(pw, ctx, Date\.now\(\), !!this\.data\.reducedMotion \|\| live\);/, '活天气在画时原来那道闪电不走');
  assert.match(src, /if \(!live && pw\.litAt\) this\._lookLightUp\(pw\.litAt\);/, '两处 litAt 不轮流照字');
  // 原来的闪电在 dt = 0 时什么都不画、不排下一道
  const pw = protoWorld.create(themeLook.normalizeLook({ style: 'SURVIVAL' }), W, H, {}), c = fakeCtx();
  for (let now = 1000; now < 30000; now += 33) protoWorld.draw(pw, c, now, true);
  assert.ok(!pw.litAt && !c.calls.some((x) => x[0] === 'fillRect' || x[0] === 'stroke'));
});
