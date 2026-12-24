'use strict';
// node chengyinhub-xcx/tests/playrun/shell-b/rules.test.js   限时、次数用完、重新来过、错误码。服务器是合同自带的那一个
const { test } = require('node:test'), A = require('node:assert/strict');
const { open, KIT } = require('./page.js');
const C = require('../../../pages/playrun/components/q-shell/contract.js');
const pair = (a, b) => ({ pairs: [[a, b]] }), GO = { terminal: true, canRetry: true, sessionStatus: 'FAILED' };
const slip = (P) => { P.ans(pair('b', '3')); P.serve(); P.settle(); };

test('限时：题能动了才走，一秒一秒数，到点说「时间到」，不再让答', () => {
  const P = open('pick', { kit: { limitSeconds: 5 }, page: { noEntry: false } });
  A.deepEqual([P.v().ph, P.v().secs], ['enter', 5]); P.go(900); A.equal(P.v().secs, 5);
  P.m.entered(P.now()); P.go(1000); A.equal(P.v().secs, 4); P.go(3900); A.deepEqual([P.v().ph, P.v().secs], ['play', 1]); P.go(100);
  A.deepEqual([P.v().ph, P.v().reply, P.v().secs, P.v().ready], ['read', '时间到', null, false]); A.equal(P.ans({ index: 0 }), false);
  P.push({}, { ...GO, sessionStatus: 'EXPIRED' }); A.deepEqual([P.v().reply, P.v().ready, P.v().btn], ['时间到', true, '重新来过']);
});
test('限时：没有就不出；关掉再开接着走，不重新给满；页面重取以后照新的', () => {
  A.equal(open('pick').v().secs, null);
  const P = open('pick', { kit: { limitSeconds: 60 } }); P.go(20000); P.close(); P.go(5000); P.reopen(); A.equal(P.v().secs, 35); P.push({}, { version: 2, limitSeconds: 30 }); A.equal(P.v().secs, 30); P.push({}, { version: 3 }); P.go(1000); A.equal(P.v().secs, 29);
});
test('限时：到点前已经交出去的，等它回来；对了就是对的，错了演完再说时间到', () => {
  const go = () => { const P = open('pick', { kit: { limitSeconds: 2 } }); P.go(1500); P.ans({ index: 0 }); P.go(1000); A.equal(P.v().ph, 'judging'); return P; };
  let P = go(); P.push({}, { passed: true, attempts: 1, feedback: '对' }); A.equal(P.v().ph, 'right');
  P = go(); P.push({}, { attempts: 1, feedback: '不对' }); A.equal(P.v().ph, 'wrong'); P.settle(); P.go(1); A.deepEqual([P.v().ph, P.v().reply], ['read', '时间到']);
});
test('限时：没收到回应又到了点，后来才知道那次是对的，照样算对', () => {
  const P = open('pick', { kit: { limitSeconds: 10 } }); P.ans({ index: 0 }); P.go(11000); A.equal(P.v().reply, '时间到');
  P.push({}, { passed: true, attempts: 1, feedback: '对' }); P.go(2000); A.deepEqual([P.v().ph, P.v().reply, P.v().btn], ['read', '对', '继续']);
});

