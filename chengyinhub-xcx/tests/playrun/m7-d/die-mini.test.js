const test = require('node:test');
const assert = require('node:assert/strict');
const dir = '../../../pages/playrun/core/';
const mini = require(dir + 'die-mini.js');
const tint = require(dir + 'tint.js');
const skin = { dieBase: (look, pal) => require('../../../pages/playrun/skins/index.js').skin(look, pal).die };
const { recorder } = require('./recorder.js');

const LOOKS = ['stardust', 'paper', 'survival', 'cyber'];
const PALS = ['default', 'red', 'yellow', 'blue', 'white'];

test('数字对它压到的每一个面都 ≥ 3:1（四主题 × 五配色 × 四种结果 × 两处用法）', () => {
  let n = 0;
  LOOKS.forEach((l) => PALS.forEach((p) => ['card', 'line'].forEach((w) => {
    const c = mini.palette(skin.dieBase(l, p), w);
    ['ok', 'no', 'plain', 'lucky'].forEach((k) => {
      [c[k].body, c[k].face].forEach((g) => {
        n += 1;
        assert.ok(tint.contrast(c[k].num, g) >= 3, [l, p, w, k, tint.contrast(c[k].num, g).toFixed(2)].join(' '));
      });
    });
  })));
  assert.equal(n, 320);
});

test('写出来的数就是服务器给的那个：开局看 n，其余看 total', () => {
  const c = mini.palette(skin.dieBase('stardust', 'default'), 'card');
  const drawn = (die) => { const r = recorder(); mini.paint(r.ctx, { x: 50, y: 50, size: 60, rot: 12 }, die, c); return r.texts.map((t) => t.text); };
  assert.deepEqual(drawn({ kind: 'start', n: 12, total: 99, ok: true }), ['12']);
  assert.deepEqual(drawn({ kind: 'mid', n: 12, total: 20, ok: true }), ['20']);
  assert.deepEqual(drawn({ kind: 'end', n: 4, total: 0, ok: false }), ['0']);
});

test('缺值不编：没有数就不写数，没有 ok 就是素色', () => {
  const c = mini.palette(skin.dieBase('paper', 'red'), 'card');
  const r = recorder();
  mini.paint(r.ctx, { x: 0, y: 0, size: 60 }, { kind: 'mid' }, c);
  assert.equal(r.texts.length, 0);
  assert.equal(mini.tone({ kind: 'mid', total: 9 }), 'plain');
  assert.equal(mini.tone(null), 'plain');
  assert.equal(mini.label({ kind: 'mid' }), '');
});

test('幸运盖过输赢，画的是金色', () => {
  const c = mini.palette(skin.dieBase('cyber', 'blue'), 'card');
  const r = recorder();
  mini.paint(r.ctx, { x: 0, y: 0, size: 60 }, { kind: 'end', total: 5, ok: true, lucky: true }, c);
  assert.ok(r.fills.includes('#e9b949'));
});
