'use strict';
// 限时、重新来过、次数用完的样子。真外壳、真题组件，kit 和 run 照故事页那样给：
//   node chengyinhub-xcx/scripts/dice-shot/shot.js chengyinhub-xcx/tests/playrun/shell-b/shot --out /tmp/a
const { open, KITS } = require('../../m5-0/stage.js');
const dot = (env) => (env.look === 'stardust' || env.look === 'survival' ? 'choice-dot' : 'choice');
/** 不掷骰的局 */
function plain(env, name, kit) {
  const P = open(env, { name, kit: { sessionId: 's9', ...kit } }), run = (j) => ({ v: 1, enabled: false, judges: j ? { 9004: { nodeId: '9004', kind: name, ...j } } : {} }); let st = { run: run(), fail: 0, err: null };
  const put = (x) => { st = { ...st, ...x }; P.s.setProps({ run: st.run, data: { kit: P.kit, node: '9004', checkFail: st.fail, checkErr: st.err, hintOn: true, hints: [], from: [] } }); }; put({});
  return Object.assign(P, { judge: (j) => put({ run: run(j) }), refuse: (err) => put({ fail: st.fail + 1, err }), over: (k) => { P.kit = { ...P.kit, ...k }; put({}); } });
}
const DONE = { pairs: [['l1', 'r1'], ['l3', 'r3']] };
const slipped = (env) => { const P = plain(env, 'match'); P.judge({ seq: 2, result: 'step', bad: [], done: DONE }); P.at(300, () => P.answer({ pairs: [['l2', 'r4']] })); P.at(500, () => P.judge({ seq: 3, result: 'wrong', bad: ['l2', 'r4'], done: DONE, text: '再看看他少了什么。' })); P.at(900, () => P.settle({})); return P; };
module.exports = { scenes: {
  限时: { at: [2600], mount: (env) => plain(env, 'match', { limitSeconds: 48 }) },
  限时句号: { at: [3600], mount: (env) => plain(env, dot(env), { limitSeconds: 128 }) },
  时间到: { at: [4800], mount: (env) => { const P = plain(env, 'order', { limitSeconds: 2 }); P.at(2600, () => P.over({ terminal: true, canRetry: true, sessionStatus: 'EXPIRED' })); return P; } },
  重新来过: { at: [1700], mount: slipped },
  冷却: { at: [1900], mount: (env) => { const P = slipped(env); P.at(1200, () => { P.s.onAgain(); P.refuse({ errorCode: 'DR_WAIT', data: { wait: 8 } }); }); return P; } },
  次数用完: { at: [4000], mount: (env) => { const k = dot(env), P = plain(env, k); P.at(300, () => P.answer(KITS[k].wrong)); P.at(500, () => P.over({ attempts: 1, finished: true, terminal: true, canRetry: true, sessionStatus: 'FAILED', feedback: KITS[k].no })); P.at(1500, () => P.settle({})); return P; } },
  次数用完继续: { at: [4000], mount: (env) => { const P = plain(env, 'order'); P.at(300, () => P.answer(KITS.order.wrong)); P.at(500, () => P.over({ attempts: 1, finished: true, feedback: KITS.order.no })); P.at(1500, () => P.settle({})); return P; } },
} };
