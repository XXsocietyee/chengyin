'use strict';
// node chengyinhub-xcx/tests/playrun/m5-0/machine.test.js
const assert = require('assert');
const { Machine, T } = require('../../../pages/playrun/components/q-shell/machine.js');
const { KITS, clone, whole, run, check } = require('./kits.js');
let n = 0; const t = (name, f) => { f(); n += 1; console.log('✓ ' + name); };
const eq = assert.deepStrictEqual, acts = (f) => f.filter((x) => x.t === 'act' && x.type === 'kitaction').map((x) => x.payload), has = (f, k) => f.filter((x) => x.t === k).length;

/** 一局：装好题、进场演完、清掉前面的动静。o.step：掷骰的局，逐项判 */
function rig(name, opt) {
  const o = opt || {}, q = KITS[name], m = Machine(), s = { m, now: 1000, kit: Object.assign(clone(q.kit), o.kit), st: { run: o.run || run(), stop: o.stop == null ? 3 : o.stop }, bad: 0, sent: [], posts: [], fx: [] };
  s.p = () => Object.assign({ kit: s.kit, look: o.look || q.look, hintOn: true, checkFail: s.bad }, o.step ? { run: s.st.run, stop: s.st.stop } : {}, o.extra);
  s.pull = () => { const f = m.drain(); s.fx.push(...f); s.sent.push(...acts(f)); s.posts.push(...f.filter((x) => x.t === 'act' && x.type !== 'hint').map((x) => ({ type: x.type, payload: x.payload }))); return f; };
  s.go = (ms) => { const end = s.now + ms, got = []; for (;;) { const d = m.due(); if (!d || d > end) break; s.now = Math.max(s.now, d); m.tick(s.now); got.push(...s.pull()); if (m.due() === d && d <= s.now) break; } s.now = end; m.tick(end); return got.concat(s.pull()); };
  s.push = () => { m.update(s.p(), s.now); return s.pull(); };
  s.set = (kit) => { s.kit = kit; return s.push(); };
  s.last = () => s.posts[s.posts.length - 1];
  /** 服务器回来：判最近（或指定）发的那一次 */
  s.judge = (post) => { const p = post || s.last(); if (p.type === 'check') { s.st = check(s.st, p.payload.payload, q.answer); return s.push(); } return s.set(whole(name, s.kit, p.type === 'side' ? p.payload : p.payload.detail)); };
  s.fail = () => { if (s.last() && s.last().type === 'check') { s.bad += 1; return s.push(); } return s.set(Object.assign({}, s.kit, { failureSeq: s.kit.failureSeq + 1 })); };
  s.ans = (a) => { const r = m.answer(a, s.now); s.pull(); return r; };
  s.v = () => m.view(); s.steps = () => s.posts.filter((x) => x.type === 'check').map((x) => x.payload.payload);
  m.open(s.p(), s.now); if (!o.stay) { m.entered(s.now + 900); s.now += 900; s.pull(); }
  return s;
}

