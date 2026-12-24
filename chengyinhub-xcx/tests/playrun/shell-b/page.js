'use strict';
// 假故事页：把外壳状态机接到合同自带的假服务器上（contract/dice-run/mock-server.js，不掷骰的局 topicId=0）。只做 HOOK.md 写的事。
const { Machine } = require('../../../pages/playrun/components/q-shell/machine.js');
const { call } = require('../../../../contract/dice-run/mock-server.js');
const row = (...a) => a.map((id) => ({ id, label: id }));
const KIT = {
  match: { type: 'match', prompt: '各丢了什么？', left: row('a', 'b', 'c', 'd'), right: row('1', '2', '3', '4') },
  sorting: { type: 'classify', prompt: '分一分', bins: row('x', 'y', 'z'), items: row('a', 'b', 'c', 'd', 'e') },
  order: { type: 'sort', prompt: '先后是什么？', items: row('b', 'a', 'c', 'd') },
  pick: { type: 'qa', mode: 'pick', title: '哪一件？', options: [{ id: 'a', t: '甲' }, { id: 'b', t: '乙' }, { id: 'c', t: '丙' }] },
};
const URL = '/api/play/check/run/';
let users = 0;
/** o：limit 能用几次；reply(第几次 check) 回一份就用它顶替服务器；run 直接给定 */
function open(name, o = {}) {
  users += 1; const user = o.user || 'sb' + users, base = { topicId: 0, nodeId: '9004', limit: o.limit || 0 };
  let now = 1000; const st = { kit: { sessionId: 's1', nodeId: 9004, attempts: 0, failureSeq: 0, passed: false, ...KIT[name], ...o.kit }, node: '9004', checkFail: 0, noEntry: true, ...o.page };
  st.run = 'run' in o ? o.run : call(user, 'GET', URL + 'state', base).data;
  const m = o.m || Machine({ look: 'paper' }), P = { m, st, user, acts: [], fx: [], wait: 0 };
  const seq = () => ((st.run.judges || {})[9004] || { seq: 0 }).seq;
  P.pull = () => m.drain().forEach((e) => { P.fx.push(e); if (e.t === 'act') P.acts.push(e); });
  P.of = (t) => P.acts.filter((e) => e.type === t).map((e) => e.payload);
  P.push = (x, kit) => { Object.assign(st, x); if (kit) st.kit = { ...st.kit, ...kit }; m.update({ ...st }, now); P.pull(); };
  P.go = (ms) => { const end = now + ms; for (let i = 0; i < 9999; i++) { const d = m.due(); if (!d || d > end) break; const was = now; now = Math.max(now, d); m.tick(now); P.pull(); if (was === now && m.due() === d) break; } now = end; m.tick(now); P.pull(); };
  P.now = () => now; P.v = () => m.view();
  P.ans = (a) => { const r = m.answer(a, now); P.pull(); return r; };
  P.again = () => { const r = m.again(now); P.pull(); return r; };
  P.next = () => { const r = m.next(now); P.pull(); return r; };
  P.settle = () => { m.settle({ seq: P.v().receipt.seq }, now); P.pull(); };
  P.fail = (res) => P.push({ checkFail: st.checkFail + 1, checkErr: res, checkWait: 0 });
  /** 把最后那一次 check 送到服务器，回应交给外壳 */
  P.serve = () => { const c = P.of('check').pop(), res = call(user, 'POST', URL + 'check', { ...base, seq: seq(), wait: P.wait, payload: JSON.stringify(c.payload) }); if (res.errorCode === 'DR_WAIT') res.data = { wait: P.wait };   // 合同写了 data.wait，假服务器没带
    if (res.code === 200) P.push({ run: res.data }); else P.fail(res); return res; };
  P.close = () => { m.close(now); P.pull(); };
  P.reopen = (kit) => { P.close(); if (kit) st.kit = { ...st.kit, ...kit }; m.open({ ...st }, now); P.pull(); };
  m.open({ ...st }, now); P.pull(); return P;
}
module.exports = { open, KIT };