test('次数用完：题目让重来就是「重新来过」，不让就是「继续」；话用旧面板的', () => {
  const end = (kit) => { const P = open('pick'); P.ans({ index: 1 }); P.push({}, { attempts: 1, finished: true, feedback: '到此为止。', ...kit }); P.settle(); return P; };
  let P = end({}); A.deepEqual([P.v().reply, P.v().btn, P.v().ready], ['到此为止。', '继续', true]); A.ok(P.next()); A.equal(P.fx.filter((e) => e.t === 'done').length, 1);
  P = end({ terminal: true, sessionStatus: 'FAILED', canRetry: false, retryWho: '这一关由队长重新开始' }); A.deepEqual([P.v().reply, P.v().btn], ['本次玩法未通过\n到此为止。\n这一关由队长重新开始', '继续']);
  P = end(GO); A.deepEqual([P.v().reply, P.v().btn], ['本次玩法未通过\n到此为止。', '重新来过']); A.ok(P.next());
  A.deepEqual(P.of('kitaction').pop(), { type: 'qa', action: 'retry', detail: {} }); A.equal(P.fx.filter((e) => e.t === 'done').length, 0); A.deepEqual([P.v().ready, P.next()], [false, false]);
  P.push({ kit: { ...P.st.kit, version: 2, terminal: false, canRetry: false, finished: false, attempts: 0, feedback: '' } }); A.deepEqual([P.v().ph, P.v().wrongs], ['play', 0]);
});
test('限时到点：服务器还收五秒，「继续」等到七秒才亮；页面取回收了的那份就马上亮', () => {
  const up = () => { const P = open('pick', { kit: { limitSeconds: 2 } }); P.go(2100); A.deepEqual([P.v().reply, P.v().ready], ['时间到', false]); return P; };
  const P = up(); P.go(5500); A.deepEqual([P.v().ready, P.next()], [false, false]); P.go(1700); A.equal(P.v().ready, true);
  const Q = up(); Q.go(1000); Q.push({}, { ...GO, sessionStatus: 'EXPIRED' }); A.equal(Q.v().ready, true); });
test('次数用完：重开没成，按钮回来能再按', () => { const P = open('pick', { kit: { ...GO, finished: true } }); P.go(10); A.equal(P.v().btn, '重新来过'); P.next(); P.go(7000); A.equal(P.v().ready, false); P.go(1100); A.equal(P.v().ready, true); });
test('次数用完：逐项判的看服务器说还剩几次，等页面重取 kit 才定按钮', () => {
  const P = open('match', { limit: 1 }); P.ans(pair('a', '1')); P.serve(); slip(P); A.equal(P.st.run.judges[9004].left, 0);
  A.deepEqual([P.v().ph, P.v().reply, P.v().ready, P.v().redo], ['read', '本次玩法未通过\n这两样对不上。', false, '']); P.push({}, { ...GO, feedback: '再看看。' }); A.deepEqual([P.v().reply, P.v().ready, P.v().btn], ['本次玩法未通过\n这两样对不上。', true, '重新来过']);
  const Q = open('match', { limit: 1 }); slip(Q); Q.go(3000); A.deepEqual([Q.v().ready, Q.v().btn], [true, '继续']);
});
test('掷骰的局不走题目自己的次数', () => {
  const run = (j) => ({ v: 1, enabled: true, stat: { hp: 3 }, judges: j ? { 3: { stop: 3, kind: 'match', done: { pairs: [] }, ...j } } : {} });
  const P = open('match', { run: run(), page: { stop: 3 } }); P.ans(pair('b', '3')); P.push({ run: run({ seq: 1, result: 'wrong', bad: ['b', '3'], left: 0 }) }, { finished: true }); P.settle(); A.deepEqual([P.v().ph, P.v().over, P.v().redo], ['play', false, '']); A.ok(P.ans(pair('b', '2')));
});

