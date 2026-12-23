'use strict';
// node chengyinhub-xcx/tests/playrun/accuse/accuse.test.js   指认接进新外壳：旧组件的规则一条一个，真的外壳、真的 wxml
const { test } = require('node:test'), A = require('node:assert/strict');
const { make, PEOPLE, INTRO, WIN, LOSE, NO } = require('./kit.js');
const { load } = require('../m5-0/load.js'), { world } = require('../m5-0/wx.js');
const C = require('../../../pages/playrun/components/q-shell/contract.js'), L = require('../../../pages/playrun/components/q-shell/layout.js');
const V = require('../../../pages/play/utils/playkit-view.js'), W = require('../../../pages/playrun/components/q-image/who.js');
const { createModel } = require('../../../pages/playrun/components/q-image/engine/model.js'), RUN = require('../../../pages/playrun/components/q-image/engine/run.js');
const SH = 'pages/playrun/components/q-shell', LOOKS = ['stardust', 'paper', 'survival', 'cyber'];

const tick = async (n = 6) => { for (let i = 0; i < n; i++) await null; };
/** 摆一台外壳；题组件用占位的，只看外壳怎么走 */
async function shell(kit, o = {}) {
  let now = 0, Q = []; const put = (ms, fn) => { const x = { at: now + Math.max(0, ms), fn }; Q.push(x); return () => { Q = Q.filter((y) => y !== x); }; };
  const clk = { now: () => now, after: put, frames: () => ({ now: () => now, raf: (f) => put(16, () => f(now)), free() {} }) };
  const P = { got: [], done: [], kit }, env = world({ load: (d) => load(/\/q-(?!shell|clue)[a-z]+$/.test(d) ? SH + '/ph' : d), before(i) { i._qsClock = clk; }, measure: (i, sel, k) => (k === 'rect' ? { left: 0, top: 0, width: 334, height: 120 } : null) });
  const props = () => ({ show: P.show !== false, look: o.look || 'paper', pal: 'default', pet: 'mian', reduced: false, run: null, data: { kit: P.kit, node: '7', from: [] } });
  const s = P.s = env.mount(SH, props(), { act: (e) => P.got.push(e.detail), done: (e) => P.done.push(e.detail), feel() {} });
  Object.assign(P, { put: (k, show) => { P.kit = k; P.show = show; s.setProps(props()); }, see: (c) => env.find(s, (n) => (' ' + (n.at.class || '') + ' ').includes(' ' + c + ' ')), txt: (c) => P.see(c).map((h) => env.text(h.n)).join('|'), tap: (c) => env.tap(s, c), kid: (c) => s.selectComponent(c), sub: () => P.got.filter((x) => x.type === 'kitaction'),
    async go(ms) { const end = now + ms; for (;;) { const x = Q.filter((y) => y.at <= end).sort((a, b) => a.at - b.at)[0]; if (!x) break; Q = Q.filter((y) => y !== x); now = Math.max(now, x.at); x.fn(); await tick(3); } now = end; await tick(); } });
  P.answer = (i) => s.onAnswer({ detail: { answer: { index: i } } });
  await tick(); await P.go(20); return P;
}

