// 判定点阵波(2026-12-08 kitsB):原型 web/src/world/dither.js ditherWave 的几何 / 颜色 / 弹簧逐值对得上。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const dw = require('../../pages/playkit/utils/dither-wave.js');

const stage = (f) => fs.readFileSync(path.join(__dirname, '../../pages/playkit/components/play-stage', f), 'utf8');

test('点阵波:起点 = 刚按下的点(夹在卡内),没有就是底边往上 24px 正中', () => {
  assert.deepStrictEqual(dw.origin({ width: 358, height: 440, left: 16, top: 220 }, { x: 195, y: 600 }), { x: 179, y: 380 });
  assert.deepStrictEqual(dw.origin({ width: 358, height: 440, left: 16, top: 220 }, { x: 5, y: 2000 }), { x: 0, y: 440 });
  assert.deepStrictEqual(dw.origin({ width: 358, height: 440, left: 16, top: 220 }, null), { x: 179, y: 416 });
});

test('点阵波:对 = 半径一半宽的带(≥90),错 = 一带铺满(≥160);时长 1050 / 520', () => {
  const o = { x: 179, y: 416 };
  const ok = dw.band(358, 440, o, false), bad = dw.band(358, 440, o, true);
  assert.ok(Math.abs(ok.maxR - Math.hypot(179, 416)) < 1e-9);
  assert.strictEqual(ok.bw, Math.max(90, ok.maxR * 0.5));
  assert.strictEqual(bad.bw, Math.max(160, bad.maxR * 0.95));
  assert.strictEqual(dw.DUR_OK, 1050);
  assert.strictEqual(dw.DUR_BAD, 520);
  assert.strictEqual(dw.CELL, 5);
});

test('点阵波:开头和结尾都不画;中途对是彩色、错是红;波前沿是白', () => {
  const o = { x: 179, y: 416 }, g = dw.band(358, 440, o, false), gb = dw.band(358, 440, o, true);
  let any0 = 0, any1 = 0, mid = 0, hues = new Set(), white = 0, red = 0;
  for (let j = 0; j < 88; j++) for (let i = 0; i < 72; i++) {
    if (dw.cellColor(i, j, 0, o, g, false)) any0++;
    if (dw.cellColor(i, j, 1, o, g, false)) any1++;
    const c = dw.cellColor(i, j, 0.4, o, g, false);
    if (c) { mid++; if (c === '#fff') white++; else hues.add(Math.round(parseInt(/hsl\((\d+)/.exec(c)[1], 10) / 30)); }
    const b = dw.cellColor(i, j, 0.4, o, gb, true);
    if (b && b !== '#ffd9d6') { const h = parseInt(/hsl\((\d+)/.exec(b)[1], 10); assert.ok(h >= 345 || h <= 20, '错的波只有红:' + b); red++; }
  }
  assert.strictEqual(any0, 0);
  assert.strictEqual(any1, 0);
  assert.ok(mid > 200 && white > 0 && red > 200);
  assert.ok(hues.size >= 4, '对的波跨多个色相');
});

test('内容弹一下:弹簧采样成 scale 关键帧,起点 / 终点与原型同', () => {
  const ok = dw.wobble(false), bad = dw.wobble(true);
  assert.deepStrictEqual(ok.frames[0].scale, [0.985, 1.02]);
  assert.deepStrictEqual(bad.frames[0].scale, [1.03, 0.985]);
  for (const w of [ok, bad]) {
    assert.deepStrictEqual(w.frames[w.frames.length - 1], { offset: 1, scale: [1, 1] });
    assert.strictEqual(w.frames[0].offset, 0);
    assert.ok(w.duration > 200 && w.duration <= 1500);
    assert.ok(w.frames.length >= 6 && w.frames.length <= 50);
  }
  assert.ok(bad.frames.some((f) => f.scale[0] < 1), '错:横着顶过去再回来');
});

test('台面:波画在只在那一下存在的 2D 画布上,经 ring() 触发;减弱动态不画;不加关键帧', () => {
  const js = stage('index.js'), wxml = stage('index.wxml'), wxss = stage('index.wxss');
  assert.match(wxml, /<canvas wx:if="\{\{waveOn\}\}" type="2d" id="st-wave" class="st__wave" aria-hidden="true">/);
  assert.match(wxml, /bindtouchstart="onPress"/);
  assert.match(js, /ring\(bad\) \{[\s\S]{0,400}?this\.wave\(bad\);/);   // VERDICT 1210-7:前面多了一段同一下去重
  assert.match(js, /wave\(bad\) \{\s*if \(this\.data\.reducedMotion \|\| !this\.data\.show\) return;/);
  assert.match(wxss, /\.st__wave \{[^}]*pointer-events: none/);
  assert.ok(!/@keyframes/.test(wxss));
});
