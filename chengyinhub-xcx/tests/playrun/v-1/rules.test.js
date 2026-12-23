'use strict';
// node chengyinhub-xcx/tests/playrun/v-1/rules.test.js
// 旧组件 playkit-qa 的规则，新画面逐条照做：同一串手势，两边提交的字段一字不差。
const assert = require('node:assert');
const { bare } = require('../m5-0/load.js');
const { clone } = require('../m5-0/kits.js');
const { KITS, LONG, judge } = require('./kits.js');
const C = require('../../../pages/playrun/components/q-shell/contract.js');
const { createMulti } = require('../../../pages/playrun/components/q-choice/engine/multi.js');
const { layout } = require('../../../pages/playrun/components/q-table/engine/layout.js');
const Table = require('../../../pages/playrun/components/q-table/engine/model.js');
const { Dot } = require('../../../pages/playrun/components/q-dot/engine/model.js');
const { pack } = require('../../../pages/playrun/components/q-kit/pack.js');
const { colors } = require('../../../pages/playrun/components/q-kit/colors.js');
const Pic = require('../../../pages/playrun/components/q-image/engine/model.js');
const eq = assert.deepStrictEqual;
let n = 0;
const t = (name, f) => { f(); n += 1; console.log(`✓ ${name}`); };
const wide = (s, z) => Array.from(String(s)).reduce((a, c) => a + (c > '⺀' ? z : z * 0.55), 0);

/* ---------- 旧组件：真的那一份 ---------- */
const OLD = bare('pages/playkit/components/playkit-qa');
const PAINT = 'optionList, table, rules, lastRule, passed, finished';
function old(kit) {
  const ev = [];
  const obs = (k) => OLD.observers.find(([names]) => names.join(', ') === k)[1];
  const c = Object.assign({ data: Object.assign(clone(OLD.data), kit, { show: true, reducedMotion: true, maxTries: 0, feedbackText: kit.feedback }) }, OLD.methods, {
    setData(p) { Object.assign(this.data, p); if (Object.keys(p).some((k) => PAINT.split(', ').includes(k))) obs(PAINT).call(this); },
    selectComponent: () => null, triggerEvent: (name, d) => { if (name === 'submit') ev.push(d); },
  });
  const main = OLD.observers.find(([names]) => names[0] === 'show' && names[1] === 'options')[0];
  OLD.observers.find(([names]) => names === main)[1].apply(c, main.map((k) => c.data[k]));
  return { c, ev, pick: (i) => c.onPick({ currentTarget: { dataset: { i } } }), strike: (i) => c.onStrike({ currentTarget: { dataset: { i } } }), go: () => c.onCta() };
}

/* ---------- 新画面：四个模型包成一样的手 ---------- */
const clock = (m) => { let at = 0; return (s) => { for (let i = 0; i < s * 60; i += 1) { at += 1 / 60; m.step(1 / 60, at); } }; };
const NEW = {
  choice(kit, x) {
    const q = C.question(kit, 'paper'), log = { answer: [], settle: [], ready: [] };
    const m = createMulti({ options: q.options, mat: 'paper', W: 390, top: 200, bottom: 740, measure: wide, reduced: !!(x && x.reduced), answer: (a) => log.answer.push({ indexes: a }), settle: (d) => log.settle.push(d.ok), ready: (s) => log.ready.push(s), feel() {}, changed() {} });
    return { q, m, log, run: clock(m), tap: (i) => m.choose(i), go: () => m.submit(), on: () => m.picks(), hear: (r, d) => m.receive(d ? { kind: 'back' } : r.all ? { kind: 'win', picks: r.picks } : { kind: 'wrong', over: r.over, answers: r.answers }) };
  },
  'choice-dot'(kit, x) {
    const q = C.question(kit, 'stardust'), log = { answer: [], settle: [], ready: [] }, S = pack(colors('stardust', 'default'), 'stardust', 1);
    S.mc = { font: '', measureText(s) { return { width: wide(s, parseFloat(/([\d.]+)px/.exec(this.font)[1])) }; } };
    const m = Dot({ S, data: q, H: 844, top: 112, foot: 86, reduced: !!(x && x.reduced), emit: (k, v) => { if (k === 'answer') log.answer.push(v); if (k === 'settle') log.settle.push(!!v.at); if (k === 'ready') log.ready.push(v); } });
    let at = 0; const run = (s) => { for (let i = 0; i < s * 60; i += 1) { at += 1; m.step(1 / 60); } };
    run(2);
    return { q, m, log, run, tap: (i) => m.tap(i), go: () => m.many.submit(), on: () => m.o.filter((o) => o.on).map((o) => o.i), hear: (r) => m.receipt(r, 'x') };
  },
  image(kit, x) {
    const q = C.question(kit, 'paper'), log = { answer: [], settle: [], ready: [] };
    const m = Pic.createModel({ n: 4, look: 'paper', W: 390, H: 560, y0: 34, y1: 520, multi: true, reduced: !!(x && x.reduced), seed: 0, kick() {}, answer: (a) => log.answer.push({ indexes: a }), settle: (d) => log.settle.push(d.ok), ready: (s) => log.ready.push(s), changed() {}, feel() {}, busy() {}, step() {} });
    m.ready([0.75, 0.75, 0.75, 0.75]); const run = clock(m); run(0.8);
    return { q, m, log, run, tap: (i) => m.choose(i), go: () => m.submit(), on: () => m.picks(), hear: (r, d) => m.receive(d ? { kind: 'back' } : r.all ? { kind: 'win', picks: r.picks.map((id) => q.options.findIndex((o) => o.id === id)) } : { kind: 'wrong', over: r.over, answers: r.answers.map((id) => q.options.findIndex((o) => o.id === id)) }) };
  },
};
const kitOf = (k) => clone((k === 'image' ? KITS.pics : KITS.multi).kit);
const nameOf = (k) => (k === 'image' ? 'pics' : 'multi');

