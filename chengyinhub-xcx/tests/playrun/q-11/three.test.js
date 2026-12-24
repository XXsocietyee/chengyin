'use strict';
// q-11 第三、四节：照网页补上的十几处，一处一条
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs');
const X = path.join(__dirname, '../../..'), C = path.join(X, 'pages/playrun/components');
const { ready } = require('../feel/phone.js');
const L = require('../../../pages/playrun/components/q-shell/layout.js');
function comp(name) {
  let def; const was = [global.Component, global.Behavior]; global.Component = (d) => { def = d; }; global.Behavior = (d) => d;
  const file = path.join(C, name, 'index.js'); delete require.cache[file]; require(file); [global.Component, global.Behavior] = was; return def.methods;
}

test('L3-071 掷骰局竹简：第一句压过那下照震', async () => {
  const P = await ready('choice', 'paper', 16, { dice: true });
  try {
    P.s.setProps({ ...P.props(), dice: true }); P.s.setData({ dice: true }); await P.go(400);
    const q = P.kid().m.g.rows, y = q[0].y0 + 14, H = q[1].H;
    P.feels.length = 0; P.down([230, y]); await P.go(100);
    const press = P.feels.length;
    for (let d = 0; d <= H; d += 6) { P.move([230, y + d]); await P.go(32); }
    assert.equal(P.feels.length, press + 1, JSON.stringify(P.feels));
  } finally { P.free(); }
});

