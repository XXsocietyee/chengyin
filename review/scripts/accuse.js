'use strict';
// 指认：真外壳、真题组件，kit 用分支自己的 tests/playrun/accuse/kit.js 走真的 pickPlayKit 产出。
// QROOT=合好的仓库 node accuse.js
process.env.QFAST = '1'; process.env.QDPR = process.env.QDPR || '0.5'; process.env.QFRAME = process.env.QFRAME || '40';
const path = require('path'), Q = require('./qshell.js'), { make } = require(path.join(Q.XCX, 'tests/playrun/accuse/kit.js'));
const LOOKS = ['stardust', 'paper', 'cyber', 'survival'], say = (...a) => console.log(' ', ...a);
const FORM = { '四张图': [4, {}], '两张图': [2, {}], '没图': [4, { bad: [0, 1, 2, 3] }], '缺一张图': [3, { bad: [1] }], '六个人': [6, {}] };
const hand = async (P, i) => { const k = P.s.data.kind; if (k === 'choice-dot') { const t = P.s.data.q.options[i].label; const has = (s) => s.indexOf(t) >= 0; P.press((s) => has(s) && s.indexOf('就选它') !== 0); P.env.flush(); await Q.idle(); P.press((s) => s.indexOf('就选它') === 0 && has(s)); } else P.press((s, n) => n.data.i === i && n.on.tap.fn === 'onPick'); };
/** 服务器：right 是第几个人；max 能错几次；slow 先回「结论还没来」，过一会儿再给 */
function page(form, look, o) {
  const [n, x] = FORM[form], right = 1, max = (o || {}).max || 3; let tries = 0;
  const P = Q.page(Object.assign({ name: 'image', look, how: (o || {}).how || 'whole', raw: Object.assign(make(n, '', x), { failureSeq: 0 }), serve(k, d, P_) {
    tries += 1; const v = k.version + 1, ok = d.optionId === 'p' + (right + 1), st = ok ? 'solved' : tries >= max ? 'failed' : 'wrong'; if (!ok) { P_.wrongs += 1; P_.hp -= 1; }
    P_.tries2 = tries; const mk = (...a) => Object.assign(make(...a), { sessionId: k.sessionId }), end = mk(n, st, Object.assign({ version: v, pick: d.optionId }, x)); if ((o || {}).slow) { P_.later = Object.assign({}, end, { version: v + 1 }); return mk(n, 'pending', Object.assign({ version: v, pick: d.optionId }, x)); } return end;
  } }, o)); P.right = right; return P;
}
const sent = (P) => P.posts.map((p) => JSON.stringify(p.detail)).join();
async function push(P, i) { const n = P.posts.length; for (let t = 0; t < 300 && P.posts.length === n; t += 1) { if (t % 60 === 0) await hand(P, i); await Q.go(20); } return P.posts.length > n; }
async function fin(P) { for (let t = 0; t < 1200 && !P.done.length; t += 1) { if (P.ph() === 'off' && t % 60 === 0 && !P.press((s) => s === '再交一次', P.s)) await hand(P, P.right); if (P.ph() === 'read') P.press((s) => s === '继续', P.s); await Q.go(20); } await Q.go(1500); return P.done.length; }
(async () => {
  const bad = {}; let n = 0; const note = (k, l) => { (bad[k] = bad[k] || []).push(l); };
  const RUNS = {
    '直接对': async (P) => { if (!await push(P, P.right)) return '交不出去'; return sent(P) === '{"optionId":"p2"}' ? '' : '交的不对 ' + sent(P); },
    '错了再对': async (P) => { await push(P, 0); await Q.go(7000); if (!await push(P, P.right)) return '第二次交不出去'; return P.posts.length === 2 ? '' : '交了' + P.posts.length; },
    '错了马上改': async (P) => { await push(P, 0); await Q.go(300); for (let t = 0; t < 20 && P.posts.length < 2; t += 1) { await hand(P, P.right); await Q.go(500); } return P.posts.length === 2 ? '' : '交了' + P.posts.length; },
    '错满三次': async (P) => { for (const i of P.s.data.q.options.length > 3 ? [0, 2, 3] : [0, 0, 0]) { if (P.kit.terminal) break; if (!await push(P, i)) { if (P.s.data.q.options.length < 4) { await push(P, P.right); return ''; } return '第' + (P.posts.length + 1) + '次交不出去'; } await Q.go(7000); } return P.posts.length === 3 || P.s.data.kind !== 'image' ? '' : '交了' + P.posts.length; },
    '断网再交': async (P) => { P.net = ['cut']; await push(P, P.right); await Q.go(1500); if (!P.press((s) => s === '再交一次', P.s)) await hand(P, P.right); await Q.go(3000); return P.judged === 1 && P.posts.length === 2 && P.posts[0].detail.optionId === P.posts[1].detail.optionId ? '' : `判${P.judged} 交${sent(P)}`; },
    '回应丢了再交': async (P) => { P.net = ['lost']; await push(P, P.right); await Q.go(1500); return ''; },
    '晚到': async (P) => { P.net = [{ late: 12000 }]; await push(P, P.right); await Q.go(15000); return ''; },
    '错的晚到': async (P) => { P.net = [{ late: 12000 }]; await push(P, 0); await Q.go(16000); if (!await push(P, P.right)) return '再答交不出去'; return ''; },
    '错过一次退出重进': async (P) => { await push(P, 0); await Q.go(7000); await P.close(); await Q.go(900); P.open = true; P.put(); await Q.go(2600); if (!P.kid()) return '重进没出来'; return await push(P, P.right) ? '' : '重进交不出去'; },
    '在等时退出重进': async (P) => { P.net = [{ late: 3000 }]; await push(P, P.right); await Q.go(300); await P.close(); P.open = true; P.put(); await Q.go(6000); return ''; },
    '开着档案关掉再答': async (P) => { if (!P.press((s) => s === P.s.data.q.file, P.s)) return P.s.data.q.file ? '按钮点不到' : '没有档案按钮'; await Q.go(300); const c = P.s.selectComponent('.qs__sheet'); if (!c) return '档案没开'; P.press((s) => s === '收起', c); await Q.go(300); if (P.s.selectComponent('.qs__sheet')) return '档案关不掉'; return await push(P, P.right) ? '' : '交不出去'; },
    '退出重进后图没了': async (P) => { if (P.s.data.kind !== 'image') { await push(P, P.right); return ''; } await push(P, 0); await Q.go(7000); await P.close(); await Q.go(900); P.open = true; P.put(); await Q.go(2600); P.s.onLost(); await Q.go(2000); if (P.got.some((x) => x.type === 'fallback')) return '新画面崩了，退回旧面板'; return await push(P, P.right) ? '' : '交不出去'; },
    '图没了': async (P) => { if (P.s.data.kind !== 'image') { await push(P, P.right); return ''; } P.s.onLost(); await Q.go(1500); return /^choice/.test(P.s.data.kind) && await push(P, P.right) ? '' : '换不成选择 ' + P.s.data.kind; },
    '结论慢': async (P) => { if (!await push(P, 0)) return '交不出去 ' + P.ph(); await Q.go(12000); const w = `${P.s.data.phase}/${P.s.data.st.wait}`; if (w !== 'judging/true') return '等的时候是 ' + w; if (P.posts.length > 1) return '重复交'; P.kit = P.later; P.put(); await Q.go(7000); return P.s.data.phase === 'play' && await push(P, P.right) ? (await Q.go(500), P.kit = P.later, P.put(), await Q.go(200), '') : '等完没放开 ' + P.s.data.phase; },
  };
  for (const form of Object.keys(FORM)) for (const look of LOOKS) for (const run of Object.keys(RUNS)) for (const how of ['whole', 'dice']) {
    n += 1; Q.reset(); Q.mode.gl = true; const slow = run === '结论慢' ? 1 : 0, P = page(form, look, { how, slow }); let r = '';
    try { await Q.go(2800); if (!P.kid()) r = '没出来 ' + P.s.data.kind; else r = await RUNS[run](P); if (!r) { const d = await fin(P); if (d !== 1) r = `没完成（${d}）外壳=${P.ph()}/${P.s.data.phase} 交${P.posts.length} 判${P.judged}`; } if (run !== '错满三次' && P.wrongs > (/错|退出重进后/.test(run) || slow ? 1 : 0)) r += ` 多扣，共错 ${P.wrongs}`; if (Q.errs.length) r += ' ' + Q.errs[0]; } catch (e) { r = '抛错 ' + e.stack.split('\n').slice(0, 3).join(' '); }
    P.kill(); if (Q.left().length) r += ` 留了${Q.left().length}个定时器`; if (r) note(`${form} ${run} ${how}：${r}`, look);
  }
  // 画布拿不到
  for (const form of ['四张图', '没图']) for (const look of LOOKS) { Q.reset(); Q.mode.node = false; const P = page(form, look, { leave: false }); await Q.go(5000); say(`画布拿不到 ${form} ${look}：${P.got.map((x) => x.type).join('→')} 种类=${P.s.data.kind} 按钮=${P.names().length}`); P.kill(); }
  Object.keys(bad).forEach((k) => say('✗ ' + k + '　' + bad[k].join())); say(`跑 ${n}，不对 ${Object.values(bad).reduce((s, x) => s + x.length, 0)}`); process.exit(0);
})();