t('打开 → 进场 → play → judging → 错 → 能动 → 对 → 读回复 → 继续 → done', () => {
  const s = rig('choice', { stay: true }); eq(s.v().ph, 'enter'); eq(s.ans(KITS.choice.wrong), false);
  s.m.entered(s.now); eq([s.v().phase, s.v().idle], ['play', true]);
  s.ans(KITS.choice.wrong); eq(s.v().phase, 'judging'); s.go(200); eq(s.v().wait, false); s.go(250); eq(s.v().wait, true);
  s.judge(); eq([s.v().phase, s.v().receipt.seq, s.v().msg], ['wrong', 1, '']);
  s.m.settle({ seq: 1 }, s.now); eq([s.v().phase, s.v().msg, s.v().bad], ['play', '对岸的灯还亮着。', true]);
  s.ans(KITS.choice.right); eq(s.v().msg, ''); s.judge(); eq([s.v().phase, s.v().ph], ['right', 'right']);
  s.m.settle({ seq: 2, image: 'x.png', at: { x: 1, y: 2, w: 3, h: 4 } }, s.now); eq([s.v().ph, s.v().reply], ['read', KITS.choice.ok]);
  s.m.next(s.now); const d = s.pull().find((x) => x.t === 'done').detail; eq(d, { kind: 'choice', first: false, text: KITS.choice.ok, image: 'x.png' });
  eq([s.v().ph, s.v().open], ['fly', true]); s.go(T.fly); eq([s.v().ph, s.v().open], ['done', false]);
});
t('一次答对又没看提示才算 first', () => {
  for (const [extra, want] of [[{}, true], [{ hints: ['有人告诉过她吗。'] }, false]]) { const s = rig('choice', { extra }); s.ans(KITS.choice.right); s.judge(); s.m.settle({ seq: 1 }, s.now); eq(s.pull().find((x) => x.t === 'pet').first, want); s.m.next(s.now); eq(s.pull().find((x) => x.t === 'done').detail.first, want); }
});
t('同一次作答只发一次', () => {
  for (const k of ['choice', 'choice-dot', 'image', 'spell', 'hangman', 'order']) { const s = rig(k); for (let i = 0; i < 5; i++) { s.ans(KITS[k].right); s.go(50); } eq(s.sent.length, 1, k); s.judge(); s.ans(KITS[k].right); eq(s.sent.length, 1, k); }
});
t('同值重复给、只改无关字段，都不重演', () => {
  const s = rig('choice'), d0 = s.v().data; s.ans(KITS.choice.wrong); s.judge(); s.m.settle({ seq: 1 }, s.now); s.pull(); const before = JSON.stringify(s.v());
  for (let i = 0; i < 3; i++) eq(s.set(clone(s.kit)), []); s.set({ ...s.kit, playing: true, version: 99 });
  eq(JSON.stringify(s.v()), before); assert.strictEqual(s.v().data, d0);
});
t('数组按路径更新变成 {0:…} 也不算换题', () => { const s = rig('choice'); s.set({ ...s.kit, options: Object.assign({}, s.kit.options) }); eq(s.v().ph, 'play'); eq(s.fx.filter((x) => x.t === 'pet').length, 0); });
t('断网：回到能动、作答还在，再交逐字节一样', () => {
  for (const k of ['choice', 'image', 'spell', 'hangman', 'order']) { const s = rig(k); s.ans(KITS[k].right); s.fail(); eq([s.v().phase, s.v().off], ['off', true], k); s.ans(clone(KITS[k].right)); s.fail(); assert.ok(s.m.retry(s.now)); s.pull(); eq(s.sent.length, 3); eq(new Set(s.sent.map((x) => JSON.stringify(x))).size, 1, k); s.judge(); eq(s.v().phase, 'right', k); }
});
t('不是我们在等的失败不理', () => { const s = rig('choice'), r = s.v().receipt; s.fail(); eq([s.v().ph, s.v().receipt.fail], ['play', r.fail]); });
t('等过 8 秒回到能动；迟到的结果照样认', () => {
  const s = rig('choice'); s.ans(KITS.choice.right); s.go(7900); eq(s.v().phase, 'judging'); s.go(200); eq(s.v().phase, 'off'); s.judge(); eq(s.v().phase, 'right');
});
t('冷却中不能交，到点才发；关掉再开也算数', () => {
  const s = rig('choice', { kit: { mistakeCooldownSec: 5 } }); s.ans(KITS.choice.wrong); s.judge(); s.go(1500); s.m.settle({ seq: 1 }, s.now); s.ans(KITS.choice.right); eq(s.sent.length, 1); eq([s.v().phase, s.v().wait], ['judging', true]); s.go(3400); eq(s.sent.length, 1); s.go(200); eq(s.sent.length, 2);
  const r = rig('choice', { kit: { mistakeCooldownSec: 5 } }); r.ans(KITS.choice.wrong); r.judge(); r.m.close(r.now); r.m.open(r.p(), r.now); r.m.entered(r.now); r.pull(); r.ans(KITS.choice.right); eq(r.sent.length, 1); r.go(5100); eq(r.sent.length, 2);
});
t('能动又没按着才数五秒', () => { const s = rig('choice'); eq(s.v().idle, true); s.m.busy(true, s.now); eq(s.v().idle, false); s.m.busy(false, s.now); s.ans(KITS.choice.right); eq(s.v().idle, false); });
t('关掉再开：作答和话清空，seq 不重演旧的', () => {
  const s = rig('choice'); s.ans(KITS.choice.wrong); s.judge(); s.m.settle({ seq: 1 }, s.now); s.m.close(s.now); eq(s.v().open, false); s.m.open(s.p(), s.now); s.m.entered(s.now); eq([s.v().ph, s.v().msg, s.v().receipt.seq], ['play', '', 1]); s.pull(); s.ans(KITS.choice.right); s.judge(); s.m.settle({ seq: 2 }, s.now); s.m.next(s.now); eq(s.pull().find((x) => x.t === 'done').detail.first, false);
});
t('换题重新进场', () => { const s = rig('choice'); s.ans(KITS.choice.right); s.set({ ...clone(KITS.order.kit), sessionId: 's2' }); eq([s.v().ph, s.v().kind], ['enter', 'order']); });
t('主题换了，选择题跟着换样子', () => { const s = rig('choice'); s.m.update({ kit: s.kit, look: 'survival' }, s.now); eq(s.v().kind, 'choice-dot'); });
t('重进已答对的题直接是完成的样子', () => {
  const s = rig('order', { stay: true, kit: { passed: true, attempts: 1, lastOrder: ['a1', 'a2', 'a3', 'a4'], feedback: KITS.order.ok } }); eq([s.v().ph, s.v().phase, has(s.pull(), 'skip')], ['right', 'right', 1]); s.go(1600); eq([s.v().ph, s.v().reply], ['read', KITS.order.ok]); s.m.next(s.now); eq(s.pull().find((x) => x.t === 'done').detail.first, true);
});
t('反馈那句话比判定晚到也接得上', () => { const s = rig('choice'); s.ans(KITS.choice.wrong); s.set({ ...s.kit, attempts: 1 }); s.set({ ...s.kit, feedback: '晚到的。' }); s.m.settle({ seq: 1 }, s.now); eq(s.v().msg, '晚到的。'); });
t('机会用完：说完那句话就收，不再让答', () => { const s = rig('choice'); s.ans(KITS.choice.wrong); s.set({ ...s.kit, attempts: 1, finished: true, feedback: '到此为止。' }); s.m.settle({ seq: 1 }, s.now); eq([s.v().ph, s.v().reply], ['read', '到此为止。']); eq(s.ans(KITS.choice.right), false); eq(s.fx.filter((x) => x.m === 'good').length, 0); });
t('现有接口没有逐项判：靠 attempts、passed、version 也认得出对错', () => {
  let s = rig('order'); s.ans(KITS.order.wrong); s.set({ ...s.kit, attempts: 1, version: 2, feedback: '不对' }); eq([s.v().phase, s.v().receipt.wrong], ['wrong', null]);
  s = rig('hangman'); s.ans(KITS.hangman.wrong); s.set({ ...s.kit, version: 2, wrongFeedback: '船从哪儿开？' }); eq(s.v().phase, 'wrong'); s.m.settle({ seq: s.v().receipt.seq }, s.now); s.ans(KITS.hangman.right); s.set({ ...s.kit, version: 3, solved: true, feedback: '渡口。' }); eq(s.v().phase, 'right');
  s = rig('choice'); s.ans(KITS.choice.right); s.set({ ...s.kit, passed: true, feedback: '对' }); eq([s.v().phase, s.v().receipt.seq], ['right', 1]);
});
t('中间答案：不算错，话照说', () => { const s = rig('spell'); s.ans(KITS.spell.wrong); s.set({ ...s.kit, version: 2, keepGoing: true, feedback: '差一点。' }); eq([s.v().phase, s.v().msg, s.v().bad, s.v().first], ['play', '差一点。', false, true]); });
t('题组件一直没说演完，外壳自己收', () => { const s = rig('choice'); s.ans(KITS.choice.wrong); s.judge(); s.go(T.wrongMax); eq(s.v().ph, 'play'); s.ans(KITS.choice.right); s.judge(); s.go(T.rightMax); eq(s.v().ph, 'read'); });

