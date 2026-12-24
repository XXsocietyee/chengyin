'use strict';
// 一个外壳里连点不同的题、来回开关十次：同时几块画布、剩不剩定时器、内存涨不涨、最后那道做不做得完。QROOT=仓库 node --expose-gc swap.js
process.env.QFAST = '1'; process.env.QDPR = '0.5'; process.env.QFRAME = '33'; const Q = require('./qshell.js'), { finish } = require('./recheck.js'), { ANS, K } = Q;
const FROM = [{ text: '故事里正读着的一行字。', x: 28, y: 300, w: 334, z: 17, lh: 30 }], NAMES = ['choice', 'image', 'spell', 'order', 'match', 'sorting', 'story'];
const live = () => Q.cvs.filter((c) => !c.off && c.width > 1).length;   // 拿到手、还没缩成 1×1 的
(async () => {
  let n = 0, bad = 0; const hist = {};
  for (const look of ['stardust', 'paper', 'cyber', 'survival']) for (const gap of [0, 30, 120, 400, 900, 1300]) for (const last of NAMES) {
    n += 1; Q.reset(); Q.mode.gl = true; const P = Q.page({ name: last, look, how: 'whole', from: FROM }), mine = P.kit; let most = 0, r = '';
    for (const x of NAMES.filter((q) => q !== last)) { P.kit = Object.assign(K.clone(K.KITS[x].kit), { sessionId: 'z' + x + n }); P.put(); const t = P.t(); while (P.t() - t < gap) { await Q.go(Math.min(30, gap)); most = Math.max(most, live()); } }
    P.kit = mine; P.put(); for (let i = 0; i < 60; i += 1) { await Q.go(50); most = Math.max(most, live()); }
    const e = await finish(P, ANS[last][0], 24); if (e !== 'done') r = '最后那道做不完 ' + e; else if (P.wrongs) r = '多扣'; else if (P.count('fallback')) r = '退回了'; else if (Q.left().length) r = '留定时器 ' + Q.left().length; else if (most > 2) r = '同时 ' + most + ' 块'; if (Q.errs.length) r += Q.errs[0]; hist[most] = (hist[most] || 0) + 1; P.kill(); if (r) { bad += 1; console.log('✗', look, '隔', gap, '最后', last, r); }
  }
  console.log(`连点不同的题 ${n}，不对 ${bad}；同时最多几块画布 → 几次：${JSON.stringify(hist)}`);
  for (const name of NAMES) { Q.reset(); const P = Q.page({ name, look: 'paper', how: 'dice', from: FROM }), M = []; await Q.go(3000); for (let i = 0; i < 40; i += 1) { P.open = false; P.put(); await Q.go(1500); if (i % 10 === 9) { Q.cvs.length = 0; global.gc(); M.push((process.memoryUsage().heapUsed / 1048576).toFixed(1)); } P.open = true; P.put(); await Q.go(2600); } P.open = false; P.put(); await Q.go(1500); console.log(`${name} 开关第 10、20、30、40 次后内存 ${M.join(' ')} MB，剩定时器 ${Q.left().length}，报错 ${Q.errs[0] || '没有'}`); P.kill(); }
  process.exit(0);
})().catch((e) => { console.log(e.stack.slice(0, 700)); process.exit(1); });
