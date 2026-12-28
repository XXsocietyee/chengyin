'use strict';
// node chengyinhub-xcx/tests/playrun/m5-0/side.test.js
// 支线那道题：run.side 原样过 contract.sideKit(run)，在真的外壳里点着做完。选择、选字、剧情三种；答完那句话只从 run.side.reply 来。
const assert = require('assert'), eq = assert.deepStrictEqual;
const { load } = require('./load.js'), { world } = require('./wx.js'), { run, check } = require('./kits.js');
const C = require('../../../pages/playrun/components/q-shell/contract.js'), { PET } = require('../../../pages/playrun/components/q-shell/kinds.js'); Object.keys(PET).forEach((k) => delete PET[k]); PET.spell = { sheet: () => null };
const SH = 'pages/playrun/components/q-shell', REPLY = '它把头搁在你脚上。'; let n = 0; const t = (name, f) => { f(); n += 1; console.log('✓ ' + name); };
const Q = {
  qa: { kind: 'choice', kit: 'qa', config: { mode: 'PICK', title: '纸条上少了哪一样？', options: [{ id: 'a', label: '一把椅子' }, { id: 'b', label: '一盏灯' }, { id: 'c', label: '一串脚印' }] } },
  hangman: { kind: 'spell', kit: 'hangman', q: '第三样叫什么：□□', config: { inputMode: 'pool', slots: [{ i: 0, kind: 'BLANK' }, { i: 1, kind: 'BLANK' }], pool: ['脚', '印', '船', '灯'] } },
  branch: { kind: 'story', kit: 'branch', config: { steps: [{ id: 's1', title: '纸条上的规矩', body: '第三样叫墨点盖住了。', options: [{ id: 'a', label: '写上名字' }, { id: 'b', label: '蹲下来问' }] }] } },
};
function clock() { let now = 0, L = []; return { now: () => now, after(ms, fn) { const x = { at: now + Math.max(0, ms), fn }; L.push(x); return () => { L = L.filter((y) => y !== x); }; }, go(ms) { const end = now + ms; for (;;) { const x = L.filter((y) => y.at <= end).sort((a, b) => a.at - b.at)[0]; if (!x) break; L = L.filter((y) => y !== x); now = Math.max(now, x.at); x.fn(); } now = end; } }; }
/** 故事页在支线里做的事只有这些：run 回来就重新过一遍 sideKit */
function page(kind, side, look) {
  const clk = clock(), P = { clk, got: [], done: [], bad: 0, run: Object.assign(run(), { side: Object.assign({ title: '纸条上的规矩', tries: 0, done: false, reply: null, question: Q[kind] }, side) }) };
  const env = world({ load: (d) => load(/\/q-(?!shell)[a-z]+$/.test(d) ? SH + '/ph' : /\/run-pet$/.test(d) ? SH + '/pet-ph' : d), before(i) { i._qsClock = clk; }, measure: (i, sel) => ({ left: 0, top: 0, width: 334, height: sel === '.qs__words' ? 21 : 64 }) });
  const props = () => ({ show: true, look: look || 'paper', pal: 'default', pet: 'mian', reduced: false, run: P.run, data: { kit: C.sideKit(P.run), stop: 0, checkFail: P.bad, hintOn: false, hints: [], from: [] } });
  const s = P.s = env.mount(SH, props(), { act: (e) => P.got.push(e.detail), done: (e) => P.done.push(e.detail), feel() {} });
  P.back = (x) => { P.run = Object.assign({}, P.run, { side: Object.assign({}, P.run.side, x) }); s.setProps(props()); }; P.lost = () => { P.bad += 1; s.setProps(props()); };
  P.check = (answer) => { const st = check({ run: P.run, stop: 0 }, P.got[P.got.length - 1].payload.payload, answer); P.run = st.run; s.setProps(props()); };
  P.row = (label) => assert.ok(env.tap(s.selectComponent('.qs__kid'), (x) => x.at['aria-label'] === label), label); P.of = (type) => P.got.filter((x) => x.type === type);
  P.txt = (c) => env.find(s, (x) => (' ' + (x.at.class || '') + ' ').includes(' ' + c + ' ')).map((h) => env.text(h.n)).join('\n'); P.next = () => { clk.go(900); env.tap(s, 'qs__go'); };
  return P;
}
const end = (P, kind) => { P.clk.go(900); eq(P.txt('qs__p'), REPLY); P.next(); eq([P.done.length, P.done[0].kind, P.done[0].text], [1, kind, REPLY]); eq(P.of('kitaction'), []); P.clk.go(1000); eq(P.txt('qs__go'), ''); };