t('多选、证据表都接，跟着主题和图走', () => {
  eq(['stardust', 'survival', 'paper', 'cyber'].map((l) => C.kindOf(KITS.multi.kit, l)), ['choice-dot', 'choice-dot', 'choice', 'choice']);
  eq(C.kindOf(KITS.pics.kit, 'cyber'), 'image'); eq(C.kindOf(KITS.table.kit, 'cyber'), 'table');
});
t('judge:false 的题：旧组件当单选交 {index, optionId}（服务器见到 optionIds 会拒），新的一样', () => {
  const kit = { ...clone(KITS.multi.kit), judge: false }, o = old(kit); o.pick(0); o.pick(2); o.go();
  const q = C.question(kit, 'paper'); eq([q.kind, q.multi, q.judge], ['choice', false, false]); eq(C.submit(q, { index: 2 }).detail, o.ev[0]); eq(o.ev[0], { mode: 'pick', index: 2, optionId: 'o3' });
});
t('表对不上、多选带表：不画表，当普通选项（旧组件 tableSpec）', () => {
  const k = KITS.table.kit, bad = [{ ...k, table: {} }, { ...k, options: k.options.slice(0, 4) }, { ...k, options: k.options.slice().reverse() }, { ...k, table: { ...k.table, columns: ['一列'] } }, { ...k, multi: true }];
  bad.forEach((x) => { eq(C.kindOf(x, 'paper'), 'choice'); eq(old(x).c.data.tableOn, false); });
  eq(old(k).c.data.tableOn, true);
  const like = { ...k, table: { columns: { ...k.table.columns }, rows: { ...k.table.rows } }, rules: { ...k.rules }, options: { ...k.options } };
  eq(C.question(like, 'paper').rows.length, 5);      // 页面按路径更新后数组会变成 {0:…}
});
t('题面里没有答案', () => {
  const k = { ...clone(KITS.multi.kit), answerIds: ['o1'], answerId: 'o1', reveal: true };
  assert.ok(!/answer|reveal/.test(JSON.stringify(C.question(k, 'paper')))); eq(C.receipt({ ...k, reveal: false }, C.question(k, 'paper')).answers, []);
});
t('没写反馈的多选答错：说旧组件那一句；答对、单选不说', () => {
  const k = { ...clone(KITS.multi.kit), attempts: 1 }, say = (x) => C.receipt({ ...k, ...x }, C.question({ ...k, ...x }, 'paper')).text;
  eq([say({}), say({ feedback: '再看看' }), say({ passed: true }), say({ multi: false }), say({ attempts: 0 }), say({ finished: true })], ['还不对，可以再选一次。', '再看看', '', '', '', '']);
});
t('支线：judge 和规则也带过来', () => {
  const s = C.sideKit({ side: { question: { kit: 'qa', config: { mode: 'PICK', multi: true, judge: false, options: [{ id: 'a', label: '甲' }, { id: 'b', label: '乙' }] } } } }); eq(C.question(s, 'paper').multi, false);
  const k = KITS.table.kit, r = C.sideKit({ side: { question: { kit: 'qa', config: { mode: 'PICK', table: k.table, rules: k.rules, options: k.options.map((o) => ({ id: o.id, label: o.t })) } } } }); eq([C.kindOf(r, 'paper'), C.question(r, 'paper').rules.length], ['table', 3]);
});

