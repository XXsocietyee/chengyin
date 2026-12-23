'use strict';
// 键盘来字：旧组件的规则逐条对，加上接线。node tests/playrun/v-3/keys.test.js
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path');
const { fakeCanvas } = require('../m5-1/fake-canvas.js');
const { bare } = require('../m5-0/load.js');
const OLD = bare('pages/playkit/components/playkit-hangman').methods, { hangmanPayload } = require('../../../pages/playkit/utils/playkit-questo.js');
Object.assign(global.wx, { createOffscreenCanvas: (o) => fakeCanvas(o.width, o.height), canvasToTempFilePath: (o) => o.success({ tempFilePath: 'tmp://x.png' }) });
const C = require('../../../pages/playrun/components/q-shell/contract.js');
const DIR = '../../../pages/playrun/components/q-spell/';
const { Model } = require(DIR + 'model.js');
const V = require('./scenes.js');
const DICE = { run: { enabled: true, judges: {} }, stop: 1 };
const calm = { seq: 0, ok: false, all: false, wrong: null, fail: 0 }, sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const SLOTS = [{ i: 0, kind: 'PREFILLED', ch: '失' }, { i: 1, kind: 'FILLED', ch: '物' }, { i: 2, kind: 'SEPARATOR', ch: '·' }, { i: 3, kind: 'BLANK', ch: '' }, { i: 4, kind: 'BLANK', ch: '' }];
const HM = { type: 'hangman', inputMode: 'keyboard', title: 't', slots: SLOTS, pool: [] };

test('逐字猜词：怎么分到格子、交什么，和旧组件的键盘那一支一样', () => {
  const d = C.question(HM, 'paper');
  assert.equal(d.typed, 'slots');
  assert.equal(Model(d).text, OLD._initialText(SLOTS), '服务器已揭开、从头连着的先在输入框里');
  ['', '物', '物招领', '人 招\t领', '𠮷招领', '物招', 'a b c'].forEach((text) => {
    const m = Model(d); m.type(text);
    const want = hangmanPayload(SLOTS, OLD._distribute(SLOTS, text), ''), got = m.full() ? C.submit(d, m.answer()) : null;
    assert.deepEqual(got && got.detail, want, JSON.stringify(text));
  });
});
test('逐字猜词：打多了不算写好，收键盘时多的收走；掷骰的局逐项判', () => {
  const m = Model(C.question(HM, 'paper'));
  m.type('物招领处'); assert.equal(m.over, true);
  assert.equal(m.trim(), true); assert.equal(m.text, '物招领'); assert.equal(m.over, false);
  const d = C.question(HM, 'paper', DICE);
  assert.equal(d.step, true);
  assert.deepEqual(C.submit(d, m.answer()), { via: 'check', payload: { text: '失物·招领' } });
});
test('打字题：题面不露字数，整份交，前后空格原样，全是空格不能交', () => {
  const d = C.question(Object.assign({}, V.ANY, { answerText: '渡口' }), 'paper', DICE);
  assert.equal(d.typed, 'text'); assert.equal(d.step, false); assert.equal(d.slots.length, 1);
  assert.ok(!JSON.stringify(d).includes('渡口'));
  const m = Model(d);
  assert.equal(m.full(), false);
  m.type('  '); assert.equal(m.full(), false); assert.equal(C.submit(d, m.answer()), null);
  m.type(' 渡 口 '); assert.equal(m.full(), true);
  assert.deepEqual(C.submit(d, m.answer()), { via: 'kit', action: 'submit', detail: { mode: 'type', input: ' 渡 口 ' } });
});
test('有候选字的照旧用字块；带图、带音频的打字题还走原来的', () => {
  const pool = C.question({ type: 'qa', mode: 'type', title: 't', letterPool: { chars: ['渡', '口'], answerLength: 2 } }, 'paper');
  assert.equal(pool.typed, undefined); assert.equal(pool.pool.length, 2);
  assert.equal(C.kindOf(Object.assign({}, V.ANY, { imageUrl: 'x' }), 'paper'), '');
  assert.equal(C.kindOf(Object.assign({}, V.ANY, { audioUrl: 'x' }), 'paper'), '');
  const side = C.sideKit({ side: { question: { kit: 'qa', config: { mode: 'TYPE', title: 't', letterPool: { chars: ['渡', '口'], answerLength: 2 } } } } });
  assert.equal(C.question(side, 'paper').pool.length, 2, '支线的字块不能变成键盘');
});

