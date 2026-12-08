'use strict';
/* proto/kitsA-1208 —— 判对 / 判错那一下照原型 web/src/world/dither.js ditherWave 逐值移植(play-stage)。
 * 钉住的是原型的数:5px 网格、4×4 Bayer、对 1050ms 彩色 / 错 520ms 全红、波前白边、整块软晃的两组弹簧;以及「不加 @keyframes、减弱动态不画」。 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function loadStage() {
  const file = path.join(ROOT, 'pages/playkit/components/play-stage/index.js');
  delete require.cache[require.resolve(file)];
  let def = null; const prev = global.Component; const prevWx = global.wx;
  global.Component = (d) => { def = d; };
  global.wx = global.wx || { getSystemInfoSync: () => ({}), vibrateShort() {} };
  try { require(file); } finally { global.Component = prev; global.wx = prevWx; }
  return def;
}
function instance(def, data) {
  const inst = { data: Object.assign({}, def.data, data), sets: [], animated: [], setData(p, cb) { Object.assign(this.data, p); this.sets.push(p); if (cb) cb(); }, triggerEvent() {}, animate(sel, frames, ms) { this.animated.push({ sel, frames, ms }); } };
  Object.keys(def.methods).forEach((k) => { inst[k] = def.methods[k]; });
  return inst;
}

/* 原型 dither.js 的那一帧,原样抄在这儿做对照(只留算格子的部分) */
function protoCells(W, H, ox, oy, t, bad) {
  const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + .5) / 16), cell = 5;
  const maxR = Math.max(Math.hypot(ox, oy), Math.hypot(W - ox, oy), Math.hypot(ox, H - oy), Math.hypot(W - ox, H - oy)), bw = bad ? Math.max(160, maxR * .95) : Math.max(90, maxR * .5);
  const cols = Math.ceil(W / cell), rows = Math.ceil(H / cell), e = 1 - Math.pow(1 - t, 2.2), R = e * (maxR + bw), out = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const cx = i * cell + cell / 2, cy = j * cell + cell / 2, d = Math.hypot(cx - ox, cy - oy), u = (R - d) / bw; if (u <= 0 || u >= 1) continue;
    const k = Math.pow(Math.sin(u * Math.PI), .7) * (1 - t * .35); if (k <= BAYER4[(i & 3) + (j & 3) * 4]) continue;
    const hue = bad ? ((356 + u * 16 + Math.sin(cy * .03) * 5) % 360) : ((38 - u * 190 + Math.sin(cx * .01 + t * 3) * 14) % 360 + 360) % 360;
    out.push([i * cell, j * cell, u < .06 ? (bad ? '#ffd9d6' : '#fff') : bad ? `hsl(${hue.toFixed(0)},92%,${(36 + (1 - u) * 26).toFixed(0)}%)` : `hsl(${hue.toFixed(0)},96%,${(58 + (1 - u) * 10).toFixed(0)}%)`]); }
  return out;
}