Object.keys(NEW).forEach((k) => {
  t(`${k}：点几下、反悔、再点，交的和旧组件一字不差，按选项的顺序`, () => {
    [[2, 0], [3, 1, 3, 0], [0, 1, 2, 3], [1]].forEach((taps) => { const kit = kitOf(k), a = old(kit), b = NEW[k](kit); taps.forEach((i) => { a.pick(i); b.tap(i); b.run(0.1); }); a.go(); b.go(); eq(C.submit(b.q, b.log.answer[0]), { via: 'kit', action: 'submit', detail: a.ev[0] }); });
  });
  t(`${k}：一个都没选没有按钮、交不了；选了出「提交」；全放回去又收起`, () => {
    const b = NEW[k](kitOf(k)), a = old(kitOf(k)); b.go(); eq([b.log.answer, b.log.ready], [[], []]); eq(a.c.data.ctaDisabled, true);
    b.tap(1); a.pick(1); eq(b.log.ready, [a.c.data.ctaLabel]); eq(a.c.data.ctaDisabled, false); b.tap(1); a.pick(1); eq(b.log.ready, ['提交', '']); eq(a.c.data.ctaDisabled, true);
  });
  t(`${k}：交了就锁住，只交一次；等结果时看不出对错`, () => {
    const b = NEW[k](kitOf(k)); b.tap(0); b.go(); b.go(); b.tap(1); b.run(3); eq([b.log.answer.length, b.on(), b.log.ready, b.log.settle], [1, [0], ['提交', ''], []]);
  });
  t(`${k}：错了全放回去、不说是哪个，能重新选、再交`, () => {
    let kit = kitOf(k); const b = NEW[k](kit), key = nameOf(k), [w1, w2] = KITS[key].wrong; b.tap(w1); b.tap(w2); b.go();
    kit = judge(key, kit, C.submit(b.q, b.log.answer[0]).detail); b.hear(C.receipt(kit, b.q)); b.run(4);
    eq([b.log.settle, b.on()], [[false], []]);
    KITS[key].right.forEach((i) => b.tap(i)); eq(b.log.ready.slice(-1), ['提交']); b.go(); kit = judge(key, kit, C.submit(b.q, b.log.answer[1]).detail); eq(kit.passed, true); b.hear(C.receipt(kit, b.q)); b.run(7); eq(b.log.settle, [false, true]);
  });
  t(`${k}：没交上，选着的还在，按钮写「重试」，再交一字不差`, () => {
    const kit = kitOf(k), b = NEW[k](kit), a = old(kit); [0, 2].forEach((i) => { a.pick(i); b.tap(i); }); b.go(); a.go(); b.run(1);
    a.c.data.failureSeq = 1; OLD.observers.find(([x]) => x.join() === 'failureSeq')[1].call(a.c, 1);
    b.hear(C.receipt({ ...kit, failureSeq: 1 }, b.q), true); b.run(1); eq([b.on(), b.log.ready.slice(-1)[0]], [[0, 2], a.c.data.ctaLabel]); eq(a.c.data.ctaLabel, '重试'); b.go(); eq(b.log.answer[1], b.log.answer[0]);
  });
  t(`${k}：次数用完，服务器给了 answerIds 才亮出来，不给不亮`, () => {
    [true, false].forEach((reveal) => { let kit = kitOf(k); const b = NEW[k](kit), key = nameOf(k); b.tap(KITS[key].wrong[0]); b.go(); kit = judge(key, kit, C.submit(b.q, b.log.answer[0]).detail, { tries: 1, reveal }); b.hear(C.receipt(kit, b.q)); b.run(2.6); eq(b.on(), reveal ? KITS[key].right : []); b.run(3); eq(b.log.settle, [false]); b.tap(3); eq(b.on(), reveal ? KITS[key].right : []); });
  });
  t(`${k}：当成没交上以后才到的回执，也演完`, () => { const b = NEW[k](kitOf(k)); b.tap(0); b.hear({ seq: 1, fail: 0, all: false, over: false, answers: [], picks: ['o1'], text: 'x' }); b.run(4); eq(b.log.settle, [false]); });
  t(`${k}：减弱动态也走得完`, () => { let kit = kitOf(k); const b = NEW[k](kit, { reduced: true }), key = nameOf(k); KITS[key].right.forEach((i) => b.tap(i)); b.go(); kit = judge(key, kit, C.submit(b.q, b.log.answer[0]).detail); b.hear(C.receipt(kit, b.q)); b.run(2); eq(b.log.settle, [true]); });
});
t('竹简的手：横着抽过一半才算；抽一点松手弹回；竖着划不算；被打断放回去', () => {
  const b = NEW.choice(kitOf('choice')), r = b.m.g.rows[1], y = r.y0 + 20, drag = (dx, dy, end) => { b.m.down(1, 100, y); for (let i = 1; i <= 5; i += 1) b.m.move(1, 100 + dx * i / 5, y + dy * i / 5); if (end) b.m.cancel(); else b.m.up(1); b.run(0.6); };
  b.run(2); drag(10, 0); eq(b.on(), []); drag(3, 60); eq(b.on(), []); drag(60, 0, true); eq(b.on(), []); drag(60, 0); eq(b.on(), [1]); assert.ok(Math.abs(b.m.g.rows[1].pull - 1) < 0.03); drag(-60, 0); eq(b.on(), []);
});
t('选图的手：真的画一圈才留下；圈着的点一下就擦掉；一笔圈两张不算', () => {
  const b = NEW.image(kitOf('image')), S = require('../../../pages/playrun/components/q-image/engine/shape.js'), R = b.m.g.R, loop = (r) => { const P = S.ring(r, 0, 60, 1); b.m.down(1, P[0]); P.slice(1).forEach((p) => b.m.move(1, p)); b.m.up(1); b.run(0.3); };
  loop(R[0]); loop(R[2]); eq(b.on(), [0, 2]); b.m.down(1, [R[0].x, R[0].y]); b.m.up(1); b.run(0.2); eq(b.on(), [2]);
  loop({ x: (R[0].x + R[1].x) / 2, y: R[0].y, w: R[1].x + R[1].w - (R[0].x + R[1].x) / 2 + 4, h: R[0].h + 4, a: 0 }); eq(b.on(), [2]);
});