test('都有头像走选图；有一张是素材编号、http、空的就走竹简或句号；五六个人选图摆不下，走选择', () => {
  LOOKS.forEach((k) => { const dot = C.DOT_LOOKS.includes(k) ? 'choice-dot' : 'choice'; [2, 3, 4].forEach((n) => A.equal(C.kindOf(make(n), k), 'image')); [5, 6].forEach((n) => A.equal(C.kindOf(make(n), k), dot)); A.equal(C.kindOf(make(3, '', { bad: [1] }), k), dot); });
  ['media-asset:9', 'http://a.b/c.png', '//a.b/c.png', '', null].forEach((avatar) => { const k = make(3); k.suspects[2] = { ...k.suspects[2], avatar }; A.equal(C.kindOf(k, 'paper'), 'choice'); });
  const k = make(3); k.suspects = { ...k.suspects }; A.equal(C.kindOf(k, 'paper'), 'image');   // 按路径更新时数组变成 {0:…}
});
test('一个人、七个人、要追加陈述、开了全队投票的，留旧画面', () => {
  A.equal(C.kindOf(make(1), 'paper'), ''); const k = make(6); k.suspects.push({ id: 'p7', name: '七', avatar: '' }); A.equal(C.kindOf(k, 'paper'), '');
  A.equal(C.kindOf(make(3, '', { slots: [{ id: 'how', label: '怎么做的', options: [] }] }), 'paper'), ''); A.equal(C.kindOf(make(3, '', { teamVote: true }), 'paper'), '');
});
test('题面带齐：标题、开场、每个人、线索板、线索', () => {
  const k = make(3), q = C.question(k, 'paper', {}); A.deepEqual([q.kind, q.q, q.body, q.step], ['image', '箱子是谁拿走的？', INTRO, false]);
  A.deepEqual(q.suspects[1], { id: 'p2', name: '小满', identity: PEOPLE[1][2], testimony: [PEOPLE[1][3]], avatar: k.suspects[1].avatar }); A.deepEqual(q.options[1], { id: 'p2', label: '小满', img: k.suspects[1].avatar, alt: '小满' });
  A.deepEqual([q.boardImg, q.boardAlt, q.clues.length, q.file], [k.boardImg, '仓库的平面图', 2, '线索']); A.deepEqual(q.pages.map((p) => p.title || p.alt), ['仓库的平面图', '半张船票', '红泥']);
  const t = C.question(make(3, '', { bad: [0] }), 'paper', {}); A.equal(t.file, '档案'); A.deepEqual(t.pages.map((p) => p.title || p.alt), ['周管理员', '小满', '老贺', '仓库的平面图', '半张船票', '红泥']); A.ok(t.pages[0].text.startsWith(PEOPLE[0][2]) && t.pages[0].text.endsWith(`「${PEOPLE[0][3]}」`)); A.equal(t.options[0].img, undefined);
  A.ok(!/passed|correct|answer/i.test(JSON.stringify(q)));
});
test('交的是原来那个动作，只带 optionId，值是那个人的 id', () => {
  LOOKS.forEach((look) => [[], [1]].forEach((bad) => { const s = C.submit(C.question(make(4, '', { bad }), look, {}), { index: 2 }); A.deepEqual(s, { via: 'kit', action: 'submit', detail: { optionId: 'p3' } }); }));
  A.equal(C.submit(C.question(make(3), 'paper', {}), { index: 3 }), null);
});
test('结论只看 outcome：过、再选、用完；passed 是真也不当过', () => {
  const rc = (st, x) => { const k = { ...make(3, st), ...x }; return C.receipt(k, C.question(k, 'paper', {}), {}); };
  ['solved', 'early'].forEach((s) => { const r = rc(s); A.deepEqual([r.all, r.over, r.text, r.pick], [true, false, WIN, 'p2']); });
  A.deepEqual([rc('wrong').all, rc('wrong').over, rc('wrong').text], [false, false, NO]); A.deepEqual([rc('failed').all, rc('failed').over, rc('failed').text], [false, true, LOSE]);
  A.deepEqual([rc('pending', { passed: true }).all, rc('pending', { passed: true }).over, rc('pending').text], [false, false, '']); A.equal(rc('', { passed: true }).all, false);
  A.equal(rc('wrong', { retryNote: '', closeLine: '只差一处' }).text, '还不是这个人，继续调查\n只差一处'); A.equal(rc('early', { screen: [] }).text, '提前结案');
});
test('外壳：选错说 retryNote，能再选；第二次又错还会演', async () => {
  const P = await shell(make(3)); P.answer(1); A.deepEqual(P.sub().pop().payload, { type: 'accusation', action: 'submit', detail: { optionId: 'p2' } }); A.equal(P.s.data.phase, 'judging');
  P.put(make(3, 'wrong', { version: 2 })); A.deepEqual([P.s.data.phase, P.s.data.receipt.seq], ['wrong', 1]); await P.go(6100); A.deepEqual([P.s.data.phase, P.txt('qs__words')], ['play', NO]);
  P.answer(0); A.equal(P.sub().length, 2); P.put(make(3, 'wrong', { version: 3, pick: 'p1' })); A.deepEqual([P.s.data.phase, P.s.data.receipt.seq, P.s.data.receipt.pick], ['wrong', 2, 'p1']);
});
test('外壳：没交过的时候 version 变了，不当成又错一次', async () => { const P = await shell(make(3, 'wrong')); P.put(make(3, 'wrong', { version: 5 })); await P.go(100); A.equal(P.s.data.phase, 'play'); });
test('外壳：过了和提前过都读服务器那段话，然后继续', async () => {
  for (const st of ['solved', 'early']) { const P = await shell(make(3)); P.answer(1); P.put(make(3, st, { version: 2 })); A.equal(P.s.data.phase, 'right'); await P.go(14100); A.equal(P.see('qs__p').map((h) => h.n.kids[0].text).join('\n').replace(/\n/g, ''), WIN.replace(/\n/g, '')); P.tap('qs__go'); A.equal(P.done.length, 1); A.equal(P.done[0].first, true); }
});
test('外壳：机会用完就收题，读失败那段，马上能继续，不能再选', async () => {
  const P = await shell(make(3)); P.answer(1); P.put(make(3, 'failed', { version: 2 })); await P.go(6100); A.equal(P.s.data.st.end.replace(/\n/g, ''), LOSE.replace(/\n/g, '')); A.equal(P.txt('qs__go'), '继续'); P.answer(0); A.equal(P.sub().length, 1); P.tap('qs__go'); A.equal(P.done[0].first, false);
});
test('外壳：结论没来就一直等，过了八秒也不叫人再交；来了接着走', async () => {
  const P = await shell(make(3)); P.answer(1); await P.go(200); P.put(make(3, 'pending', { version: 2 })); await P.go(30000); A.deepEqual([P.s.data.phase, P.s.data.st.wait, P.see('qs__retry').length], ['judging', true, 0]);
  P.put(make(3, 'solved', { version: 3 })); A.equal(P.s.data.phase, 'right');
  const R = await shell(make(3, 'pending')); await R.go(12000); A.deepEqual([R.s.data.phase, R.s.data.st.wait, R.see('qs__lid').length], ['judging', true, 1]); R.answer(0); A.equal(R.sub().length, 0); R.put(make(3, 'wrong', { version: 2 })); A.equal(R.s.data.phase, 'wrong'); await R.go(7000); A.equal(R.s.data.phase, 'play'); R.answer(0); A.equal(R.sub().length, 1);
});
test('外壳：没交上能再交一次，内容一样', async () => { const P = await shell(make(3)); P.answer(1); P.put({ ...make(3), failureSeq: 1 }); A.equal(P.s.data.phase, 'off'); P.tap('qs__retry'); A.deepEqual(P.sub()[1], P.sub()[0]); });
test('外壳：一张图取不到，整题换成选择，题没重来；错过的还算', async () => {
  for (const look of ['paper', 'stardust']) {
    const P = await shell(make(3), { look }); A.equal(P.s.data.kind, 'image'); P.answer(1); P.put(make(3, 'wrong', { version: 2 })); P.s.onLost(); A.equal(P.s.data.kind, 'image'); await P.go(6100);   // 正在演的不拆
    A.equal(P.s.data.kind, look === 'paper' ? 'choice' : 'choice-dot'); A.deepEqual([P.s.data.phase, P.s.data.receipt.seq, P.s.data.receipt.pick, P.s.data.q.file], ['play', 1, 'p2', '档案']); A.ok(P.s.data.q.options.every((o) => !o.img)); if (look === 'stardust') A.ok(P.s.data.q.q.includes(INTRO));
    P.answer(0); A.deepEqual(P.sub().pop().payload.detail, { optionId: 'p1' }); P.put(make(3, 'solved', { version: 3, pick: 'p1' })); A.equal(P.s.data.phase, 'right');
  }
  const P = await shell(make(3)); P.answer(1); P.s.onLost(); A.equal(P.s.data.kind, 'image'); P.put({ ...make(3), failureSeq: 1 }); A.deepEqual([P.s.data.kind, P.s.data.phase], ['choice', 'off']);
});
test('选图：取不到、等太久都会喊，不留写着字的空格子', async () => {
  const pen = new Proxy({}, { get: (o, k) => (k === 'canvas' ? { width: 1, height: 1 } : () => ({ width: 1, addColorStop() {} })), set: () => true });
  for (const how of ['fail', 'late']) {
    let lost = 0, late, shown = 0; const st = { gl: null, dpr: 1, ctx: pen, canvas: {}, make2d: () => ({ canvas: { width: 1, height: 1 }, ctx: pen }), image: (u) => (/p2/.test(u) ? (how === 'fail' ? Promise.reject(new Error('404')) : new Promise(() => {})) : Promise.resolve({ width: 3, height: 4 })) };
    const r = RUN.open({ st, clock: { kick() {}, after(s, f) { late = f; } }, look: 'paper', pal: 'default', options: C.question(make(3), 'paper', {}).options, W: 390, H: 500, lost: () => { lost += 1; }, loaded: () => { shown += 1; } });
    await tick(20); if (how === 'late') { A.equal(lost, 0); late(); } A.deepEqual([lost, shown], [1, 0]); r.free();
  }
});
test('选图：碰一下、按住看都不算交，圈上才交', () => {
  const sent = [], m = createModel({ n: 3, look: 'paper', W: 390, H: 500, y0: 34, y1: 300, seed: 0, kick() {}, answer: (i) => sent.push(i), settle() {}, feel() {}, busy() {}, step() {} }); m.ready([0.8, 0.8, 0.8]); let t = 0; const adv = (s) => { for (let i = 0; i < s * 60; i++) { t += 1 / 60; m.step(1 / 60, t); } }; adv(1);
  const r = m.home()[1]; m.down(1, [r.x, r.y]); m.up(1); adv(0.5); m.down(1, [r.x, r.y]); adv(0.5); m.move(1, [r.x + 10, r.y]); adv(1); m.up(1); A.deepEqual(sent, []); m.choose(1); A.deepEqual(sent, [1]);
});
test('线索：按钮点开、翻页、点空白收起；收题以后没有了', async () => {
  const P = await shell(make(3)); A.equal(P.txt('qs__file'), '线索'); P.tap('qs__file'); const k = P.kid('.qs__sheet'); A.equal(k.data.list.length, 3); const n = (x, y) => ({ touches: [{ clientX: x, clientY: y }] });
  const swipe = (d) => { k.onDown(n(200, 300)); k.onMove(n(200 + d, 304)); k.onUp(); }; swipe(-80); A.equal(k.data.at, 1); swipe(-20); A.equal(k.data.at, 1); k.onNext(); k.onNext(); A.equal(k.data.at, 2); swipe(80); A.equal(k.data.at, 1); k.onLost({ currentTarget: { dataset: { i: 2 } } }); A.deepEqual([k.data.list[2].img, k.data.list[2].title], ['', '红泥']);
  k.onShut(); A.equal(P.see('qs__sheet').length, 0); A.equal(P.sub().length, 0); const bare = make(3); bare.boardImg = ''; bare.clues = []; A.equal((await shell(bare)).see('qs__file').length, 0);
  P.tap('qs__file'); P.put(make(3, 'failed', { version: 2 })); await P.go(50); A.equal(P.see('qs__sheet').length + P.see('qs__file').length, 0);
});
test('身份说明整段放得下；小屏图也还摆得开', () => {
  [[320, 568, 262], [390, 844, 330]].forEach(([w, h, top]) => [2, 3, 4].forEach((n) => { const a = { w, h, top, bottom: h - 16 }, q = C.question(make(n), 'paper', {}).suspects, H = W.high(q, a); q.forEach((p) => A.ok(24 + L.rowsOf(p.identity, w - (w < 350 ? 40 : 56), 14.5) * 21 <= H)); A.ok(W.top(q, a) - W.NAME - a.top - 8 >= (n > 3 ? 118 : 60), `${w} ${n}`); }));
});
test('交上去的东西经过故事页那张表，还是 SUBMIT_QA {optionId}', () => {
  const k = make(3), s = C.submit(C.question(k, 'paper', {}), { index: 0 }); A.equal(k.type, 'accusation'); A.equal(V.serverAction(k.type, s.action), 'SUBMIT_QA'); A.deepEqual(V.serverPayload(k.type, s.action, s.detail), { optionId: 'p1' });
});
