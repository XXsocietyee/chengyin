'use strict';
// 普通主题次数用完，点「重新来过」（局号不变、版本加一）：题组件重没重开、页面记着的 kept 带没带回来、能不能从头做完。页面同一拍会再送一次提示的状态，所以 put 两次。QROOT=仓库 node again.js
process.env.QFAST = '1'; const Q = require('./qshell.js'), { finish } = require('./recheck.js'), { ANS } = Q;
const KEPT = { choice: { bad: ['o1'], on: [] }, image: { bad: { o1: true }, on: null }, spell: null, order: { order: ['a4', 'a3', 'a2', 'a1'] }, match: { slots: [3, 2, 1, 0] }, sorting: { placed: { i1: 'b2', i2: 'b2', i3: 'b2', i4: 'b2' }, lines: {} } };
(async () => {
  let n = 0, bad = 0;
  for (const look of ['stardust', 'paper', 'cyber', 'survival']) for (const name of Object.keys(KEPT)) for (const from of [[], [{ text: '故事里的一行。', x: 28, y: 300, w: 334, z: 17, lh: 30 }]]) {
    n += 1; Q.reset(); Q.mode.gl = true; const P = Q.page({ name, look, how: 'whole', from }), set = P.s.setProps.bind(P.s), act = P.act, kept = KEPT[name];
    P.s.setProps = (x) => set(Object.assign({}, x, { data: Object.assign({}, x.data, { kept }) }));
    P.act = (d) => { if (d.type === 'kitaction' && d.payload.action === 'retry') { P.asked = 1; setTimeout(() => { P.srv.kit = Object.assign({}, P.srv.kit, { version: 9, sessionId: P.kit.sessionId, attempts: 0 }); P.kit = Object.assign({}, P.srv.kit); P.put(); P.hints = []; P.put(); }, 60); return; } act(d); };
    await Q.go(4500); P.put(); const k0 = P.kid();
    P.kit = Object.assign({}, P.kit, { finished: true, terminal: true, sessionStatus: 'FAILED', canRetry: true }); P.put(); await Q.go(300); P.press((s) => s === '重新来过', P.s); await Q.go(200);
    const now = { 阶段: P.ph(), 重开: P.kid() !== k0, keep: P.s.data.keep }; await Q.go(2500); const end = await finish(P, ANS[name][0], 24);
    const r = !P.asked ? '没发重来' : now.阶段 !== 'play' ? '没回到能做' : !now.重开 ? '题组件没重开' : now.keep ? '上一轮的又带回来 ' + JSON.stringify(now.keep) : end !== 'done' ? '做不完 ' + end : P.wrongs ? '多扣 ' + P.wrongs : '';
    if (r) { bad += 1; console.log('✗', look, name, from.length ? '有进场' : '没进场', r); } P.kill();
  }
  console.log(`跑 ${n}，不对 ${bad}`); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log(e.stack.slice(0, 800)); process.exit(1); });
