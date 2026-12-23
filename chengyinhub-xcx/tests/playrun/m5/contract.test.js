'use strict';
// node chengyinhub-xcx/tests/playrun/m5/contract.test.js —— 提交字段和现有玩法逐字段一致
const assert = require('assert');
const C = require('../../../pages/playrun/components/q-shell/contract.js');
const pool = require('../../../pages/playkit/utils/letter-pool.js');
const ok = [];
const t = (n, f) => { f(); ok.push(n); };
const pick = (o, x) => Object.assign({ type: 'qa', mode: 'pick', title: '哪一样？', options: o }, x);
const txt = [{ id: 'a', t: '甲' }, { id: 'b', t: '乙' }], img = txt.map((o) => Object.assign({ img: 'x.jpg', alt: '图' }, o));

t('选择题的样子跟主题走', () => {
  assert.deepStrictEqual(['stardust', 'survival', 'paper', 'cyber'].map((l) => C.kindOf(pick(txt), l)), ['choice-dot', 'choice-dot', 'choice', 'choice']);
});
t('单选与选图', () => {
  assert.deepStrictEqual(C.submit(C.question(pick(txt), 'paper'), { index: 1 }), { action: 'submit', detail: { mode: 'pick', index: 1, optionId: 'b' } });
  assert.strictEqual(C.kindOf(pick(img), 'paper'), 'image');
  assert.deepStrictEqual(C.submit(C.question(pick(img), 'paper'), { index: 0 }).detail, { mode: 'pick', index: 0, optionId: 'a' });
});
t('新题不接的，回到现有组件', () => {
  [pick(txt, { multi: true }), pick(txt, { table: {} }), pick([img[0], txt[1]]), pick(txt, { audioUrl: 'x' }), { type: 'qa', mode: 'type' }, { type: 'qa', mode: 'shot' },
    { type: 'hangman', inputMode: 'keyboard', slots: [{ i: 0, kind: 'BLANK' }] }, { type: 'branch', ended: true, options: txt }, { type: 'walk' }, null]
    .forEach((k) => assert.strictEqual(C.kindOf(k, 'paper'), ''));
});
t('选字 = 打字题字符池', () => {
  const k = { type: 'qa', mode: 'type', title: '□□', letterPool: { chars: ['渡', '口', '山'], answerLength: 2 } }, d = C.question(k, 'paper');
  assert.strictEqual(C.submit(d, { picks: { 0: '渡' } }), null);
  assert.deepStrictEqual(C.submit(d, { picks: { 0: '渡', 1: '口' } }), { action: 'submit', detail: { mode: 'type', input: pool.joined({ picks: { 0: '渡', 1: '口' }, locked: {} }, pool.blankSlots(2)) } });
});
t('选字 = 逐字猜词字母池', () => {
  const slots = [{ i: 0, kind: 'PREFILLED', ch: '老' }, { i: 1, kind: 'BLANK', ch: '' }, { i: 2, kind: 'FILLED', ch: '口' }], picks = { 1: '渡' };
  const d = C.question({ type: 'hangman', inputMode: 'pool', title: 't', slots, pool: ['渡', '山'] }, 'paper');
  assert.deepStrictEqual(C.submit(d, { picks }).detail, pool.hangmanPayload({ picks, locked: { 2: '口' } }, slots));
});
t('排序、连线、分类、剧情选择', () => {
  const L = [{ id: '1', label: '甲' }, { id: '2', label: '乙' }], R = [{ id: 'x', label: '丙' }, { id: 'y', label: '丁' }];
  const s = C.question({ type: 'sort', prompt: 'p', items: L }, 'paper');
  assert.deepStrictEqual(C.submit(s, { order: ['2', '1'] }), { action: 'submit', detail: { order: ['2', '1'] } });
  assert.strictEqual(C.submit(s, { order: ['2', '2'] }), null);
  const m = C.question({ type: 'match', prompt: 'p', left: L, right: R }, 'paper');
  assert.deepStrictEqual(C.submit(m, { pairs: [['1', 'y'], ['2', 'x']] }), { action: 'submit', detail: { pairs: [['1', 'y'], ['2', 'x']] } });
  assert.strictEqual(C.submit(m, { pairs: [['1', 'y']] }), null);
  const c = C.question({ type: 'classify', prompt: 'p', bins: R, items: L }, 'paper');
  assert.deepStrictEqual(C.submit(c, { placement: { 1: 'x', 2: 'x' } }), { action: 'submit', detail: { placement: { 1: 'x', 2: 'x' } } });
  assert.strictEqual(C.submit(c, { placement: { 1: 'x' } }), null);
  const b = C.question({ type: 'branch', title: 't', body: 'b', stepId: 's1', options: txt }, 'paper');
  assert.deepStrictEqual(C.submit(b, { index: 1 }), { action: 'choose', detail: { index: 1, optionId: 'b' } });
});
t('题面里没有答案', () => {
  const k = pick(txt, { answerId: 'b', answerIds: ['b'], answerText: '乙', feedback: '乙' });
  assert.ok(!/answer|feedback/.test(JSON.stringify(C.question(k, 'paper'))));
  assert.strictEqual(C.receipt(k).answer, '');
  assert.strictEqual(C.question({ type: 'sort', items: [{ id: '1', label: '甲' }, { id: '2', label: '乙' }] }, 'paper', { word: '渡口' }).word, '');
});
t('数组变成 {0:…} 也认', () => assert.strictEqual(C.question(pick({ 0: txt[0], 1: txt[1] }), 'paper').options.length, 2));
console.log(ok.map((n) => '✓ ' + n).join('\n') + '\n' + ok.length + ' 项全过');