test('L3-097 / L4-078：圆点胀破、末世写完各发一个两连震', () => {
  const read = (f) => fs.readFileSync(path.join(C, f), 'utf8');
  assert.match(read('q-dot/engine/model.js'), /set\('hit'\); emit\('feel', 'heal'\)/);
  assert.match(read('q-story/engine/model.js'), /survival' \? 'burn' : 'touch'/);
  const { TABLE } = require('../../../pages/playrun/core/haptic.js');
  assert.equal(TABLE.heal.length, 2); assert.equal(TABLE.burn.length, 2);
});

test('L2-075 / L5-054：宠物收着不来，「继续」不让位，不出线索条', () => {
  const m = comp('q-shell'), got = [];
  const me = (tucked) => Object.assign({}, m, { _off() {}, _later: (k, ms, fn) => fn(), _tip: () => got.push('tip'), _m: { view: () => ({ ph: 'read', kind: 'order' }) }, _clk: { now: () => 0 }, _stand: { low: true, goRight: 98, by: 0.5, right: 4, bottom: 0 }, data: { kind: 'order', q: null, reply: [1] }, properties: { pet: 'peng', run: {}, data: {} }, setData: (p) => got.push(Object.keys(p)[0]), selectComponent: () => ({ tucked: () => tucked, good: () => got.push('good'), bad: () => got.push('bad') }) });
  me(true)._pet({ m: 'good', first: true }); assert.deepEqual(got, []);
  const bad = me(true); bad._m = { view: () => ({ ph: 'play', kind: 'order' }) }; bad._pet({ m: 'bad', nth: 2 }); assert.deepEqual(got, []);
  me(false)._pet({ m: 'good', first: true }); assert.deepEqual(got, ['view.right', 'good']);
});

test('L5-064 减弱动态答对：宠物不等', () => {
  const m = comp('q-shell'); let a;
  const me = Object.assign({}, m, { _off() {}, _later: (k, ms, fn) => fn(), _m: { view: () => ({ ph: 'read' }) }, _clk: { now: () => 0 }, _stand: { low: false, by: 0.9, right: 4, bottom: 0 }, data: { kind: 'order', q: null, reply: [1] }, properties: { pet: 'peng', reduced: true, run: {}, data: {} }, setData() {}, selectComponent: () => ({ good: (x) => { a = x; } }) });
  me._pet({ m: 'good', first: true }); assert.equal(a.at, 0);
});

test('L5-119 选图：垂头到缩回；又圈对马上缩', () => {
  const cue = require('../../../pages/playrun/components/q-shell/cue.js'), pet = require('../../../pages/playrun/components/q-image/pet.js');
  assert.equal(cue.bad(pet, { pet: 'peng', nth: 1, hp: 3 }).droop, true);
  const m = comp('q-shell'), got = [];
  const me = Object.assign({}, m, { _m: { view: () => ({ kind: 'image' }) }, fireFeel() {}, _off: (k) => got.push(k), _later() {}, setData() {}, selectComponent: () => ({ calm: () => got.push('calm') }) });
  me.onFeel({ detail: { name: 'right' } }); assert.deepEqual(got, ['pet', 'calm']);
});

test('L5-124 排序出提示那一次，重新拿工具也抬头', () => {
  const m = comp('q-shell'); let sad = 0;
  const me = Object.assign({}, m, { _off() {}, _later: (k, ms, fn) => fn(), _tip() {}, _m: { view: () => ({ ph: 'play', kind: 'order' }) }, _clk: { now: () => 100 }, _petBox: { H: 800 }, _boxFor: () => ({ top: 200, h: 60, H: 300, n: 4 }), data: { kind: 'order', q: null, area: { w: 390, h: 844, top: 180, bottom: 806 } }, properties: { pet: 'peng', run: { stat: { hp: 3 } }, data: { hintOn: true } }, setData() {}, selectComponent: () => ({ bad: () => {} }) });
  me._pet({ m: 'bad', nth: 2 }); sad = me._sad; assert.ok(sad > 100, String(sad));
});

test('L4-087 剧情题：字多时换个地方、放得下就来；左边的短行不挡', () => {
  const f = L.frame({ w: 390, h: 844, safe: 34 }, { contentTop: 91, actionTop: 51, actionRight: 100 });
  assert.equal(L.perch(f, []).by, 0.86);
  const short = [[28, 120, f.goTop - 60, f.goTop - 32]];
  assert.deepEqual(L.perch(f, short), { y: f.goTop, by: 0.86 });
  const long = [[28, 362, f.goTop - 40, f.goTop - 12]];   // 紧贴着「继续」一整行：蹲到它上面
  const p = L.perch(f, [[28, 120, 300, 328], ...long]); assert.ok(p && p.y === long[0][2] + 3 && p.by === 0.86, JSON.stringify(p));
  assert.equal(L.stand(f, f.goTop - 10, true, [[28, 362, 0, f.goTop]]).low, true);
  assert.equal(L.inkOf(f, ['一二三'], [{ top: 0 }], 100, 500, 16.5, 28)[0][1], f.side + 49.5);
});

test('L3-012 提示全看过：按钮还在，还有没有下一条另算', () => {
  const { methods } = require('../../../pages/playrun/story/quiz.js'), m = methods({}), said = [];
  const me = Object.assign({}, m, { data: { helpPanel: { enabled: true, nodeId: '1', rows: [{ level: 1, state: 'review', content: '看看簿子' }] } }, _quizNode: () => '1', _quizNow: { hints: [] }, _quizSay: (t) => said.push(t) });
  assert.equal(me._quizHintOn(), true); assert.equal(me._quizHintRow(), null);
  me._quizHint(); assert.deepEqual(said, ['看看簿子']);
});

test('L2-027 章末名字升起来：让开「边走边听」，走了再回来', () => {
  const m = comp('story-side'), got = [], me = Object.assign({}, m, { fireAct: (t, p) => got.push([t, p.on]), _rest() {} });
  me._farAt(false); me._farAt(true); me._farAt(true); me._stop();
  assert.deepEqual(got, [['far', true], ['far', false]]);
  assert.match(fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8'), /dice\.far && dice\.way/);
});

test('seven-10 照片取不到：回到故事那张不出框，别的照旧', () => {
  const m = comp('story-echo'); let d = {};
  m.lostPic.call({ setData: (p) => { d = p; } }); assert.deepEqual(d, { noPic: true });
  assert.match(fs.readFileSync(path.join(C, 'story-echo/index.wxml'), 'utf8'), /m\.kind === 'image' && !noPic\}\}" binderror="lostPic"/);
});