test('重新来过：判对的全拿掉，seq 接着数，从头能做完', () => {
  const P = open('match'); P.ans(pair('a', '1')); P.serve(); A.equal(P.v().redo, ''); slip(P); A.equal(P.v().redo, '重新来过'); P.fx.length = 0;
  A.ok(P.again()); A.deepEqual(P.of('check').pop(), { nodeId: '9004', payload: { again: true } }); A.deepEqual([P.v().phase, P.ans(pair('b', '2')), P.again()], ['play', false, false]);
  const seq = P.v().receipt.seq; P.serve(); A.equal(P.st.run.judges[9004].seq, 3); A.deepEqual([P.v().ph, P.v().data.done.pairs, P.v().redo, P.v().receipt.seq], ['play', [], '', seq]); A.equal(P.fx.filter((e) => e.t === 'redo').length, 1);
  [['a', '1'], ['b', '2'], ['c', '3'], ['d', '4']].forEach((x) => { A.ok(P.ans(pair(x[0], x[1]))); P.serve(); }); A.equal(P.v().ph, 'right'); P.settle(); P.push({}, { passed: true, attempts: 1 }); P.next(); A.equal(P.fx.find((e) => e.t === 'done').detail.first, false);
});
test('重新来过：分类也行；一条都没判对时不给这个按钮', () => {
  const P = open('sorting'), R = ['a', 'b', 'c', 'd', 'e']; P.ans({ bin: 'x', rows: R, in: ['a'] }); P.serve(); P.settle(); A.equal(P.v().redo, ''); P.ans({ bin: 'x', rows: R, in: ['a', 'd'] }); P.serve(); P.ans({ bin: 'y', rows: ['b', 'c', 'e'], in: ['c'] }); P.serve(); P.settle(); A.equal(P.v().redo, '重新来过'); P.again(); P.serve(); A.deepEqual(P.v().data.done, { placement: {}, cats: {}, rounds: 0 });
  const Q = open('order'); Q.ans({ order: ['b', 'a', 'c', 'd'] }); Q.serve(); Q.settle(); A.deepEqual([Q.v().ph, Q.v().redo], ['play', '']);
});
test('重新来过：冷却没过，按钮上数秒，到点自己能按；手里这道照样能做，不替玩家重来', () => {
  const P = open('match'); P.ans(pair('a', '1')); P.serve(); slip(P); P.wait = 3; P.again(); A.equal(P.serve().errorCode, 'DR_WAIT');
  A.deepEqual([P.v().ph, P.v().redo, P.v().redoOff, P.v().off], ['play', '3 秒后重试', true, false]); A.equal(P.again(), false); P.go(1000); A.equal(P.v().redo, '2 秒后重试'); P.reopen(); A.equal(P.v().redoOff, true);
  A.ok(P.ans(pair('b', '4'))); P.serve(); P.settle(); P.go(2100); A.deepEqual([P.v().redo, P.v().redoOff], ['重新来过', false]); A.equal(P.of('check').filter((x) => x.payload.again).length, 1); P.wait = 0; A.ok(P.again()); P.serve(); A.deepEqual(P.v().data.done.pairs, []);
});
test('重新来过没送到：回到能做，按钮还在，不当成答错，也不会拦在下一次作答前面', () => { const P = open('match'); P.ans(pair('a', '1')); P.serve(); slip(P); P.again(); P.fail({ code: 520, netFail: true }); A.deepEqual([P.v().ph, P.v().redo, P.v().wrongs], ['play', '重新来过', 1]); P.ans(pair('b', '2')); A.deepEqual(P.of('check').pop().payload, { pair: ['b', '2'] }); });

