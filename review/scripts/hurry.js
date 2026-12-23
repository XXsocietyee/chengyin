'use strict';
// 第 1 条：答错后马上改了再交。八种题 × 四套主题 × 掷骰/普通逐项/整份交 × 判错后 0～2000 毫秒每隔 100 × 网好/断网/回应丢了/晚到。
// QROOT=仓库 node hurry.js [主题,…] [题,…] [网,…]；不带参数就分四个进程全跑。STEP=100 可改间隔。V=1 每条都打印
process.env.QFAST = '1'; process.env.QDPR = process.env.QDPR || '0.5'; process.env.QFRAME = process.env.QFRAME || '40';   // 画得粗一点、一帧 40 毫秒，跑得快；手和判定不变
const cp = require('child_process'), LOOKS = ['stardust', 'paper', 'cyber', 'survival'], NETS = ['ok', 'cut', 'lost', 'late', 'latewait', 'wrong2'];
const NAMES = ['choice', 'image', 'spell', 'hangman', 'order', 'match', 'sorting'];   // 剧情没有对错；句号就是 choice 在星尘、末世
// 逐字猜词和选字是同一个组件，再等久一点的晚到和晚到同一条路：这两样隔 500 毫秒试一次
const STEP = Number(process.env.STEP) || 100;
if (process.argv.length < 3) {
  let bad = 0, sum = {}; const jobs = []; LOOKS.forEach((l) => NAMES.forEach((n) => jobs.push([l, n]))); let run = 0; const t = Date.now();
  const next = () => { const j = jobs.shift(); if (!j) { if (!run) { console.log(JSON.stringify(sum), ((Date.now() - t) / 1000 | 0) + 's'); process.exit(bad ? 1 : 0); } return; } run += 1; cp.execFile('node', [__filename, ...j], { env: process.env, maxBuffer: 1e8 }, (e, out, err) => { run -= 1; const L = out.trim().split('\n'), last = L.pop(); if (L.length) console.log(L.join('\n')); console.log(last + (err ? ' ' + err.slice(0, 600) : '')); const m = /跑 (\d+)，不对 (\d+)/.exec(last); if (m) { sum.跑 = (sum.跑 || 0) + Number(m[1]); sum.不对 = (sum.不对 || 0) + Number(m[2]); bad += Number(m[2]); } else bad += 1; next(); }); };
  for (let i = 0; i < (Number(process.env.JOBS) || 4); i += 1) next();
} else main();
async function main() {
  const Q = require('./qshell.js'), [look, names, nets] = process.argv.slice(2), bad = {}; let n = 0, took = 0; const t0 = process.hrtime.bigint();
  for (const name of names.split(',')) for (const how of ['dice', 'plain', 'whole']) {
    if (how === 'plain' && ['choice', 'image'].includes(name)) continue;            // 没有逐项判，和整份交同一条路
    for (const net of (nets || NETS.join()).split(',')) {
      if (net === 'lost' && (how === 'whole' || ['choice', 'image'].includes(name))) continue;    // 现有接口没有「重发同一份」的约定
      for (let d = 0; d <= 2000; d += STEP * (name === 'hangman' || net === 'latewait' ? 5 : 1)) {
        n += 1; const r = await one(Q, { name, look, how, net, d }); if (r.took) took += 1;
        if (process.env.V) console.log(name, how, net, d, JSON.stringify(r)); if (r.bad) { const k = `${look} ${name} ${how} ${net}：${r.bad}`; (bad[k] = bad[k] || []).push(d); }
      }
    }
  }
  Object.keys(bad).forEach((k) => console.log('✗ ' + k + '　判错后 ' + bad[k].join('、') + ' 毫秒')); const b = Object.keys(bad).reduce((s, k) => s + bad[k].length, 0);
  console.log(`${look} ${names} 跑 ${n}，不对 ${b}；马上那一下就交出去的 ${took}；${Number(process.hrtime.bigint() - t0) / 1e9 | 0}s`); process.exit(0);
}
async function one(Q, o) {
  Q.reset(); const { mode } = Q; mode.gl = ['choice', 'image', 'match'].includes(o.name); const P = Q.page(o), hand = Q.handOf(P), [right, wrong0] = Q.ANS[o.name], wrong = o.name === 'match' && o.how !== 'whole' ? wrong0.slice(0, 1) : wrong0, out = {};   // 逐对判的连线只错一对，不然等手摆完早演完了
  try {
    await Q.go(2600); await hand(P, wrong);
    for (let i = 0; i < 700 && P.ph() !== 'wrong'; i += 1) { await Q.go(20); if (i % 100 === 99 && P.ph() === 'play' && !Q.waiting(P)) await hand(P, wrong); }
    if (P.ph() !== 'wrong') return { bad: '第一次没能交成错的 ' + P.ph() };
    const posts = P.posts.length, w0 = P.wrongs; await Q.go(o.d);
    P.net = { ok: [], cut: ['cut'], lost: ['lost'], late: [{ late: 9000 }], latewait: [{ late: 12000 }], wrong2: [] }[o.net];
    const second = o.net === 'wrong2' ? (o.name === 'choice' || o.name === 'image' ? 3 : wrong) : right; await hand(P, second); await Q.go(600); out.took = P.posts.length > posts || P.ph() === 'judging';
    let waited = 0; for (let i = 0; i < 26 && P.ph() !== 'read'; i += 1) {
      await Q.go(1500); const ph = P.ph(); if (ph === 'read') break;
      if (ph === 'off' && !(o.net === 'latewait' && waited < 5)) { if (!P.press((s) => s === '再交一次', P.s)) await hand(P, right); await Q.go(900); }   /* 句号题没有这个按钮，在圆上再点一下 */ else if (ph === 'off') waited += 1; else if (ph === 'play' && !Q.waiting(P)) await hand(P, right);
    }
    const w = P.wrongs - w0, max = o.net === 'wrong2' ? 1 : 0;
    if (P.ph() !== 'read') out.bad = `卡住：外壳=${P.ph()} 组件还在等=${Q.waiting(P)}`;
    else { await Q.go(2500); P.press((s) => s === '继续', P.s); await Q.go(1500); if (P.done.length !== 1) out.bad = `完成报了 ${P.done.length} 次`; else if (w > max) out.bad = `多扣 ${w - max}`; else if (P.refused) out.bad = `交了不合规矩的 ${P.refused} 次`; else if (P.count('fallback')) out.bad = '退回了'; else if (Q.left().length) out.bad = `留了 ${Q.left().length} 个定时器`; }
    if (Q.errs.length) out.bad = (out.bad || '') + ' 报错 ' + Q.errs[0];
    out.posts = P.posts.length; out.w = P.wrongs; return out;
  } catch (e) { return { bad: '抛错 ' + e.stack.split('\n').slice(0, 3).join(' ') }; } finally { try { P.kill(); } catch (e) { /* 已经拆了 */ } }
}
