'use strict';
// 第一次答错以后，等它演完，外壳是不是真的放开了：phase 该是 play、没有挡手的盖子、没有三个点；再慢慢答对。八种题、四套主题。
// QROOT=仓库 node lock.js [毫秒：判错多久才到，默认 60,900]
process.env.QFAST = '1'; process.env.QDPR = process.env.QDPR || '0.5'; process.env.QFRAME = process.env.QFRAME || '40';
const Q = require('./qshell.js'), { finish } = require('./recheck.js');
const LOOKS = ['stardust', 'paper', 'cyber', 'survival'], NAMES = ['choice', 'image', 'spell', 'hangman', 'order', 'match', 'sorting'];
(async () => {
  const bad = {}; let n = 0;
  for (const name of NAMES) for (const look of LOOKS) for (const how of ['dice', 'whole']) for (const delay of (process.argv[2] || '60,900').split(',').map(Number)) {
    n += 1; Q.reset(); Q.mode.gl = ['image', 'match'].includes(name); const P = Q.page({ name, look, how, delay }), h = Q.handOf(P), [ok, no] = Q.ANS[name]; let r = '', pet = 0;
    try {
      await Q.go(2600); for (let i = 0; i < 400 && !P.posts.length; i += 1) { if (i % 80 === 0) await h(P, no); await Q.go(20); }
      const seen = []; let last = ''; const pq = P.s.selectComponent('.qs__pet'); if (pq && pq.bad) { const b = pq.bad; pq.bad = (a) => { pet += 1; return b(a); }; }
      for (let t = 0; t < 12000; t += 50) { await Q.go(50); const d = P.s.data, x = [P.ph(), d.phase, d.st.wait ? '三个点' : '', d.st.hold ? '盖子' : ''].filter(Boolean).join('/'); if (x !== last) { seen.push(x + '@' + t); last = x; } }
      const d = P.s.data; if (P.ph() !== 'play' || d.phase !== 'play' || d.st.hold || d.st.wait) r = `12 秒后没放开：${last}`; else if (seen.filter((x) => /^play\/judging/.test(x)).length) r = `中间锁过：${seen.join(' ')}`;
      if (!pet) r += ' 宠物没来';
      if (name === 'sorting') for (let i = 0; i < 200 && P.kid()._e.model.G.demo; i += 1) await Q.go(50);   // 示范正演着，那几条的样子是假的，等它收
      const n0 = P.posts.length; await h(P, ok); await Q.go(3500); if (P.posts.length === n0 && !(name === 'sorting' && how === 'whole')) r += ' 再答没交出去'; const e = await finish(P, ok, 24); if (e !== 'done') r += ' 做不完：' + e; if (P.wrongs > 1 && name !== 'match') r += ` 多扣${P.wrongs - 1}`; if (Q.errs.length) r += ' ' + Q.errs[0];
    } catch (e) { r = '抛错 ' + e.stack.split('\n').slice(0, 2).join(' '); } P.kill(); if (r) { const k = `${name} ${how} ${delay}：${r}`; (bad[k] = bad[k] || []).push(look); }
  }
  Object.keys(bad).forEach((k) => console.log('✗ ' + k + '　' + bad[k].join())); console.log(`跑 ${n}，不对 ${Object.values(bad).reduce((s, x) => s + x.length, 0)}`); process.exit(0);
})();