/* ---------- 接线 ---------- */
let def = null; global.Component = (d) => { def = d; };
require(path.resolve(__dirname, DIR, 'index.js'));
let live = [];
function mount(kit, o) {
  const data = JSON.parse(JSON.stringify(def.data)); Object.keys(def.properties).forEach((k) => { data[k] = def.properties[k].value; });
  const me = Object.assign({ data, events: [], cv: fakeCanvas(1, 1) }, def.methods);
  me.triggerEvent = (n, d) => me.events.push([n, d]);
  me.setData = (p, cb) => { Object.assign(me.data, p); Object.keys(def.observers).forEach((k) => { const f = k.split(',').map((x) => x.trim()); if (f.some((x) => x in p)) def.observers[k].apply(me, f.map((x) => me.data[x])); }); if (cb) cb(); };
  me.createSelectorQuery = () => { let node = false; const q = { select: () => q, fields: () => { node = true; return q; }, boundingClientRect: (fn) => { fn({ left: 0, top: 0 }); return q; }, exec: (fn) => fn && setTimeout(() => fn([node ? { node: me.cv, width: 1, height: 1 } : null]), 0) }; return q; };
  Object.assign(me.data, { show: true, look: 'survival', data: C.question(kit, 'survival'), area: { w: 390, h: 844, top: 230, bottom: 804, dpr: 2 }, phase: 'play', receipt: calm }, o);
  live.push(me); def.lifetimes.ready.call(me); return me;
}
test.afterEach(() => { live.forEach((m) => def.lifetimes.detached.call(m)); live = []; });
const ev = (value) => ({ detail: { value } }), gap = (k) => ({ currentTarget: { dataset: { k } } }), sent = (me) => me.events.filter((e) => e[0] === 'answer').map((e) => e[1].answer);

test('点空出键盘；键盘开着、没选定的字都不交；收了键盘摸过才交', async () => {
  const me = mount(V.ANY); await sleep(300);
  assert.equal(me.data.typed, 'text');
  me.onGap(gap(0)); assert.equal(me.data.keys, true);
  me.onKeys(ev('')); me.onPick(); me.onType(ev('du kou')); assert.equal(me.play.model.text, '');
  me.onPicked(ev('渡口')); assert.equal(me.play.model.text, '渡口');
  me.onGap(gap(-1)); await sleep(1300); assert.deepEqual(sent(me), []);
  me.onKeysOff(ev('渡口')); assert.equal(me.data.keys, false);
  await sleep(1300); assert.deepEqual(sent(me), [], '没摸过不交');
  me.onGap(gap(-1)); await sleep(1300); assert.deepEqual(sent(me), [{ text: '渡口' }]);
});
test('错了字还在，接着改；没改过不会自己再交', async () => {
  const me = mount(V.ANY); await sleep(300);
  me.onKeys(ev('')); me.onType(ev('桥头')); me.onKeysOff(ev('桥头')); await sleep(100); me.onGap(gap(-1)); await sleep(1200);
  assert.equal(sent(me).length, 1);
  me.setData({ phase: 'wrong', receipt: Object.assign({}, calm, { seq: 1 }) }); await sleep(900);
  me.setData({ phase: 'play' });
  me.onGap(gap(0)); assert.equal(me.data.val, '桥头'); assert.equal(me.data.cursor, 2);
  me.onKeys(ev('')); me.onKeysOff(ev('桥头')); await sleep(1300); assert.equal(sent(me).length, 1);
  me.onKeys(ev('')); me.onType(ev('渡口')); me.onKeysOff(ev('渡口')); await sleep(100); me.onGap(gap(-1)); await sleep(1200);
  assert.deepEqual(sent(me)[1], { text: '渡口' });
});
test('没交上：字还在，再摸一遍就是再交，内容一样', async () => {
  const me = mount(V.ANY); await sleep(300);
  me.onKeys(ev('')); me.onType(ev(' 渡口')); me.onKeysOff(ev(' 渡口')); await sleep(100); me.onGap(gap(-1)); await sleep(1200);
  me.setData({ phase: 'off', receipt: Object.assign({}, calm, { fail: 1 }) }); await sleep(100);
  me.onGap(gap(-1)); await sleep(1300);
  assert.deepEqual(sent(me), [{ text: ' 渡口' }, { text: ' 渡口' }]);
});
test('键盘弹起来匾露在上面，收起来归位；转屏重开字不丢', async () => {
  const me = mount(HM, { area: { w: 320, h: 568, top: 190, bottom: 552, dpr: 2 } }); await sleep(300);
  me.onKeys(ev('')); me.onKeysHigh({ detail: { height: 253 } });
  const { B } = me.play.state(), foot = B.y + (B.py + B.ph) / 2 - me.high;
  assert.ok(foot <= 568 - 253, `匾底 ${foot}`);
  me.onType(ev('物招领处')); me.onKeysOff(ev('物招领处'));
  assert.equal(me.data.up, ''); assert.equal(me.data.val, '物招领');
  me.setData({ area: { w: 430, h: 932, top: 230, bottom: 900, dpr: 2 } }); await sleep(300);
  assert.equal(me.play.model.text, '物招领'); assert.equal(me.data.val, '物招领');
});
test('重进答对过的：摆玩家通过的那句', async () => {
  const kit = Object.assign({}, V.ANY, { passed: true, attempts: 1, acceptedInput: '渡口' });
  const me = mount(kit, { phase: 'right', receipt: Object.assign({}, calm, { all: true, ok: true, seq: 1 }) }); await sleep(400);
  assert.equal(me.play.model.text, '渡口'); assert.ok(me.events.some((e) => e[0] === 'settle'));
});
