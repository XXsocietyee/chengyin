'use strict';
// node chengyinhub-xcx/tests/playrun/m5-0/machine.test.js
const assert = require('assert');
const { Machine, T } = require('../../../pages/playrun/components/q-shell/machine.js');
const { judge } = require('../m5/fake-judge.js');
const { KITS, clone, after } = require('./kits.js');
let n = 0; const t = (name, f) => { f(); n += 1; console.log('✓ ' + name); };
const eq = assert.deepStrictEqual, acts = (f) => f.filter((x) => x.t === 'act' && x.type === 'kitaction').map((x) => x.payload), has = (f, k) => f.filter((x) => x.t === k).length;

/** 一局：装好题、进场演完、清掉前面的动静 */
function rig(name, opt) {
  const o = opt || {}, q = KITS[name], m = Machine(), s = { m, now: 1000, kit: Object.assign(clone(q.kit), o.kit), sent: [], fx: [] };
  s.p = () => Object.assign({ kit: s.kit, look: o.look || q.look, hintOn: true }, o.extra);
  s.pull = () => { const f = m.drain(); s.fx.push(...f); s.sent.push(...acts(f)); return f; };
  s.go = (ms) => { const end = s.now + ms, got = []; for (;;) { const d = m.due(); if (!d || d > end) break; s.now = Math.max(s.now, d); m.tick(s.now); got.push(...s.pull()); if (m.due() === d && d <= s.now) break; } s.now = end; m.tick(end); return got.concat(s.pull()); };
  s.set = (kit) => { s.kit = kit; m.update(s.p(), s.now); return s.pull(); };
  s.judge = () => { const p = s.sent[s.sent.length - 1], k = judge(s.kit, p.detail, q.key), ok = k.judged.ok; return s.set(after(name, k, ok)); };
  s.fail = () => s.set(Object.assign({}, s.kit, { failureSeq: s.kit.failureSeq + 1 }));
  s.ans = (a) => { const r = m.answer(a, s.now); s.pull(); return r; };
  s.v = () => m.view();
  m.open(s.p(), s.now); if (!o.stay) { m.entered(s.now + 900); s.now += 900; s.pull(); }
  return s;
}