t('没有支线、支线没有题：什么也不出', () => { eq([C.sideKit(null), C.sideKit({}), C.sideKit({ side: { question: null } })], [null, null, null]); const P = page('qa', { question: null }); eq(P.s.data.on, false); });
t('选择：错一次，那句话从 reply 来；再答对，读的也是 reply', () => {
  const P = page('qa'); eq([P.s.data.kind, P.s.data.q.q], ['choice', '纸条上少了哪一样？']); P.row('一盏灯'); eq(P.of('side').map((x) => x.payload), [{ mode: 'pick', index: 1, optionId: 'b' }]);
  P.back({ tries: 1, reply: '灯还亮着。' }); eq(P.s.data.phase, 'wrong'); P.clk.go(700); eq([P.s.data.phase, P.txt('qs__live')], ['play', '灯还亮着。']);
  P.row('一串脚印'); eq(P.of('side').length, 2); P.back({ tries: 2, done: true, reply: REPLY }); eq(P.s.data.phase, 'right'); end(P, 'choice'); eq(P.done[0].first, false);
});
t('选择：主题定样子，星尘和末世是句号', () => ['stardust', 'survival'].forEach((look) => { const P = page('qa', {}, look); eq(P.s.data.kind, 'choice-dot'); P.row('一串脚印'); P.back({ tries: 1, done: true, reply: REPLY }); end(P, 'choice-dot'); eq(P.done[0].first, true); }));
t('选字：先逐项判，判对了整份走 side，回来才读那句话', () => {
  const P = page('hangman'); eq([P.s.data.kind, P.s.data.q.q, P.s.data.q.step], ['spell', '第三样叫什么：□□', true]); P.row('脚'); P.row('船'); eq(P.of('check').map((x) => x.payload), [{ stop: 0, payload: { text: '脚船' } }]); P.check('脚印'); eq([P.s.data.phase, P.s.data.receipt.wrong], ['wrong', ['1']]); P.clk.go(900);
  P.row('脚'); P.row('印'); P.check('脚印'); eq(P.s.data.phase, 'right'); eq(P.of('side').map((x) => x.payload), [{ slots: { 0: '脚', 1: '印' } }]); P.clk.go(900); eq([P.txt('qs__p'), P.txt('qs__go')], ['', '继续']);      // 整份还没成：「继续」先给着，按了等它；不编一句
  P.back({ tries: 1, done: true, reply: REPLY }); end(P, 'spell'); eq(P.done[0].first, false);
});
t('剧情：选一句，交的是 side；done 以后读 reply', () => { const P = page('branch'); eq([P.s.data.kind, P.s.data.q.body], ['story', '第三样叫墨点盖住了。']); P.row('蹲下来问'); eq(P.of('side').map((x) => x.payload), [{ index: 1, optionId: 'b' }]); P.back({ tries: 1, done: true, reply: REPLY }); end(P, 'story'); });
t('side 没交上：再交一次，逐字节一样', () => { const P = page('qa'); P.row('一盏灯'); P.lost(); eq(P.s.data.phase, 'judging'); P.clk.go(900); eq(P.of('side').length, 2);      // 同一个 seq，服务器只算一次：自己先再来一回
  P.lost(); eq(P.s.data.phase, 'off'); P.s.onRetry(); const a = P.of('side'); eq(a.length, 3); eq(JSON.stringify(a[0]), JSON.stringify(a[1])); eq(JSON.stringify(a[0]), JSON.stringify(a[2])); });
t('重进做完的支线：三种都不用再答', () => ['qa', 'hangman'].forEach((k) => { const P = page(k, { tries: 1, done: true, reply: REPLY }); P.clk.go(1700); eq([P.txt('qs__p'), P.of('side').length], [REPLY, 0], k); }));
console.log(n + ' 项全过'); process.exit(0);