test('抖点波:每一帧的格子与原型 ditherWave 完全一致(对 / 错,几个时刻)', () => {
  const m = loadStage().methods;
  for (const bad of [false, true]) for (const t of [0.05, 0.3, 0.6, 0.95]) {
    assert.deepEqual(m._waveCells(358, 423, 180, 390, t, bad), protoCells(358, 423, 180, 390, t, bad), `bad=${bad} t=${t}`);
  }
  assert.equal(m._waveCells(358, 423, 180, 390, 1, false).length, 0, '最后一帧波已整个扫出卡外(原型 R 到 maxR + bw)');
  assert.ok(m._waveCells(358, 423, 180, 390, 0.3, true).every((c) => c[2] === '#ffd9d6' || /^hsl\((3[3-6]\d|\d|1\d),92%/.test(c[2])), '错:全红(色相 356–372 折回)');
});

test('整块软晃:原型 SPR.set + springTo 的两组数(对 .985/1.02 k200 c9;错 1.03/.985 vx-3 k420 c13)', () => {
  const m = loadStage().methods;
  const ok = m._wobbleFrames(false), bad = m._wobbleFrames(true);
  assert.deepEqual(ok.frames[0].scale, [.985, 1.02]);
  assert.deepEqual(bad.frames[0].scale, [1.03, .985]);
  assert.deepEqual(ok.frames[ok.frames.length - 1].scale, [1, 1]);
  assert.ok(bad.frames.some((f) => f.scale[0] < .93), '错:横向顶一下(vx -3)');
  assert.ok(ok.frames.some((f) => f.scale[1] < 1) && ok.frames.some((f) => f.scale[0] > 1), '对:过头再回来');
  assert.ok(ok.ms > 400 && ok.ms < 2500 && bad.ms > 300 && bad.ms < 2500);
  assert.equal(ok.frames[0].offset, 0); assert.equal(ok.frames[ok.frames.length - 1].offset, 1);
});

test('ring / nudge / win / fail 都带这一下;400ms 内同向只画一次;减弱动态不画', () => {
  const def = loadStage();
  const a = instance(def, { show: true, card: true, reducedMotion: false });
  a.createSelectorQuery = undefined;
  a.ring(false);
  assert.equal(a.data.ringOn, true); assert.equal(a.data.ringBad, false); assert.equal(a.data.chroma, 'ok');
  assert.equal(a.animated.length, 1); assert.equal(a.animated[0].sel, '.st', '卡框里晃的是卡');
  a.ring(false);
  assert.equal(a.animated.length, 1, '400ms 内同向不重画');
  a.nudge();
  assert.equal(a.data.ringBad, true); assert.equal(a.data.chroma, 'bad'); assert.equal(a.animated.length, 2);
  a._stopWave(); clearTimeout(a._ringT);
  const full = instance(def, { show: true, card: false, reducedMotion: false });
  full.createSelectorQuery = undefined;
  full.nudge();
  assert.equal(full.data.ringOn, false, '整屏不画外圈(原型 .gk--full>.dring{display:none})');
  assert.equal(full.animated[0].sel, '.st__body');
  full._stopWave();
  const rm = instance(def, { show: true, card: true, reducedMotion: true });
  rm.nudge(); rm.ring(false);
  assert.equal(rm.sets.length, 0); assert.equal(rm.animated.length, 0);
  const src = read('pages/playkit/components/play-stage/index.js');
  assert.match(src, /if \(!\(opts && opts\.neutral\)\) this\.ring\(false\);/);
  assert.match(src, /this\.ring\(true\);\s*this\.setData\(\{ verdict: 'fail'/);
});

test('样式:canvas 铺满整块、外圈 / 绿边 / 色散只走 opacity / text-shadow 过渡;按压两段曲线挂在台面;没有新 @keyframes', () => {
  const frame = read('pages/playkit/style/gk-frame.wxss');
  assert.match(frame, /\.gk-wave \{ position: absolute; left: 0; top: 0; width: 100%; height: 100%; pointer-events: none; z-index: 6; border-radius: inherit; \}/);
  assert.match(frame, /\.gk-ring--on \{ opacity: \.95; transition-duration: \.57s; \}/);
  assert.match(frame, /\.gk-ring--bad \{ background: #FF3B30; transition-duration: \.49s; \}/);
  assert.match(frame, /\.gk-wonflash \{[^}]*box-shadow: 0 0 0 6rpx rgba\(52, 199, 89, \.9\), 0 0 77rpx rgba\(52, 199, 89, \.55\);/);
  assert.match(frame, /\.pk--reduced \.gk-ring, \.pk--reduced \.gk-wonflash, \.pk--reduced \.gk-wave \{ display: none; \}/);
  assert.ok(!/@keyframes/.test(frame.replace(/\/\*[\s\S]*?\*\//g, '')));
  const wxml = read('pages/playkit/components/play-stage/index.wxml');
  assert.match(wxml, /<canvas wx:if="\{\{waveOn\}\}" type="2d" class="gk-wave" aria-hidden="true"><\/canvas>/);
  assert.match(wxml, /bindtouchstart="onPressAt"/);
  assert.ok(!/st__flash/.test(wxml), '原型没有的淡红闪已撤');
  const skin = read('pages/playkit/style/gameskin.wxss');
  assert.match(skin, /--liq-in: \.14s cubic-bezier\(\.25, \.7, \.35, 1\);/);
  assert.match(skin, /--liq-out: \.52s cubic-bezier\(\.3, 2\.1, \.45, 1\);/);
  assert.match(skin, /\.gk-skin\.pk--reduced \{ --liq-in: 0s linear; --liq-out: 0s linear; \}/);
});

test('卡面:末世 = 磨砂玻璃 + 左上切角;互动组内嵌卡按外观取卡面(.gk-inl)', () => {
  const looks = read('pages/playkit/style/gk-looks.wxss');
  for (const pal of ['blue', 'red', 'yellow']) assert.match(looks, new RegExp('\\.gk-look--survival\\.gk-pal--' + pal + ' \\{ --gk-card: rgba\\(18,26,36,\\.5\\); --gk-tile: rgba\\(255,255,255,\\.12\\);'));
  assert.match(looks, /\.gk-look--survival\.gk-pal--white \{ --gk-card: rgba\(255,255,255,\.55\); --gk-tile: rgba\(255,255,255,\.6\);/);
  assert.match(looks, /--gk-bd: blur\(35rpx\) saturate\(1\.3\); --gk-clip: polygon\(19rpx 0, 100% 0, 100% 100%, 0 100%, 0 19rpx\);/);
  assert.match(looks, /\.gk-inl\.gk-look--stardust \{ --gkb-sh: none;[^}]*--gkb-edge: "";/);
  assert.match(looks, /\.gk-inl\.gk-look--cyber \{ --gkb-bgi: linear-gradient\(var\(--gk-hi\), var\(--gk-hi\)\); --gkb-bgs: 100% 8rpx; \}/);
  const kit = read('pages/playkit/style/gk-kit.wxss');
  assert.match(kit, /\.gk::after \{\s*content: var\(--gkb-edge, none\);/);
  assert.match(kit, /clip-path: var\(--gk-clip, none\);/);
  assert.match(read('pages/playkit/components/play-stage/index.wxml'), /\{\{gkInl \? 'gk-inl' : ''\}\}/);
});
