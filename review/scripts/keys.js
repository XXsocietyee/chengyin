'use strict';
// 键盘来字的选字、带图的排序。真外壳、真组件，键盘事件直接叫组件的接线函数。QROOT=合好的仓库 node keys.js [键盘|几何|排图]
process.env.QFAST = process.env.QFAST || '1'; process.env.QDPR = process.env.QDPR || '0.5'; process.env.QFRAME = process.env.QFRAME || '40';
const path = require('path'), Q = require('./qshell.js'), V = require(path.join(Q.XCX, 'tests/playrun/v-3/scenes.js')), { finish } = require('./recheck.js');
const LOOKS = ['stardust', 'paper', 'cyber', 'survival'], say = (...a) => console.log(' ', ...a), ev = (value) => ({ detail: { value } });
const gap = (k) => ({ currentTarget: { dataset: { k } } }), BOARD = V.BOARD, ANY = V.ANY;
const bad = {}; let n = 0; const note = (k, l) => { (bad[k] = bad[k] || []).push(l); };
/** 打一句、收键盘、点一下匾 */
async function type(P, word, o) { const k = P.kid(); if (!k || !k.play) return; k.onGap(gap(0)); await Q.go(60); k.onKeys(ev('')); k.onKeysHigh({ detail: { height: 300 } }); const L = Array.from(word); for (let i = 0; i < L.length; i += 1) { k.onType(ev(L.slice(0, i + 1).join(''))); await Q.go(120); } if (o === '不收') return; k.onKeysHigh({ detail: { height: 0 } }); k.onKeysOff(ev(word)); await Q.go(300); if (o === '不摸') return; await Q.go(700); if (P.kid() && P.kid().play) P.kid().onGap(gap(-1)); await Q.go(1600); }
const S = {}, posts = (P) => P.posts.filter((p) => !(p.type === 'kit' && P.run)).length || P.posts.length;   // 逐项判全对以后还有一次整份补交，不算
S.键盘 = async () => {
  const T = { 打字题: { raw: ANY, ok: '渡口', no: '桥头', serve: (k, d, P) => { const ok = d.input.trim() === '渡口'; if (!ok) P.wrongs += 1; return Object.assign({}, k, { version: k.version + 1, attempts: (k.attempts || 0) + 1, passed: ok, acceptedInput: ok ? d.input : '', feedback: ok ? '对了' : '不对' }); } },
    逐字: { raw: BOARD, ok: '物领', no: '物山', answer: '失物招领处', serve: (k, d, P) => { const s = Object.keys(d.slots || {}).map((i) => d.slots[i]).join(''), ok = s === '物领' || s === '失物招领处'; if (!ok) P.wrongs += 1; return Object.assign({}, k, { version: k.version + 1, solved: ok, feedback: ok ? '对了' : '', wrongFeedback: ok ? '' : '不对', slots: ok ? k.slots.map((x, i) => ({ i, kind: x.kind === 'BLANK' ? 'FILLED' : x.kind, ch: Array.from('失物招领处')[i] })) : k.slots }); } } };
  const RUN = {
    直接对: async (P, t) => { await type(P, t.ok); }, 错了再改: async (P, t) => { await type(P, t.no); await Q.go(6500); if (P.ph() !== 'play') return '错完没放开 ' + P.ph(); await type(P, t.ok); return posts(P) === 2 ? '' : '交了 ' + P.posts.length; },
    键盘没收: async (P, t) => { await type(P, t.ok, '不收'); await Q.go(6000); if (P.posts.length) return '键盘开着就交了'; const k = P.kid(); k.onKeysOff(ev(t.ok)); await Q.go(4000); if (P.posts.length) return '没摸过就交了'; k.onGap(gap(-1)); await Q.go(1600); return posts(P) === 1 ? '' : '交了 ' + P.posts.length; },
    输入法没选定: async (P, t) => { const k = P.kid(); k.onGap(gap(0)); k.onKeys(ev('')); k.onPick(); k.onType(ev('du')); k.onType(ev('du kou')); k.onGap(gap(-1)); k.play.board.down(195, 330); k.play.board.up(); await Q.go(4000); if (P.posts.length) return '没选定就交了'; if (k.play.model.text) return '拼音落到匾上了'; k.onPicked(ev(t.ok)); k.onKeysOff(ev(t.ok)); await Q.go(900); k.onGap(gap(-1)); await Q.go(1600); return posts(P) === 1 ? '' : '交了 ' + P.posts.length; },
    断网再交: async (P, t) => { P.net = ['cut']; await type(P, t.ok); if (P.ph() !== 'off') return '断网后是 ' + P.ph(); if (P.kid().play.model.text !== t.ok) return '字没了'; if (!P.press((s) => s === '再交一次', P.s)) return '没有再交一次'; await Q.go(3000); return JSON.stringify(P.posts[0].detail || P.posts[0].payload) === JSON.stringify(P.posts[1].detail || P.posts[1].payload) ? '' : '两次交的不一样'; },
    晚到: async (P, t) => { P.net = [{ late: 12000 }]; await type(P, t.ok); await Q.go(15000); },
    打一半退出重进: async (P, t) => { await type(P, t.ok, '不摸'); await P.close(); await Q.go(900); P.open = true; P.put(); await Q.go(2600); const x = P.kid().play.model.text; if (x !== t.ok) return `打好的字没了（剩「${x}」）`; P.kid().onGap(gap(-1)); await Q.go(1600); return posts(P) === 1 ? '' : '交了 ' + P.posts.length; },
    打多了: async (P, t) => { await type(P, t.ok + '上'); return ''; },
  };
  for (const name of Object.keys(T)) for (const look of LOOKS) for (const how of ['dice', 'plain', 'whole']) for (const run of Object.keys(RUN)) {
    const t = T[name]; if (run === '打多了' && name === '打字题') continue; n += 1; Q.reset(); Q.mode.gl = run === '打一半退出重进' && !process.env.NOGL; const P = Q.page({ name: name === '逐字' ? 'hangman' : 'spell', look, how, raw: Object.assign({ sessionId: 's' }, t.raw), serve: t.serve, answer: t.answer }); let r = '';
    try { await Q.go(3000); if (!P.kid() || !P.kid().play) r = '没出来'; else r = await RUN[run](P, t) || ''; if (!r) { for (let i = 0; i < 1200 && !P.done.length; i += 1) { if (P.ph() === 'read') P.press((s) => s === '继续', P.s); await Q.go(20); } if (P.done.length !== 1) r = `没完成 外壳=${P.ph()} 交=${JSON.stringify(P.posts.map((p) => p.detail || p.payload))}`; } if (P.wrongs > (run === '错了再改' ? 1 : 0)) r += ` 多扣，共错${P.wrongs}`; if (Q.errs.length) r += ' ' + Q.errs[0]; await Q.go(1500); } catch (e) { r = '抛错 ' + e.stack.split('\n').slice(0, 3).join(' '); }
    if (!r && look === 'paper' && run === '直接对') say(`交的：${name} ${how} ${JSON.stringify(P.posts.map((p) => p.detail || p.payload))}`); P.kill(); if (r) note(`${name} ${run} ${how}：${r}`, look);
  }
};
// 键盘弹起来：匾抬多高，会不会压到题面、提示；匾露全没有
// 窗口大小整个进程只读一次，一次只量一种：QWH='[[宽,高,键盘,底边]]'
S.几何 = async () => {
  const w0 = global.wx.getWindowInfo, rows = {};
  for (const [w, h, kb, safe] of (process.env.QWH ? JSON.parse(process.env.QWH) : [[320, 568, 253, 0]])) for (const look of (process.env.QLOOK || LOOKS.join()).split(',')) for (const [nm, raw] of [['打字', ANY], ['逐字', BOARD], ['逐字40', V.MAX]]) for (const stem of [32, 64, 130]) {
    global.wx.getWindowInfo = () => Object.assign(w0(), { windowWidth: w, windowHeight: h, screenHeight: h, statusBarHeight: h > 800 ? 47 : 20, safeArea: { bottom: h - safe } });
    const m0 = global.wx.getMenuButtonBoundingClientRect; global.wx.getMenuButtonBoundingClientRect = () => ({ left: w - 94, top: h > 800 ? 51 : 26, bottom: h > 800 ? 83 : 58, right: w - 7, width: 87, height: 32 });
    Q.reset(); Q.mode.gl = false; const P = Q.page({ name: 'spell', look, how: 'whole', stem, raw: Object.assign({ sessionId: 's' }, raw) }); await Q.go(2500); const k = P.kid();
    if (k && k.play) { const { B } = k.play.state(), D = B.RW / B.W, a = k.data.area; k.onKeys(ev('')); k.onKeysHigh({ detail: { height: kb } }); const up = k.high, top = B.y + B.py / D - up, foot = B.y + (B.py + B.ph) / D - up, F = P.s.data.f, over = Math.round(F.qTop + Math.min(stem, F.qMax) - top);   // 题面真正的底边
      const c = `${w}×${h} 键盘${kb} ${nm} 题面${stem}高`; if (foot > h - kb) (rows[c + '：匾底被键盘盖住 ' + Math.round(foot - h + kb)] = rows[c + '：匾底被键盘盖住 ' + Math.round(foot - h + kb)] || []).push(look); if (over > 0) (rows[`${c}：匾抬 ${up}，盖住题面 ${over}`] = rows[`${c}：匾抬 ${up}，盖住题面 ${over}`] || []).push(look); n += 1; } else note('没出来 ' + w + nm, look);
    P.kill(); global.wx.getMenuButtonBoundingClientRect = m0;
  } global.wx.getWindowInfo = w0; Object.keys(rows).forEach((k) => say(k + '　' + rows[k].join()));
};
// 排序带图：好的、下得慢、一直不来、下坏了（缩略图坏原图好 / 都坏）
S.排图 = async () => {
  const pics = Q.K.KITS.order.kit.items.map((x, i) => Object.assign({}, x, i === 1 ? {} : { img: `https://sample.test/${x.id}.jpg` }));
  const M = { 好: (s) => [20, 1], 慢五秒: () => [5000, 1], 不来: () => [0, 0], 都坏: () => [20, -1], 缩略图坏: (s) => [20, /\?|x-oss|resize|!/.test(s) ? -1 : 1], 一张坏: (s) => [20, /a3/.test(s) ? -1 : 1] };
  const make = Q.canvasOf; let rule = null; make.hook = (im) => { let src = ''; Object.defineProperty(im, 'src', { get: () => src, set(v) { src = v; const [ms, k] = rule(String(v)); if (k) setTimeout(() => (k > 0 ? im.onload && im.onload() : im.onerror && im.onerror()), ms); } }); };
  for (const m of Object.keys(M)) for (const look of LOOKS) for (const how of ['dice', 'whole']) for (const run of ['直接对', '错了再对', '断网', '晚到', '排一半退出重进', '换签名']) {
    rule = M[m]; n += 1; Q.reset(); Q.mode.gl = false; const P = Q.page({ name: 'order', look, how, kit: { items: pics } }), [ok, no] = Q.ANS.order, h = Q.handOf(P); let r = '';
    try { await Q.go(3200); if (!P.kid() || !P.kid().game) r = '没出来'; else {
      if (run === '错了再对') { await h(P, no); await Q.go(8000); } if (run === '断网') P.net = ['cut']; if (run === '晚到') P.net = [{ late: 12000 }];
      if (run === '排一半退出重进') { await h(P, no, false); await Q.go(500); const o1 = P.kid().game.model.order().join(); await P.close(); await Q.go(900); P.open = true; P.put(); await Q.go(3000); const o2 = P.kid().game.model.order().join(); if (o1 !== o2) r = `排到一半的没了 ${o1} → ${o2}`; }
      if (run === '换签名') { await h(P, no, false); await Q.go(500); const g = P.kid().game; P.kit = Object.assign({}, P.kit, { items: pics.map((x) => (x.img ? Object.assign({}, x, { img: x.img + '?sign=2' }) : x)) }); P.put(); await Q.go(500); if (P.kid().game !== g) r = '换了签名就重来'; }
      if (!r) { const e = await finish(P, ok, 24); if (e !== 'done') r = '做不完 ' + e; else if (P.wrongs > (run === '错了再对' ? 1 : 0)) r = '多扣'; const last = P.posts[P.posts.length - 1], d = last && (last.detail || last.payload); if (!r && JSON.stringify(d.order) !== JSON.stringify(ok)) r = '交的不对 ' + JSON.stringify(d); }
    } if (Q.errs.length) r += ' ' + Q.errs[0]; } catch (e) { r = '抛错 ' + e.stack.split('\n').slice(0, 3).join(' '); }
    P.kill(); if (r) note(`排图 ${m} ${how} ${run}：${r}`, look);
  }
};
(async () => { for (const k of (process.argv[2] || Object.keys(S).join()).split(',')) { console.log('## ' + k); await S[k](); } Object.keys(bad).forEach((k) => say('✗ ' + k + '　' + bad[k].join())); say(`跑 ${n}，不对 ${Object.values(bad).reduce((s, x) => s + x.length, 0)}`); process.exit(0); })();
