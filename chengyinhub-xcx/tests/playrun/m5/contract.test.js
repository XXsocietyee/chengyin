'use strict';
// node chengyinhub-xcx/tests/playrun/m5/contract.test.js —— 提交字段和现有玩法逐字段一致
const assert = require('assert');
const C = require('../../../pages/playrun/components/q-shell/contract.js');
const F = require('./fake-judge.js');
const pool = require('../../../pages/playkit/utils/letter-pool.js');
const ok = [];
const t = (n, f) => { f(); ok.push(n); };
const pick = (o, x) => Object.assign({ type: 'qa', mode: 'pick', title: '哪一样？', options: o }, x);
const txt = [{ id: 'a', t: '甲' }, { id: 'b', t: '乙' }], img = txt.map((o) => Object.assign({ img: 'x.jpg', alt: '图' }, o));

t('选择题的样子跟主题走', () => {
  assert.deepStrictEqual(['stardust', 'survival', 'paper', 'cyber'].map((l) => C.kindOf(pick(txt), l)), ['choice-dot', 'choice-dot', 'choice', 'choice']);
});
t('单选与选图', () => {
  assert.deepStrictEqual(C.submit(C.question(pick(txt), 'paper'), { index: 1 }), { via: 'kit', action: 'submit', detail: { mode: 'pick', index: 1, optionId: 'b' } });
  assert.strictEqual(C.kindOf(pick(img), 'paper'), 'image');
  assert.deepStrictEqual(C.submit(C.question(pick(img), 'paper'), { index: 0 }).detail, { mode: 'pick', index: 0, optionId: 'a' });
});
t('新题不接的，回到现有组件', () => {
  [pick(txt, { multi: true }), pick(txt, { table: {} }), pick([img[0], txt[1]]), pick(txt, { audioUrl: 'x' }), { type: 'qa', mode: 'type', imageUrl: 'x' }, { type: 'qa', mode: 'type', audioUrl: 'x' }, { type: 'qa', mode: 'shot' },
    { type: 'hangman', inputMode: 'pool', pool: [], slots: [{ i: 0, kind: 'BLANK' }] }, { type: 'branch', ended: true, options: txt }, { type: 'walk' }, null]
    .forEach((k) => assert.strictEqual(C.kindOf(k, 'paper'), ''));
});
t('选字 = 打字题字符池', () => {
  const k = { type: 'qa', mode: 'type', title: '□□', letterPool: { chars: ['渡', '口', '山'], answerLength: 2 } }, d = C.question(k, 'paper');
  assert.strictEqual(C.submit(d, { picks: { 0: '渡' } }), null);
  assert.deepStrictEqual(C.submit(d, { picks: { 0: '渡', 1: '口' } }), { via: 'kit', action: 'submit', detail: { mode: 'type', input: pool.joined({ picks: { 0: '渡', 1: '口' }, locked: {} }, pool.blankSlots(2)) } });
});
t('选字 = 逐字猜词字母池', () => {
  const slots = [{ i: 0, kind: 'PREFILLED', ch: '老' }, { i: 1, kind: 'BLANK', ch: '' }, { i: 2, kind: 'FILLED', ch: '口' }], picks = { 1: '渡' };
  const d = C.question({ type: 'hangman', inputMode: 'pool', title: 't', slots, pool: ['渡', '山'] }, 'paper');
  assert.deepStrictEqual(C.submit(d, { picks }).detail, pool.hangmanPayload({ picks, locked: { 2: '口' } }, slots));
});
t('排序、连线、分类、剧情选择', () => {
  const L = [{ id: '1', label: '甲' }, { id: '2', label: '乙' }], R = [{ id: 'x', label: '丙' }, { id: 'y', label: '丁' }];
  const s = C.question({ type: 'sort', prompt: 'p', items: L }, 'paper');
  assert.deepStrictEqual(C.submit(s, { order: ['2', '1'] }), { via: 'kit', action: 'submit', detail: { order: ['2', '1'] } });
  assert.strictEqual(C.submit(s, { order: ['2', '2'] }), null);
  const m = C.question({ type: 'match', prompt: 'p', left: L, right: R }, 'paper');
  assert.deepStrictEqual(C.submit(m, { pairs: [['1', 'y'], ['2', 'x']] }), { via: 'kit', action: 'submit', detail: { pairs: [['1', 'y'], ['2', 'x']] } });
  assert.strictEqual(C.submit(m, { pairs: [['1', 'y']] }), null);
  const c = C.question({ type: 'classify', prompt: 'p', bins: R, items: L }, 'paper');
  assert.deepStrictEqual(C.submit(c, { placement: { 1: 'x', 2: 'x' } }), { via: 'kit', action: 'submit', detail: { placement: { 1: 'x', 2: 'x' } } });
  assert.strictEqual(C.submit(c, { placement: { 1: 'x' } }), null);
  const b = C.question({ type: 'branch', title: 't', body: 'b', stepId: 's1', options: txt }, 'paper');
  assert.deepStrictEqual(C.submit(b, { index: 1 }), { via: 'kit', action: 'choose', detail: { index: 1, optionId: 'b' } });
});
t('题面里没有答案', () => {
  const k = pick(txt, { answerId: 'b', answerIds: ['b'], answerText: '乙', feedback: '乙' });
  assert.ok(!/answer|feedback/.test(JSON.stringify(C.question(k, 'paper'))));
  assert.strictEqual(C.receipt(k).answer, '');
});
t('数组变成 {0:…} 也认', () => assert.strictEqual(C.question(pick({ 0: txt[0], 1: txt[1] }), 'paper').options.length, 2));
const rows = (s) => Array.from(s).map((c) => ({ id: c, label: c }));
const run = (judge) => ({ enabled: true, judge: judge || null, words: [{ stop: 6, text: '灯' }] });
// 走一步：作答 → 载荷 → 假服务器 → 新的题面和回执
function play(k, answer, look) {
  let st = { run: run(), stop: 2 };
  const g = { get data() { return C.question(k, look || 'paper', st); }, get receipt() { return C.receipt(k, g.data, st); }, get judge() { return C.judged(st); },
    go(a) { const s = C.submit(g.data, a); assert.strictEqual(s.via, 'check'); st = F.check(st, s.payload, answer); return g.receipt; } };
  return g;
}
const brief = (r) => [r.seq, r.ok, r.all, r.wrong];
t('连线一对一对判，最后整份再交一次', () => {
  const g = play({ type: 'match', left: rows('ab'), right: rows('xy') }, [['a', 'x'], ['b', 'y']]);
  assert.deepStrictEqual(C.submit(g.data, { pairs: [['a', 'y']] }), { via: 'check', payload: { pair: ['a', 'y'] } });
  assert.deepStrictEqual(brief(g.go({ pairs: [['a', 'y']] })), [1, false, false, ['a']]);
  assert.deepStrictEqual(brief(g.go({ pairs: [['b', 'y']] })), [2, true, false, null]);
  assert.deepStrictEqual(g.data.done.pairs, [['b', 'y']]);
  assert.strictEqual(C.submit(g.data, { pairs: [['b', 'y']] }), null);
  assert.strictEqual(C.finish(g.data, g.judge), null);
  assert.deepStrictEqual(brief(g.go({ pairs: [['b', 'y'], ['a', 'x']] })), [3, true, true, null]);
  assert.deepStrictEqual(C.finish(g.data, g.judge), { via: 'kit', action: 'submit', detail: { pairs: [['b', 'y'], ['a', 'x']] } });
});
t('分类一轮一类，停在画面上第一条分错的', () => {
  const g = play({ type: 'classify', bins: rows('xyz'), items: rows('abc') }, { cats: ['x', 'y', 'z'], placement: { a: 'x', b: 'y', c: 'z' } });
  assert.deepStrictEqual(g.go({ bin: 'x', rows: ['c', 'b', 'a'], in: ['b'] }).wrong, ['b']);
  assert.deepStrictEqual(brief(g.go({ bin: 'x', rows: ['c', 'b', 'a'], in: ['a'] })), [2, true, false, null]);
  assert.strictEqual(C.submit(g.data, { bin: 'y', rows: ['c', 'b', 'a'], in: ['b'] }), null);
  assert.deepStrictEqual(brief(g.go({ bin: 'y', rows: ['c', 'b'], in: ['b'] })), [3, true, true, null]);
  assert.deepStrictEqual(C.finish(g.data, g.judge).detail, { placement: { a: 'x', b: 'y', c: 'z' } });
  const two = play({ type: 'classify', bins: rows('xy'), items: rows('ab') }, { cats: ['x', 'y'], placement: { a: 'x', b: 'y' } });
  assert.strictEqual(two.go({ bin: 'x', rows: ['a', 'b'], in: ['a'] }).all, true);
});
t('排序说断在哪', () => {
  const g = play({ type: 'sort', items: rows('abcd') }, ['a', 'b', 'c', 'd']);
  assert.deepStrictEqual(g.go({ order: ['b', 'c', 'a', 'd'] }).wrong, ['a', 'd']);
  assert.strictEqual(g.go({ order: ['a', 'b', 'c', 'd'] }).all, true);
  assert.deepStrictEqual(C.finish(g.data, g.judge).detail, { order: ['a', 'b', 'c', 'd'] });
  const k6 = { type: 'sort', items: rows('ab') };
  assert.deepStrictEqual([C.question(k6, 'paper', { run: run(), stop: 6 }).word, C.question(k6, 'paper', { run: run(), stop: 2 }).word, C.question(k6, 'paper').word], ['灯', '', '']);
  assert.deepStrictEqual([C.wordOf({ run: run(), stop: 6 }), C.wordOf({ run: run(), stop: 2 })], ['灯', '']);
});
t('选字说错哪格，格号对得上', () => {
  const q = play({ type: 'qa', mode: 'type', letterPool: { chars: ['渡', '口', '山'], answerLength: 2 } }, '渡口');
  assert.deepStrictEqual(q.go({ picks: { 0: '渡', 1: '山' } }).wrong, ['1']);
  assert.strictEqual(q.go({ picks: { 0: '渡', 1: '口' } }).all, true);
  assert.deepStrictEqual(C.finish(q.data, q.judge).detail, { mode: 'type', input: '渡口' });
  assert.deepStrictEqual(q.data.done.picks, { 0: '渡', 1: '口' });
  const slots = [{ i: 0, kind: 'PREFILLED', ch: '老' }, { i: 1, kind: 'BLANK', ch: '' }, { i: 2, kind: 'BLANK', ch: '' }];
  const h = play({ type: 'hangman', inputMode: 'pool', slots, pool: ['渡', '口', '山'] }, '老渡口');
  assert.deepStrictEqual(C.submit(h.data, { picks: { 1: '山', 2: '口' } }).payload, { text: '老山口' });
  assert.deepStrictEqual(h.go({ picks: { 1: '山', 2: '口' } }).wrong, ['1']);
  h.go({ picks: { 1: '渡', 2: '口' } });
  assert.deepStrictEqual(C.finish(h.data, h.judge).detail, { slots: { 1: '渡', 2: '口' } });
});
t('没开掷骰、别的站的结果，都不算', () => {
  const k = { type: 'match', left: rows('ab'), right: rows('xy') };
  [{}, { run: { enabled: false }, stop: 2 }, { run: run() }].forEach((e) => assert.strictEqual(C.question(k, 'paper', e).step, false));
  const d = C.question(k, 'paper');
  assert.strictEqual(C.submit(d, { pairs: [['a', 'x']] }), null);
  assert.strictEqual(C.submit(d, { pairs: [['a', 'x'], ['b', 'y']] }).via, 'kit');
  assert.strictEqual(C.receipt(Object.assign({ attempts: 1 }, k), d).wrong, null);
  const mine = { stop: 1, kind: 'match', seq: 4, result: 'step', bad: [], done: { pairs: [['a', 'x']] } };
  const at = (stop) => ({ run: Object.assign(run(), { judge: { stop: 2, kind: 'order', seq: 9 }, judges: { 1: mine } }), stop });
  assert.strictEqual(C.receipt(k, C.question(k, 'paper', at(3)), at(3)).seq, 0);
  const back = C.question(k, 'paper', at(1));
  assert.deepStrictEqual([C.receipt(k, back, at(1)).seq, back.done.pairs], [4, [['a', 'x']]]);
});
t('连线右边多出几条，左边全对上就算完', () => {
  const g = play({ type: 'match', left: rows('ab'), right: rows('xyz') }, [['a', 'x'], ['b', 'y']]);
  g.go({ pairs: [['a', 'x']] });
  assert.strictEqual(g.go({ pairs: [['a', 'x'], ['b', 'y']] }).all, true);
  assert.deepStrictEqual(C.finish(g.data, g.judge).detail, { pairs: [['a', 'x'], ['b', 'y']] });
});
t('选择题在掷骰的局里也走现有接口', () => {
  const d = C.question(pick(txt), 'paper', { run: run(), stop: 2 }), s = C.submit(d, { index: 0 }), key = { id: 'b' };
  assert.deepStrictEqual([d.step, s.via], [false, 'kit']);
  const bad = F.kit(pick(txt), s.detail, key), good = F.kit(bad, C.submit(d, { index: 1 }).detail, key);
  assert.deepStrictEqual([C.receipt(bad, d).seq, C.receipt(bad, d).all, C.receipt(good, d).all], [1, false, true]);
});
t('支线的题从 run.side 变成 kit：选择、选字、剧情，答完那句话也从那里来', () => {
  const side = (kit, config, x) => ({ enabled: true, side: Object.assign({ tries: 0, done: false, reply: null, question: Object.assign({ kit, config }, x && x.q ? { q: x.q } : {}) }, x) });
  assert.strictEqual(C.sideKit({ enabled: true, side: null }), null);
  assert.strictEqual(C.sideKit({ enabled: true, side: { question: null } }), null);
  const q = C.sideKit(side('qa', { mode: 'PICK', title: '哪一样', options: [{ id: 'a', label: '灯' }, { id: 'b', label: '伞' }] }, { tries: 1, reply: '不是它' }));
  const d = C.question(q, 'paper', { stop: 0 });
  assert.deepStrictEqual([d.kind, d.q, d.options[1].label, C.receipt(q, d).seq, C.receipt(q, d).text], ['choice', '哪一样', '伞', 1, '不是它']);
  const h = C.sideKit(side('hangman', { inputMode: 'pool', slots: [{ kind: 'BLANK' }, { kind: 'BLANK' }], pool: ['灯', '塔', '海'] }, { q: '墙上写着' }));
  assert.deepStrictEqual([C.kindOf(h, 'paper'), C.question(h, 'paper').q], ['spell', '墙上写着']);
  const steps = { enabled: true, steps: [{ id: 's1', title: '纸条', body: '第三样', terminal: false, options: [{ id: 'a', label: '写上名字' }, { id: 'b', label: '蹲下来' }] }] };
  const b = C.sideKit(side('branch', steps)), e = C.sideKit(side('branch', steps, { tries: 1, done: true, reply: '它坐好了。' }));
  assert.deepStrictEqual([C.question(b, 'cyber').options[0].label, C.question(b, 'cyber').stepId, e.ended, e.body], ['写上名字', 's1', true, '它坐好了。']);
  const m = C.sideKit(side('match', { left: rows('ab'), right: rows('xyz') })), md = C.question(m, 'paper', { run: run(), stop: 0 });
  assert.strictEqual(C.submit(md, { pairs: [['a', 'x']] }).via, 'check');
});
t('排序答错过才有错位的大字；对不上的不给', () => {
  const k = { type: 'sort', items: rows('ab') }, at = (peek) => C.question(k, 'paper', { stop: 6, run: { enabled: true, judges: { 6: { kind: 'order', seq: 1, result: 'wrong', bad: ['b'], peek } } } }).peek;
  assert.deepStrictEqual(at({ text: '灯塔', at: { a: 1, b: 0 } }), { text: '灯塔', at: { a: 1, b: 0 } });
  assert.deepStrictEqual([at(undefined), at({ text: '', at: { a: 1, b: 0 } }), at({ text: '灯塔', at: { a: 2, b: 0 } }), C.question(k, 'paper').peek], [null, null, null, null]);
});
console.log(ok.map((n) => '✓ ' + n).join('\n') + '\n' + ok.length + ' 项全过');
