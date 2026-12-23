'use strict';
// 排序带图：node tests/playrun/v-3/pics.test.js
const test = require('node:test'), assert = require('node:assert/strict');
const { fakeCanvas } = require('../m5-1/fake-canvas.js');
const DIR = '../../../pages/playrun/components/q-order/';
const { layout } = require(DIR + 'layout.js'), { createPics } = require(DIR + 'pic.js'), { palette } = require(DIR + 'strips.js');
const { colors } = require('../../../pages/playrun/components/q-kit/colors.js');
const C = require('../../../pages/playrun/components/q-shell/contract.js');
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'], px = (font, s) => Array.from(s).length * parseFloat(font.split(' ')[1]);
const tick = () => new Promise((r) => setTimeout(r, 5));

test('有图的才带 img，交的字段不变', () => {
  const kit = { type: 'sort', prompt: 'p', items: [{ id: 1, label: '甲', img: 'https://x/a.jpg' }, { id: 2, label: '乙', img: '' }] }, d = C.question(kit, 'paper');
  assert.equal(d.kind, 'order');
  assert.deepEqual(d.items, [{ id: '1', label: '甲', img: 'https://x/a.jpg' }, { id: '2', label: '乙' }]);
  assert.deepEqual(C.submit(d, { order: ['2', '1'] }), { via: 'kit', action: 'submit', detail: { order: ['2', '1'] } });
});
test('8 条、每条 40 字、条条有图，320 / 390 / 430 都放得下；没图的排法和原来一样', () => {
  const long = '她把录音机抱到窗台上，喇叭朝着河，等对岸的灯灭了又亮，才按下去，一直听到天快亮为止'.slice(0, 40);
  [[320, 528, 170], [390, 804, 179], [430, 892, 190]].forEach(([w, bottom, top]) => LOOKS.forEach((look) => {
    for (let n = 2; n <= 8; n += 1) {
      const a = { w, h: bottom + 40, top, bottom, dpr: 2 }, T = Array(n).fill(long), L = layout(T, a, look, 'x', px, T.map(() => true));
      assert.ok(L.top + L.H <= bottom && L.fs >= 9 && L.ps >= 24 && L.ps < L.h, `${w} ${look} ${n} 字 ${L.fs} 图 ${L.ps} 条高 ${L.h}`);
      L.L.forEach((r) => { assert.ok(r.length * L.lh <= L.h); assert.equal(r.join(''), long); r.forEach((s) => assert.ok(px(L.font, s) <= L.tw - L.ps - 8 + L.fs)); });
      const plain = layout(T, a, look, 'x', px);
      assert.deepEqual(layout(T, a, look, 'x', px, T.map(() => false)), plain);
    }
  }));
});
const rig = (load, fit) => {
  const Co = colors('paper', 'default'), G = { mat: Co.mat, C: Co, K: palette(Co), ps: 40, h: 60, tx: 12, make: (w, h) => { const canvas = fakeCanvas(w, h), t = { canvas, ctx: canvas.getContext('2d'), free() {} }; return t; } }, log = [];
  return { log, pics: createPics({ G, items: [{ img: 'raw.jpg' }, {}], load: (u) => { log.push(u); return load(u); }, fit, now: () => 0, kick: () => log.push('kick'), lost: (i) => log.push('lost' + i) }) };
};
test('缩略图坏了换原图一次，还坏当没有图', async () => {
  let r = rig((u) => (u === 'thumb.jpg' ? Promise.reject(new Error('x')) : Promise.resolve({ width: 10, height: 20 })), () => 'thumb.jpg'); await tick();
  assert.deepEqual(r.log, ['thumb.jpg', 'raw.jpg', 'kick']); assert.equal(r.pics.has(0), true); assert.equal(r.pics.has(1), false);
  r = rig(() => Promise.reject(new Error('x')), () => 'thumb.jpg'); await tick();
  assert.deepEqual(r.log, ['thumb.jpg', 'raw.jpg', 'lost0', 'kick']); assert.equal(r.pics.has(0), false);
  r = rig(() => Promise.reject(new Error('x')), (u) => u); await tick();
  assert.deepEqual(r.log, ['raw.jpg', 'lost0', 'kick']);
});
test('关掉以后才到的图不画、不叫醒', async () => {
  const r = rig(() => Promise.resolve({ width: 10, height: 10 }), (u) => u); r.pics.free(); await tick();
  assert.deepEqual(r.log, ['raw.jpg']);
});