const pair = (a, b) => ({ pairs: [[a, b]] }), P = (a, b) => ({ pair: [a, b] });
const ALL = [['l1', 'r1'], ['l2', 'r2'], ['l3', 'r3'], ['l4', 'r4']];
t('连线一对一对走完整局：一次一个、后来的排队、不出反馈和「继续」，最后整份只补交一次', () => {
  const s = rig('match', { step: true }); s.ans(pair('l1', 'r1')); s.ans(pair('l2', 'r2')); s.ans(pair('l1', 'r1')); s.ans(pair('l3', 'r3')); eq(s.posts, [{ type: 'check', payload: { stop: 3, payload: P('l1', 'r1') } }]);
  s.judge(); eq([s.v().phase, s.v().msg, s.v().receipt.ok, s.v().receipt.all, s.v().receipt.seq], ['judging', '', true, false, 1]); eq(s.v().data.done.pairs, [['l1', 'r1']]);
  s.judge(); s.judge(); eq(s.v().phase, 'play'); s.ans({ pairs: ALL }); eq(s.steps(), ALL.map((x) => P(x[0], x[1])));
  s.judge(); eq([s.v().phase, s.v().receipt.all, s.v().ready], ['right', true, false]); eq(s.last(), { type: 'kitaction', payload: { type: 'match', action: 'submit', detail: { pairs: ALL } } });
  s.m.settle({ seq: 4 }, s.now); eq([s.v().ph, s.m.next(s.now)], ['read', false]); s.push(); s.judge(); eq([s.v().ready, s.v().reply], [true, KITS.match.ok]); s.go(60000); eq(s.sent.length, 1); s.m.next(s.now); eq(s.pull().find((x) => x.t === 'done').detail.first, true);
});
t('连线：前一对错了，排着的照发', () => {
  const s = rig('match', { step: true }); s.ans(pair('l1', 'r2')); s.ans(pair('l3', 'r3')); s.judge(); eq([s.v().receipt.ok, s.v().receipt.wrong], [false, ['l1']]); eq(s.steps()[1], P('l3', 'r3')); s.m.settle({ seq: 1 }, s.now); s.judge(); eq(s.v().phase, 'play'); s.ans(pair('l1', 'r1')); eq(s.steps()[2], P('l1', 'r1'));
});
t('连线：回应丢了先原样再问，不多扣；排着的等它', () => {
  const s = rig('match', { step: true }); s.ans(pair('l1', 'r2')); const lost = s.last(); s.fail(); eq(s.v().phase, 'off'); s.ans(pair('l2', 'r2')); eq(JSON.stringify(s.last()), JSON.stringify(lost)); eq(s.posts.length, 2);
  s.judge(); eq(s.v().wrongs, 1); eq(s.steps()[2], P('l2', 'r2')); s.judge(); eq([s.v().phase, s.st.run.judges[3].seq], ['play', 2]);
});
t('连线：没开掷骰就全碰住再交', () => { const s = rig('match'); eq(s.ans(pair('l1', 'r1')), false); s.ans({ pairs: [['l1', 'r1'], ['l2', 'r2'], ['l3', 'r4'], ['l4', 'r3']] }); eq(s.posts.length, 1); s.judge(); eq([s.v().phase, s.v().receipt.wrong], ['wrong', null]); });
t('三类分类一轮一轮走完整局，整份只补交一次', () => {
  const s = rig('sorting', { step: true }), R = ['i3', 'i1', 'i4', 'i2']; s.ans({ bin: 'b1', rows: R, in: ['i1'] }); eq(s.steps()[0], { cat: 'b1', rows: R, in: ['i1'] }); eq(s.ans({ bin: 'b1', rows: R, in: ['i1'] }), false); s.judge(); eq([s.v().phase, s.v().receipt.wrong], ['wrong', ['i3']]);
  s.m.settle({ seq: 1 }, s.now); s.ans({ bin: 'b1', rows: R, in: ['i3', 'i1'] }); s.judge(); eq([s.v().phase, s.v().msg, s.v().data.done.placement], ['play', '', { i3: 'b1', i1: 'b1' }]);
  s.ans({ bin: 'b2', rows: ['i4', 'i2'], in: ['i2'] }); s.judge(); eq([s.v().phase, s.v().wrongs], ['right', 1]); eq(s.sent, [{ type: 'classify', action: 'submit', detail: { placement: { i1: 'b1', i2: 'b2', i3: 'b1', i4: 'b3' } } }]); s.go(3000); eq(s.sent.length, 1); s.judge(); s.m.settle({ seq: 3 }, s.now); s.m.next(s.now); eq(s.pull().find((x) => x.t === 'done').detail.first, false);
});
t('排序、选字也逐项判：断缝和错格说得出，答对才有大词', () => {
  let s = rig('order', { step: true }); s.ans(KITS.order.wrong); s.judge(); eq(s.v().receipt.wrong.length > 0, true); eq(s.v().data.word, ''); s.m.settle({ seq: 1 }, s.now); s.ans(KITS.order.right); s.st.run = { ...s.st.run, words: [{ stop: 3, text: '末班船' }] }; s.judge(); eq([s.v().phase, s.v().data.word], ['right', '末班船']); eq(s.sent[0].detail, KITS.order.right);
  s = rig('spell', { step: true }); s.ans(KITS.spell.wrong); eq(s.steps()[0], { text: '渡头' }); s.judge(); eq(s.v().receipt.wrong, ['1']); s.m.settle({ seq: 1 }, s.now); s.ans(KITS.spell.right); s.judge(); eq(s.sent[0].detail, { mode: 'type', input: '渡口' });
});
t('回应丢了又改了作答：先把旧的问清楚再问新的，旧的错不拿来演', () => {
  const s = rig('order', { step: true }); s.ans(KITS.order.wrong); s.go(8100); eq(s.v().phase, 'off'); s.ans(KITS.order.right); eq(s.steps()[1], KITS.order.wrong); s.judge(); eq([s.v().phase, s.v().receipt.seq], ['judging', 0]); eq(s.steps()[2], KITS.order.right); s.judge(); eq([s.v().phase, s.v().receipt.seq, s.v().first], ['right', 2, false]);
  const r = rig('order', { step: true }); r.ans(KITS.order.right); r.fail(); r.ans(KITS.order.right); eq(r.posts.length, 2); eq(JSON.stringify(r.posts[0]), JSON.stringify(r.posts[1])); r.judge(); eq(r.v().phase, 'right');
});
t('整份补交没交上：题照样是对的，悄悄再交，逐字节一样，「继续」等它', () => {
  const s = rig('order', { step: true }); s.ans(KITS.order.right); s.judge(); s.m.settle({ seq: 1 }, s.now); s.fail(); eq([s.v().ph, s.v().off, s.v().ready], ['read', false, false]); s.go(1600); eq(s.sent.length, 2); s.go(8100); s.go(3100); eq(s.sent.length, 3); eq(new Set(s.sent.map((x) => JSON.stringify(x))).size, 1); s.judge(); eq(s.v().ready, true); s.go(60000); eq(s.sent.length, 3); eq(s.v().receipt.fail, 0);
});
t('重进：已判对还没补交的，直接是完成的样子并且补交；判了一半的照进度摆', () => {
  let s = rig('order', { step: true }); s.ans(KITS.order.right); s.judge(); const r2 = s.st.run; s = rig('order', { step: true, run: r2, stay: true }); s.pull(); eq([s.v().ph, s.v().instant, s.sent.length], ['right', true, 1]); s.judge(); s.go(1600); eq([s.v().ph, s.v().ready], ['read', true]); s.go(30000); eq(s.sent.length, 1);
  s = rig('order', { step: true, run: r2, stay: true, kit: { passed: true, attempts: 1 } }); s.pull(); eq(s.posts.length, 0);
  let m = rig('match', { step: true }); m.ans(pair('l1', 'r2')); m.judge(); m.m.settle({ seq: 1 }, m.now); m.ans(pair('l1', 'r1')); m.judge(); m = rig('match', { step: true, run: m.st.run }); eq([m.v().ph, m.v().data.done.pairs, m.v().first], ['play', [['l1', 'r1']], false]); eq(m.v().receipt.seq, 2);
});
t('逐项判不进冷却', () => { const s = rig('order', { step: true, kit: { mistakeCooldownSec: 8 } }); s.ans(KITS.order.wrong); s.judge(); s.m.settle({ seq: 1 }, s.now); s.ans(KITS.order.right); eq(s.steps().length, 2); });
t('支线 stop=0：逐项判走 check，整份走 side，不发 kitaction', () => {
  const s = rig('order', { step: true, stop: 0 }); s.ans(KITS.order.right); eq(s.last().payload.stop, 0); s.judge(); eq(s.last(), { type: 'side', payload: KITS.order.right }); eq(s.sent.length, 0); s.judge(); eq(s.v().ready, true);
  const c = rig('choice', { step: true, stop: 0 }); c.ans(KITS.choice.right); eq(c.last(), { type: 'side', payload: { mode: 'pick', index: 2, optionId: 'o3' } });
});
t('别的站的进度不串', () => { const s = rig('order', { step: true }); s.ans(KITS.order.wrong); s.st.run = { ...s.st.run, judges: { 1: { stop: 1, kind: 'order', seq: 9, result: 'solved', bad: [], done: { order: ['a1'] } } } }; s.push(); eq(s.v().phase, 'judging'); });
t('剧情选择：走到下一步不关不重来，走到结局才完', () => {
  const s = rig('story'); s.ans({ index: 0 }); eq(s.sent[0], { type: 'branch', action: 'choose', detail: { index: 0, optionId: 'o1' } });
  s.set({ ...s.kit, version: 2, stepId: 's2', title: '桥头', options: [{ id: 'x', t: '等' }, { id: 'y', t: '走' }] }); eq([s.v().phase, s.v().data.stepId, s.v().receipt.ok, s.v().receipt.all], ['play', 's2', true, false]);
  s.ans({ index: 1 }); s.set({ ...s.kit, version: 3, stepId: 'e1', ended: true, title: '结局 · 她自己来拿', body: '你没有锁门。', options: [] }); eq([s.v().phase, s.v().receipt.all], ['right', true]);
  const said = [{ text: '等' }]; s.m.settle({ seq: s.v().receipt.seq, said }, s.now); eq([s.v().ph, s.v().reply], ['read', '结局 · 她自己来拿\n你没有锁门。']); s.m.next(s.now); eq(s.pull().find((x) => x.t === 'done').detail.said, said);
});
t('支线那道题走同一个外壳（样子照后端合同 samples.json）', () => {
  const { sideKit: kitOf } = require('../../../pages/playrun/components/q-shell/contract.js'), sideKit = (side) => kitOf({ side });
  const side = { title: '纸条上的规矩', tries: 0, done: false, reply: null, question: { kind: 'story', kit: 'branch', config: { enabled: true, steps: [{ id: 's1', title: '纸条上的规矩', body: '第三样叫墨点盖住了。', terminal: false, options: [{ id: 'a', label: '写上名字' }, { id: 'b', label: '蹲下来问' }] }] } } };
  const m = Machine(); m.open({ kit: sideKit(side), stop: 0, look: 'paper', reduced: true }, 0); eq([m.view().kind, m.view().data.body, m.view().data.options[1].label], ['story', '第三样叫墨点盖住了。', '蹲下来问']);
  m.answer({ index: 1 }, 1); eq(m.drain().find((x) => x.type === 'side').payload, { index: 1, optionId: 'b' }); m.update({ kit: sideKit({ ...side, tries: 1, done: true, reply: '它把头搁在你脚上。' }), look: 'paper' }, 2); eq([m.view().phase, m.view().receipt.all], ['right', true]); m.settle({ seq: 1 }, 3); eq(m.view().reply, '它把头搁在你脚上。');
  eq(sideKit({ question: null }), null); const pick = sideKit({ tries: 0, question: { kind: 'choice', kit: 'qa', config: { mode: 'PICK', title: '哪一样？', options: [{ id: 'a', label: '甲' }, { id: 'b', label: '乙' }] } } }); const c = Machine(); assert.ok(c.open({ kit: pick, look: 'paper' }, 0)); eq(c.view().kind, 'choice'); eq(c.view().data.options.map((o) => o.label), ['甲', '乙']);
});
t('先当成没交上、答对才到：马上摆成答对，不停在选项上', () => {
  const s = rig('choice'); s.ans(KITS.choice.right); s.go(T.giveup + 10); eq(s.v().ph, 'off'); s.fx.length = 0;
  s.judge(s.posts[0]); eq(s.v().ph, 'right'); eq(has(s.fx, 'redo'), 1); s.go(T.instant + 10); eq([s.v().ph, s.v().reply], ['read', KITS.choice.ok]);
  const n = rig('choice'); n.ans(KITS.choice.right); n.judge(); eq(has(n.fx, 'skip'), 0);
});
t('没交上再交一次：竹简、排序接不住，外壳重开它或者马上说话，不干等', () => {
  const off = (k) => { const s = rig(k); s.ans(KITS[k].wrong); s.go(T.giveup + 10); eq(s.v().ph, 'off'); s.fx.length = 0; s.m.retry(s.now); s.fx.push(...s.pull()); return s; };
  let s = off('choice'); s.judge(s.posts[s.posts.length - 1]); eq([s.v().ph, has(s.fx, 'redo')], ['wrong', 1]); s.go(T.loose + 10); eq([s.v().ph, s.v().msg], ['play', KITS.choice.no]);
  s = off('order'); s.judge(s.posts[s.posts.length - 1]); eq([s.v().ph, has(s.fx, 'redo')], ['wrong', 0]); s.go(T.loose + 10); eq(s.v().ph, 'play');
  s = rig('order'); s.ans(KITS.order.wrong); s.judge(); s.go(T.loose + 10); eq(s.v().ph, 'wrong');      // 平常答错还是等它演完
});
t('减弱动态：不演进场', () => { const s = rig('choice', { stay: true, extra: { reduced: true } }); eq(s.v().ph, 'play'); });
t('答案不出现在状态里', () => { const s = rig('choice', { kit: { answerText: '暗号', answerId: 'o3' } }); s.ans(KITS.choice.wrong); s.go(1000); assert.ok(!/暗号|answerId/.test(JSON.stringify(s.v()))); eq(s.v().receipt.answer, ''); });
t('逐字猜词断网后重交，判错了就说错，不说没交上（服务器的失败数会归零）', () => {
  const s = rig('hangman'); s.ans(KITS.hangman.wrong); s.fail(); eq(s.v().phase, 'off'); assert.ok(s.m.retry(s.now)); s.pull(); const sent = s.sent.length;
  s.set({ ...s.kit, version: 2, failureSeq: 0, wrongFeedback: '船从哪儿开？' }); eq([s.v().phase, s.v().off], ['wrong', false]); s.go(20000); eq(s.sent.length, sent);
});
console.log(n + ' 项全过');
