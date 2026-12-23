'use strict';
// 玩到一半回故事：做过的几步还在不在、再开以后会不会自己动、留不留东西；再加真总控（run-stage 的 flow + view）按返回时外壳是不是被直接拆掉。
// QROOT=仓库 node back.js [外壳|总控|边]
process.env.QFAST = '1'; process.env.QDPR = process.env.QDPR || '0.5'; process.env.QFRAME = process.env.QFRAME || '40';
const path = require('path'), fs = require('fs'), Q = require('./qshell.js'), { finish } = require('./recheck.js'), { ANS, HAND } = Q;
const LOOKS = ['stardust', 'paper', 'cyber', 'survival'], say = (...a) => console.log(' ', ...a), S = {};
/** 组件里现在的样子，拿来前后比 */
function state(P) {
  const k = P.kid(), n = P.o.name; if (!k) return '没有';
  if (n === 'order') return k.game.model.order().join(); if (n === 'spell' || n === 'hangman') return k.play.model.vs.map((v) => k.play.model.char(v) || '_').join('');
  if (n === 'sorting') return `第${k._e.model.G.round + 1}轮 ` + k._e.model.G.L.rows.map((r) => `${r.id}${r.side > 0 ? '进' : r.side < 0 ? '出' : '?'}`).join(); if (n === 'match') return k.r.m.kept().slots.join() + '|咬住' + k.r.m.g.R.filter((r) => r.ok).length;
  if (n === 'story') return JSON.stringify([k.data.on, k.data.pick, P.s.data.q.stepId]); return JSON.stringify(k.save ? k.save() : null);
}
/** 做一半 */
const HALF = {
  choice: async (P) => { await wrong(P); }, image: async (P) => { await wrong(P); },
  spell: async (P) => { const L = P.kit.letterPool.chars; P.press((s) => s.indexOf(L[0] + '，点一下放进') === 0); await Q.go(500); }, hangman: async (P) => { P.press((s) => s.indexOf('渡，点一下放进') === 0); await Q.go(500); },
  order: async (P) => { await HAND.order(P, ANS.order[1], false); await Q.go(500); },
  match: async (P) => { await HAND.match(P, [['l1', 'r1'], ['l2', 'r2']]); await Q.go(2500); },
  sorting: async (P) => { await HAND.sorting(P, ANS.sorting[0], true); await Q.go(500); },
  '分类判过一轮': async (P) => { await HAND.sorting(P, ANS.sorting[0]); await Q.go(4000); },
  story: async (P) => { P.press((s) => s.indexOf(P.kit.options[0].t) >= 0); await Q.go(400); },
};
async function wrong(P) { const h = Q.handOf(P), n = P.posts.length; for (let i = 0; i < 300 && P.posts.length === n; i += 1) { if (i % 60 === 0) await h(P, ANS[P.o.name][1]); await Q.go(20); } await Q.go(7500); }
const FROM = [{ text: '故事里正读着的一行字。', x: 28, y: 300, w: 334, z: 17, lh: 30, weight: 400, col: '#222', a: 1 }];
S.外壳 = async () => {
  const bad = {}; let n = 0; const seen = {};
  for (const half of Object.keys(HALF)) for (const look of LOOKS) for (const how of ['dice', 'plain', 'whole']) for (const from of [[], FROM]) for (const rm of [false, true]) {
    const name = half === '分类判过一轮' ? 'sorting' : half; n += 1; Q.reset(); Q.mode.gl = process.env.NOGL ? false : true; const P = Q.page({ name, look, how, from, reduced: rm }); let r = '';
    try {
      await Q.go(4500); await HALF[half](P); const a = state(P), posts = P.posts.length; P.act2 = P.got.length; P.open = false; P.put(); await Q.go(1500);
      const gone = P.got.slice(P.act2).filter((x) => x.type === 'gone').length, still = P.ph() !== 'closed'; await Q.go(5000); const auto = P.ph() !== 'closed'; P.open = true; P.put(); await Q.go(4500); const b = state(P);
      if (gone !== 1) r += ` gone 报了 ${gone} 次`; if (still) r += ' 1.5 秒还没收完'; if (auto) r += ' 自己又开了'; if (a !== b) r += ` 做到哪变了：${a} → ${b}`; if (P.posts.length !== posts) r += ' 回来自己交了一次';
      if (name === 'story' && !r) { const e = await finish(P, 0, 12); if (e !== 'done') r += ' 做不完 ' + e; } else if (!r) { const w = P.wrongs, e = await finish(P, ANS[name][0], 24); if (e !== 'done') r += ' 做不完 ' + e; else if (P.wrongs > w) r += ' 接着做多扣 ' + (P.wrongs - w); }
      if (Q.errs.length) r += ' ' + Q.errs[0]; seen[half] = seen[half] || a;
    } catch (e) { r = '抛错 ' + e.stack.split('\n').slice(0, 3).join(' '); } P.kill(); if (r) { const k = `${half} ${how}：${r}`; (bad[k] = bad[k] || new Set()).add(look); }
  }
  Object.keys(seen).forEach((k) => say(`${k} 做到：${seen[k]}`)); Object.keys(bad).forEach((k) => say('✗ ' + k + '　' + [...bad[k]].join())); say(`跑 ${n}，不对的样子 ${Object.keys(bad).length}`);
};
/** 真的 run-stage 组件：开一道支线题，选一下，按左上角返回，看外壳还在不在、存没存 */
S.总控 = async () => {
  const flow = require(path.join(Q.XCX, 'pages/playrun/components/run-stage/engine/flow.js'));
  const run = { v: 1, enabled: true, sessionId: 's', stateVersion: 3, phase: 'PLAY', stat: { hp: 5, sta: 8, luck: 2 }, zero: [], road: { now: 2, over: false }, place: {}, say: {}, judges: {}, words: [], heals: {}, deeds: [], items: [], canRoll: '', echo: [], side: { title: '支线', done: false, tries: 0, question: { kit: 'branch', config: { steps: [{ id: 'go', title: '去哪', body: '两条路', options: [{ id: 'a', label: '左' }, { id: 'b', label: '右' }] }] } } } };
  let s = flow.create({ pet: 'peng' }); const step = (e) => { const r = flow.next(s, e); s = r.state; return r; };
  let r = step({ type: 'begin' }); r = step({ type: 'answer', id: r.ask.id, res: { ok: true, run } }); say('进来：', r.view.scene, r.view.parts.map((p) => p.name).join());
  r = step({ type: 'page', name: 'question', payload: { stop: 0 } }); say('点开支线：', r.view.scene, r.view.parts.map((p) => p.name + (p.hidden ? '(收)' : '')).join());
  r = step({ type: 'act', name: 'close', payload: {} }); say('按返回那一拍：', r.view.scene, '还挂着的组件=' + r.view.parts.map((p) => p.name + (p.hidden ? '(收)' : '')).join(), '告诉故事页=' + r.tell.map((x) => x.type).join());
  const wx = fs.readFileSync(path.join(Q.XCX, 'pages/playrun/components/run-stage/index.wxml'), 'utf8'); say('外壳的挂法：', (/<q-shell[^>]*?show="[^"]*"/.exec(wx) || [''])[0]);
  say("总控认不认 'gone'：", /gone/.test(fs.readFileSync(path.join(Q.XCX, 'pages/playrun/components/run-stage/engine/flow.js'), 'utf8')) ? '认' : '不认');
  // 外壳直接被拆：做到哪存没存
  for (const [name, h] of [['order', HALF.order], ['spell', HALF.spell], ['sorting', HALF.sorting], ['match', HALF.match], ['choice', HALF.choice]]) { Q.reset(); Q.mode.gl = false; const P = Q.page({ name, look: 'paper', how: 'dice' }); await Q.go(3000); await h(P); const a = state(P); P.s.detach(); await Q.go(1000); P.mount(); await Q.go(3500); say(`外壳直接拆掉再挂上 ${name}：${a} → ${state(P)}`); P.kill(); }
};
(async () => { for (const k of (process.argv[2] || Object.keys(S).join()).split(',')) { console.log('## ' + k); await S[k](); } process.exit(0); })();