test('DR_ENDED：收了，不能再重来，关掉再开也一样', () => {
  const P = open('match'); P.ans(pair('a', '1')); P.serve(); slip(P); P.again(); P.fail({ code: 409, errorCode: 'DR_ENDED', msg: '这一局已经结束' });
  A.deepEqual([P.v().ph, P.v().over, P.v().redo, P.again(), P.ans(pair('b', '2'))], ['read', true, '', false, false]); P.reopen(); A.deepEqual([P.v().ph, P.v().over], ['read', true]);
});
test('只有 404、DR_OFF、DR_BAD_REQUEST 退回整份交，别的都不退', () => {
  const at = (res) => { const P = open('order'); P.ans({ order: ['a', 'b', 'c', 'd'] }); P.fail(res); return P; };
  [{ code: 520, httpFail: true, upstreamCode: 404 }, { code: 409, errorCode: 'DR_OFF' }, { code: 400, errorCode: 'DR_BAD_REQUEST' }].forEach((r) => { const P = at(r); A.equal(P.v().data.step, false); A.deepEqual(P.of('kitaction'), [{ type: 'sort', action: 'submit', detail: { order: ['a', 'b', 'c', 'd'] } }]); P.push({}, { attempts: 1 }); P.settle(); P.reopen(); A.equal(P.v().data.step, false); });
  ['DR_LOGIN', 'DR_NOT_YOURS', 'DR_ORDER', 'DR_ENDED', 'DR_WAIT', 'DR_CONFLICT', 'DR_NEED_UPDATE', 'RATE_LIMITED'].forEach((c) => A.equal(at({ code: 404, errorCode: c }).v().data.step, true, c));
  [{ code: 520, netFail: true }, { code: 520, httpFail: true, upstreamCode: 502 }, undefined].forEach((r) => { const P = at(r); A.deepEqual([P.v().data.step, P.v().off], [true, true]); });
  const M = open('match'); M.ans(pair('a', '1')); M.fail({ errorCode: 'DR_OFF' }); A.deepEqual([M.v().ph, M.v().data.step, M.of('kitaction').length, M.fx.filter((e) => e.t === 'redo').length], ['play', false, 0, 1]);   // 一对不够整份，从头摆
});
test('DR_NOT_YOURS、DR_ORDER：说那句话，不算答错，题还能动、能返回', () => {
  [['DR_NOT_YOURS', '找不到这一局'], ['DR_ORDER', '还没轮到这一步']].forEach(([errorCode, msg]) => { const P = open('order'); P.ans({ order: ['a', 'b', 'c', 'd'] }); P.fail({ code: 409, errorCode }); A.deepEqual([P.v().ph, P.v().msg, P.v().wrongs, P.v().off], ['play', msg, 0, false]); P.close(); A.equal(P.v().open, false); });
  A.equal(C.refusal({ errorCode: 'DR_ORDER', msg: '服务器的话' }).text, '服务器的话');
});
test('限流：等一下自己再发，逐字节一样，不当答错', () => {
  const P = open('order'); P.ans({ order: ['a', 'b', 'c', 'd'] }); P.fail({ code: 429, errorCode: 'RATE_LIMITED', msg: '访问过于频繁，请稍候再试', intentNotExecuted: true }); A.deepEqual([P.v().ph, P.v().wait, P.v().off], ['judging', true, false]); P.go(2900); A.equal(P.of('check').length, 1); P.go(200);
  const c = P.of('check'); A.equal(c.length, 2); A.equal(JSON.stringify(c[0]), JSON.stringify(c[1])); P.serve(); A.deepEqual([P.v().ph, P.v().wrongs], ['right', 0]);
});

test('剧情：走到只有一个选项的段，再走到结尾；关掉重开也打得开', () => {
  const S = (stepId, version, n) => ({ type: 'branch', nodeId: 9004, sessionId: 's1', version, title: stepId, body: '灯灭了。', stepId, ended: false, options: KIT.pick.options.slice(0, n) });
  const P = open('pick', { kit: { ...S('s1', 1, 2), mode: '' } }); P.ans({ index: 0 }); P.push({ kit: S('s2', 2, 1) }); P.settle(); A.deepEqual([P.v().ph, P.v().data.options.length], ['play', 1]);
  P.reopen(); A.deepEqual([P.v().open, P.v().kind, P.v().data.stepId], [true, 'story', 's2']); A.ok(P.ans({ index: 0 })); P.push({ kit: { ...S('e', 3, 0), ended: true, title: '结局' } }); A.equal(P.v().ph, 'right'); P.settle(); A.equal(P.v().reply, '结局\n灯灭了。');
});
test('八种题没写题目都用站点题干；写了就用自己的', () => {
  const { KITS } = require('../m5-0/kits.js'), keys = Object.keys(KITS); A.ok(keys.length >= 8);
  keys.forEach((k) => { const q = KITS[k], stem = '船从哪儿开'; A.equal(C.question({ ...q.kit, title: '', prompt: '' }, q.look, { stem }).q, stem, k); A.notEqual(C.question(q.kit, q.look, { stem }).q, stem, k); });
});
