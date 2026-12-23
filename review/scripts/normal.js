'use strict';
// 八种题的正常走法各走一遍：四套主题 × 掷骰/支线/普通逐项/整份交 × 有没有 WebGL × 减弱动态。看：做得完、完成只报一次、up 只报一次、不退回、走完不留定时器。
// QROOT=仓库 node normal.js [主题,…]
process.env.QFAST = '1'; process.env.QDPR = process.env.QDPR || '0.5'; process.env.QFRAME = process.env.QFRAME || '33';
const Q = require('./qshell.js'), { finish } = require('./recheck.js');
(async () => {
  let n = 0, bad = 0; const said = {};
  for (const look of (process.argv[2] || 'stardust,paper,cyber,survival').split(',')) for (const name of ['choice', 'image', 'spell', 'hangman', 'order', 'match', 'sorting', 'story']) for (const how of ['dice', 'side', 'plain', 'whole']) for (const gl of [true, false]) for (const reduced of [false, true]) {
    if (how === 'plain' && ['choice', 'image', 'story'].includes(name)) continue; n += 1; Q.reset(); Q.mode.gl = gl; let r = '', P;
    try { P = Q.page({ name, look, how: how === 'side' ? 'dice' : how, side: how === 'side', reduced }); await Q.go(3000); const e = await finish(P, Q.ANS[name][0], 16), d = P.done[0] || {};
      if (e !== 'done') r = `没做完，停在 ${e}，组件在等=${Q.waiting(P)}`; else if (P.done.length !== 1) r = `完成报了 ${P.done.length} 次`; else if (P.count('up') !== 1 || P.count('fallback')) r = `up ${P.count('up')} fallback ${P.count('fallback')}`; else if (P.wrongs || P.refused) r = `多扣 ${P.wrongs} 不合规矩 ${P.refused || 0}`; else if (d.first !== true) r = '没算一次答对'; else if (Q.left().length) r = `留了 ${Q.left().length} 个定时器`; if (Q.errs.length) r += ' ' + Q.errs[0];
    } catch (e) { r = '抛错 ' + e.stack.split('\n').slice(0, 3).join(' '); } if (P) P.kill(); if (r) { bad += 1; const k = `${name} ${how} webgl=${gl} 减弱=${reduced}：${r}`; (said[k] = said[k] || []).push(look); }
  }
  Object.keys(said).forEach((k) => console.log('✗ ' + k + '　' + said[k].join())); console.log(`${process.argv[2] || ''} 跑 ${n}，不对 ${bad}`); process.exit(bad ? 1 : 0);
})();