t('打开 → 进场 → play → judging → 错 → 能动 → 对 → 读回复 → 继续 → done', () => {
  const s = rig('choice', { stay: true }); eq(s.v().ph, 'enter'); eq(s.ans(KITS.choice.wrong), false);
  s.m.entered(s.now); eq(has(s.pull(), 'demo'), 1); eq(s.v().phase, 'play');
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
t('五秒没动再示范，手按着不示范，示范不发作答', () => {
  const s = rig('choice'); s.m.touch(s.now); eq(has(s.go(4900), 'demo'), 0); eq(has(s.go(200), 'demo'), 1); s.m.busy(true, s.now); eq(has(s.go(20000), 'demo'), 0); s.m.busy(false, s.now); eq(has(s.go(5000), 'demo'), 1); eq(s.sent.length, 0);
});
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

const pair = (a, b) => ({ pairs: [[a, b]] });
t('连线一对一对走完整局：一次一个、后来的排队、不出反馈和「继续」', () => {
  const s = rig('match'); s.ans(pair('l1', 'r1')); s.ans(pair('l2', 'r2')); s.ans(pair('l1', 'r1')); s.ans(pair('l3', 'r3')); eq(s.sent.map((x) => x.detail), [{ pairs: [['l1', 'r1']], step: 'l1' }]);
  s.judge(); eq([s.v().phase, s.v().ph, s.v().msg, s.v().receipt.ok, s.v().receipt.all, s.v().receipt.seq], ['judging', 'judging', '', true, false, 1]);
  eq(s.sent[1].detail, { pairs: [['l1', 'r1'], ['l2', 'r2']], step: 'l2' }); s.judge(); eq(s.sent[2].detail, { pairs: [['l1', 'r1'], ['l2', 'r2'], ['l3', 'r3']], step: 'l3' });
  s.judge(); eq(s.v().phase, 'play'); s.ans({ pairs: [['l1', 'r1'], ['l2', 'r2'], ['l3', 'r3'], ['l4', 'r4']] }); eq(s.sent[3].detail, { pairs: [['l1', 'r1'], ['l2', 'r2'], ['l3', 'r3'], ['l4', 'r4']] });
  s.judge(); eq([s.v().phase, s.v().receipt.all], ['right', true]); eq(s.sent.length, 4); s.m.settle({ seq: 4 }, s.now); s.m.next(s.now); eq(s.pull().find((x) => x.t === 'done').detail.first, true);
});
t('连线：前一对错了，排着的照发，载荷里没有错的那对', () => {
  const s = rig('match'); s.ans(pair('l1', 'r2')); s.ans(pair('l3', 'r3')); s.judge(); eq([s.v().receipt.ok, s.v().receipt.wrong], [false, ['l1']]); eq(s.sent[1].detail, { pairs: [['l3', 'r3']], step: 'l3' });
  s.m.settle({ seq: 1 }, s.now); eq(s.v().msg, KITS.match.no); s.judge(); eq(s.v().phase, 'play'); s.ans(pair('l1', 'r1')); eq(s.sent[2].detail.pairs, [['l3', 'r3'], ['l1', 'r1']]);
});
t('连线：最后一对是排队发出去的，也是整份、不带 step', () => { const s = rig('match'); ['1', '2', '3', '4'].forEach((i) => s.ans(pair('l' + i, 'r' + i))); s.judge(); s.judge(); s.judge(); eq('step' in s.sent[3].detail, false); s.judge(); eq(s.v().phase, 'right'); });
t('连线：断网时排着的不偷偷发，再交逐字节一样', () => { const s = rig('match'); s.ans(pair('l1', 'r1')); s.ans(pair('l2', 'r2')); s.fail(); eq([s.v().phase, s.sent.length], ['off', 1]); s.m.retry(s.now); s.pull(); eq(JSON.stringify(s.sent[1]), JSON.stringify(s.sent[0])); s.judge(); eq([s.v().phase, s.sent.length], ['play', 2]); });
t('连线：没开逐项判就全碰住再交', () => { const s = rig('match', { kit: { stepJudge: false } }); eq(s.ans(pair('l1', 'r1')), false); s.ans({ pairs: [['l1', 'r1'], ['l2', 'r2'], ['l3', 'r4'], ['l4', 'r3']] }); eq(s.sent.length, 1); s.set({ ...s.kit, attempts: 1, version: 2 }); eq([s.v().phase, s.v().receipt.wrong], ['wrong', null]); });
t('三类分类一类一类走完整局', () => {
  const s = rig('sorting'); s.ans({ placement: { i1: 'b1' }, bin: 'b1' }); eq(s.sent[0].detail, { placement: { i1: 'b1' }, step: 'b1' }); eq(s.ans({ placement: { i1: 'b1' }, bin: 'b1' }), false); s.judge(); eq([s.v().phase, s.v().receipt.wrong], ['wrong', ['i3']]);
  s.m.settle({ seq: 1 }, s.now); s.ans({ placement: { i1: 'b1', i3: 'b1' }, bin: 'b1' }); s.judge(); eq([s.v().phase, s.v().ph, s.v().msg], ['play', 'play', '']);
  s.ans({ placement: { i1: 'b1', i3: 'b1', i2: 'b2' }, bin: 'b2' }); s.judge(); eq(s.v().phase, 'play'); s.ans({ placement: { i1: 'b1', i3: 'b1', i2: 'b2', i4: 'b3' } }); eq('step' in s.sent[3].detail, false); s.judge(); eq([s.v().phase, s.v().wrongs], ['right', 1]);
});
t('剧情选择：走到下一步不关不重来，走到结局才完', () => {
  const s = rig('story'); s.ans({ index: 0 }); eq(s.sent[0], { type: 'branch', action: 'choose', detail: { index: 0, optionId: 'o1' } });
  s.set({ ...s.kit, version: 2, stepId: 's2', title: '桥头', options: [{ id: 'x', t: '等' }, { id: 'y', t: '走' }] }); eq([s.v().phase, s.v().data.stepId, s.v().receipt.ok, s.v().receipt.all], ['play', 's2', true, false]);
  s.ans({ index: 1 }); s.set({ ...s.kit, version: 3, stepId: 'e1', ended: true, title: '结局 · 她自己来拿', body: '你没有锁门。', options: [] }); eq([s.v().phase, s.v().receipt.all], ['right', true]);
  const said = [{ text: '等' }]; s.m.settle({ seq: s.v().receipt.seq, said }, s.now); eq([s.v().ph, s.v().reply], ['read', '结局 · 她自己来拿\n你没有锁门。']); s.m.next(s.now); eq(s.pull().find((x) => x.t === 'done').detail.said, said);
});
t('支线那道题走同一个外壳（样子照后端合同 samples.json）', () => {
  const { sideKit } = require('../../../pages/playrun/components/q-shell/side.js'), { pickPlayKit } = require('../../../pages/play/utils/playkit-view.js');
  const side = { title: '纸条上的规矩', tries: 0, done: false, reply: null, question: { kind: 'story', kit: 'branch', config: { title: '纸条上的规矩', start: 's1', steps: { s1: { text: '第三样叫墨点盖住了。', options: [{ id: 'a', text: '写上名字' }, { id: 'b', text: '蹲下来问' }] } } } } };
  const m = Machine(); m.open({ kit: sideKit(side), look: 'paper', reduced: true }, 0); eq([m.view().kind, m.view().data.body, m.view().data.options[1].label], ['story', '第三样叫墨点盖住了。', '蹲下来问']);
  m.answer({ index: 1 }, 1); eq(acts(m.drain())[0].detail, { index: 1, optionId: 'b' }); m.update({ kit: sideKit({ ...side, tries: 1, done: true, reply: '它把头搁在你脚上。' }), look: 'paper' }, 2); eq([m.view().phase, m.view().receipt.all], ['right', true]); m.settle({ seq: 1 }, 3); eq(m.view().reply, '它把头搁在你脚上。');
  eq(sideKit({ question: null }), null); const pick = sideKit({ tries: 0, question: { kind: 'choice', kit: 'qa', config: { mode: 'PICK', title: '哪一样？', options: [{ id: 'a', label: '甲' }, { id: 'b', label: '乙' }] } } }, pickPlayKit); const c = Machine(); assert.ok(c.open({ kit: pick, look: 'paper' }, 0)); eq(c.view().kind, 'choice'); eq(c.view().data.options.map((o) => o.label), ['甲', '乙']);
});
t('减弱动态：不演进场', () => { const s = rig('choice', { stay: true, extra: { reduced: true } }); eq(s.v().ph, 'play'); });
t('答案不出现在状态里', () => { const s = rig('choice', { kit: { answerText: '暗号', answerId: 'o3' } }); s.ans(KITS.choice.wrong); s.go(1000); assert.ok(!/暗号|answerId/.test(JSON.stringify(s.v()))); eq(s.v().receipt.answer, ''); });
console.log(n + ' 项全过');