/* ---------- 证据表 ---------- */
function table(kit, o) {
  const x = o || {}, q = C.question(kit, 'paper', { node: x.node }), L = layout({ columns: q.columns, rows: q.rows, rules: q.rules, W: x.W || 390, top: 200, bottom: x.bottom || 740, measure: wide }), log = { answer: [], settle: [], ready: [] };
  const m = Table.createModel({ L, memo: q.memo, reduced: !!x.reduced, answer: (i) => log.answer.push({ index: i }), settle: (d) => log.settle.push(d.ok), ready: (s) => log.ready.push(s), feel() {}, changed() {} });
  const mid = (i) => L.body + L.rows[i].y - m.g.y + L.rows[i].h / 2, swipe = (i, dx) => { m.down(1, 60, mid(i)); for (let k = 1; k <= 5; k += 1) m.move(1, 60 + dx * k / 5, mid(i)); m.up(1); }, tap = (i) => { m.down(1, 60, mid(i)); m.up(1); };
  return { q, L, m, log, run: clock(m), swipe, tap, cut: () => m.g.rows.map((r) => r.struck), hear: (r) => m.receive(r.all ? { kind: 'win', pick: r.pick } : { kind: 'wrong', pick: r.pick, rule: r.rule, over: r.over, answer: r.answer }) };
}
const T = (s, x) => ({ ...clone(KITS.table.kit), sessionId: s, ...x });
t('表：点一行就是选它，按「确认」才交；划掉、恢复、划掉选着的那行，和旧组件一样', () => {
  const a = old(T('A')), b = table(T('B')), st = () => a.c.data.tableRows.map((r) => r.struck);
  a.strike(0); b.swipe(0, 200); eq(b.cut(), st()); a.pick(2); b.tap(2); eq(b.log.ready, [a.c.data.ctaLabel]); eq(a.c.data.ctaLabel, '确认');
  a.strike(2); b.swipe(2, -200); eq(b.cut(), st()); eq([b.m.g.sel, a.c.data.ctaDisabled, b.log.ready.slice(-1)[0]], [-1, true, '']);
  a.pick(0); b.tap(0); eq(b.cut(), st()); eq(b.m.g.sel, 0);                 // 点划掉的行：恢复并选中
  a.pick(3); b.tap(3); a.go(); b.m.submit(); eq(C.submit(b.q, b.log.answer[0]), { via: 'kit', action: 'submit', detail: a.ev[0] }); eq(a.ev[0], { mode: 'pick', index: 3, optionId: 'r4' });
});
t('表：划得太短不算；再划一次擦掉；「全部恢复」一次清空', () => { const b = table(T('C')); b.swipe(1, 60); eq(b.cut()[1], false); b.swipe(1, 200); b.swipe(3, 200); b.swipe(1, 200); eq(b.cut(), [false, false, false, true, false]); b.swipe(0, 200); b.m.restoreAll(); eq(b.cut(), [false, false, false, false, false]); });
t('表：划掉的按这一局这一站记着，换一站是另一份', () => { table(T('D', { nodeId: 'x' })).swipe(4, 200); eq(table(T('D', { nodeId: 'x' })).cut()[4], true); eq(table(T('D', { nodeId: 'y' })).cut()[4], false); eq(table(T('E', { nodeId: 'x' })).cut()[4], false); });
t('表：判错，那一行和 lastRule 那条规则标出来，划痕还在，错过的行不能再选', () => {
  let kit = T('F'); const b = table(kit); b.swipe(0, 200); b.tap(1); b.m.submit(); kit = judge('table', kit, C.submit(b.q, b.log.answer[0]).detail); eq(kit.lastRule, 2); b.hear(C.receipt(kit, b.q)); b.run(2);
  eq([b.m.g.hot, b.m.g.rows[1].bad, b.cut()[0], b.log.settle, b.m.g.sel], [2, true, true, [false], -1]); b.tap(1); eq(b.m.g.sel, -1); b.tap(3); eq(b.log.ready.slice(-1), ['确认']); b.m.submit(); kit = judge('table', kit, C.submit(b.q, b.log.answer[1]).detail); b.hear(C.receipt(kit, b.q)); b.run(3); eq([b.log.settle, b.m.g.hot, b.cut().some(Boolean)], [[false, true], 0, false]);
});
t('表：没交上，选着的还在，写「重试」；晚到的回执也演完', () => { const b = table(T('G')); b.tap(2); b.m.submit(); b.run(1); b.m.receive({ kind: 'back' }); b.run(0.5); eq([b.m.g.sel, b.log.ready.slice(-1)[0]], [2, '重试']); b.hear({ all: false, pick: 'r3', rule: 1 }); b.run(3); eq(b.log.settle, [false]); });
t('表：次数用完，给了 answerId 才亮', () => { [true, false].forEach((reveal, i) => { let kit = T('H' + i); const b = table(kit); b.tap(0); b.m.submit(); kit = judge('table', kit, C.submit(b.q, b.log.answer[0]).detail, { tries: 1, reveal }); b.hear(C.receipt(kit, b.q)); b.run(2); eq(b.m.g.sel, reveal ? 3 : -1); b.run(2); eq(b.log.settle, [false]); }); });
t('表：最长的一份，320 和 430 宽、矮屏，字都在格子里，规则和表都放得下', () => {
  [[320, 480], [320, 740], [390, 740], [430, 830]].forEach(([W, bottom]) => {
    const kit = { ...clone(LONG.table), sessionId: 'L' + W + bottom }, b = table(kit, { W, bottom }), { L } = b, x1 = L.cx[4] + L.cw[4];
    assert.ok(x1 <= L.x + L.w - 8, `${W} 出边 ${x1}`); L.rows.forEach((r) => r.cells.concat(L.head).forEach((c, i) => c.forEach((s) => assert.ok(wide(s, L.z) <= L.cw[i % 5] + L.z * 1.05, s))));
    r44(L); assert.ok(L.body + L.view <= bottom - 30 + 1); assert.ok(L.view >= 100, `${W}×${bottom} 只露 ${L.view}`); assert.ok(L.max > 0);
    b.m.down(1, 100, L.body + 60); for (let i = 1; i <= 9; i += 1) b.m.move(1, 100, L.body + 60 - i * 400); b.m.up(1); eq(b.m.g.y, L.max); eq(b.m.g.sel, -1);
    b.m.choose(11); eq(b.m.g.sel, 11);
    b.m.toggle(0); eq(b.m.g.open, L.chip || (L.fold && L.rules[0].full.length > 1) ? 0 : -1);
  });
  function r44(L) { L.rows.forEach((r) => assert.ok(r.h >= 44)); }
});
console.log(`${n} 项全过`);
