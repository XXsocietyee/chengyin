'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { opening } = require('../../../pages/playrun/components/q-shell/entry');
const { colors } = require('../../../pages/playrun/components/q-kit/colors');
const { createOrder } = require('../../../pages/playrun/components/q-order/draw');
const { fakeClock } = require('../../../pages/playrun/core/clock');

function context(draw) {
  const pixels = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
  return new Proxy({
    measureText: s => ({ width: s.length * 16 }),
    createImageData: pixels, getImageData: (x, y, w, h) => pixels(w, h),
    createLinearGradient: () => ({ addColorStop() {} }),
    ...draw,
  }, { get: (obj, key) => key in obj ? obj[key] : () => {} });
}

test('星尘排序：原文不改，换位前收字，420ms 不带字，换位后向两侧退出', () => {
  const text = '1.2。\n34！';
  const from = [{ text, x: 28, y: 200, w: 334, lh: 32 }];
  const glyphs = [], bands = [];
  const ctx = context({
    clearRect() { glyphs.length = bands.length = 0; },
    fillText(ch) { glyphs.push(ch); },
    fillRect(x, y, w) { bands.push({ x, y, w }); },
  });
  const draw = opening({ kind: 'order', look: 'stardust', C: colors('stardust'), ctx, from, w: 390, h: 844, dpr: 2 });
  draw(0);
  assert.equal(glyphs.join(''), '1.234');
  const start = bands.map(b => b.y);
  for (const t of [0.2, 0.42, 0.7, 0.95]) {
    draw(t);
    assert.deepEqual(glyphs, []);
    assert.equal(bands.length, 2);
    assert.ok(bands.every(b => b.w > 0 && b.w < 354));
    if (t === 0.7) assert.deepEqual(bands.map(b => b.y), start.slice().reverse());
  }
  assert.ok(bands[0].x < 0 && bands[1].x > 18);
  assert.equal(draw(1.4), 2);
  assert.equal(bands.length, 0);
  assert.equal(from[0].text, text);
});

test('星尘排序：柔边只做在纸片上，亮纸上的深色把手保留三道圆头线', () => {
  const clock = fakeClock();
  const strokes = [], points = [], edges = [];
  const doc = { createElement() {
    const ctx = context({ fillRect() {
      if (this.globalCompositeOperation === 'destination-in') edges.push(this.fillStyle);
    } });
    return { getContext: () => ctx };
  } };
  const ctx = context({
    beginPath() { points.length = 0; },
    moveTo(x, y) { points.push([x, y]); },
    lineTo(x, y) { points.push([x, y]); },
    stroke() { strokes.push({ color: this.strokeStyle, alpha: this.globalAlpha, cap: this.lineCap, width: this.lineWidth, points: points.slice() }); },
  });
  const game = createOrder({
    canvas: { ownerDocument: doc, getContext: () => ctx }, clock, look: 'stardust', reduced: true,
    area: { w: 390, h: 844, top: 180, bottom: 734 },
    data: { modern: true, hasWord: false, items: [1, 2].map(i => ({ id: String(i), label: String(i) })) },
  });
  clock.adv(500);
  assert.equal(edges.length, 2);
  const { W, h, K } = game.layout;
  assert.ok(strokes.length >= 2);
  for (const s of strokes) {
    assert.equal(s.color, K.text);
    assert.ok(s.alpha >= 0.6 && s.alpha < 1);
    assert.equal(s.cap, 'round');
    assert.equal(s.width, 2);
    assert.deepEqual(s.points, [-6, 0, 6].flatMap(d => [[W - 32, h / 2 + d], [W - 16, h / 2 + d]]));
  }
  game.free();
});
