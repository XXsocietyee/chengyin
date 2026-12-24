'use strict';
// 分类整份交：交错了、结果没回来就退出，再进来还带着错的那几条；对照「看到说错再退出」「不退出」。QROOT=仓库 node sortback.js
process.env.QFAST = '1'; process.env.QDPR = '0.5'; process.env.QFRAME = '40';
const Q = require('./qshell.js'), { ANS, HAND } = Q, [ok, no] = ANS.sorting;
const st = (P) => { const k = P.kid(); if (!k || !k._e) return P.ph(); const G = k._e.model.G; return `${P.ph()}/第${G.round + 1}轮(${G.L.rows.map((r) => r.id + (r.side > 0 ? '进' : r.side < 0 ? '出' : '?')).join()})`; };
async function run(look, how, act) {
  Q.reset(); Q.mode.gl = false; const P = Q.page({ name: 'sorting', look, how }), log = []; await Q.go(2600); P.net = act === '晚到' ? [{ late: 3000 }] : [];
  for (let i = 0; i < 400 && !P.posts.length; i += 1) { if (i % 80 === 0) await HAND.sorting(P, no); await Q.go(20); }
  log.push('交了 ' + JSON.stringify(P.posts[0].detail || P.posts[0].payload));
  if (act !== '不退出') { await Q.go(act === '晚到' ? 300 : 7000); log.push('退出前 ' + st(P)); P.open = false; P.put(); await Q.go(900); P.open = true; P.put(); }
  await Q.go(9000); log.push('再进来 ' + st(P) + ' 错过 ' + P.wrongs + ' 次，屏上的话=' + (P.s.data.st.msg || '无'));
  for (let i = 0; i < 24 && P.ph() !== 'read'; i += 1) { if (P.ph() === 'play' && !Q.waiting(P)) { const n = P.posts.length; await HAND.sorting(P, ok); await Q.go(1800); log.push('照对的拉 → ' + st(P) + (P.posts.length > n ? ' 交 ' + JSON.stringify(P.posts[P.posts.length - 1].detail || '') : '')); } else await Q.go(1000); }
  console.log(`## ${look} ${how} ${act}：一共错 ${P.wrongs} 次\n  ` + log.join('\n  ')); P.kill();
}
(async () => { for (const act of ['晚到', '看到说错', '不退出']) await run('paper', 'whole', act); await run('paper', 'dice', '晚到');
  // 判过一轮以后不动，看第二轮自己变不变
  Q.reset(); Q.mode.gl = true; const P = Q.page({ name: 'sorting', look: 'paper', how: 'dice' }); await Q.go(4500); await HAND.sorting(P, ok); const L = []; for (let i = 0; i < 16; i += 1) { await Q.go(1000); L.push(st(P)); } console.log('## 判过一轮以后手不动，每秒一次\n  ' + L.join('\n  ')); process.exit(0); })();
