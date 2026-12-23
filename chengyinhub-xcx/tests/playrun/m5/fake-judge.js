'use strict';
// 假判题器，只给自测和 demo 用，不进小程序包。逐项判直接用合同里的参考实现，和服务器同一套判法。
//   check(state, payload, answer) → 新的 state。state = {run, stop}；run.judges[站号] 和服务器回的一样，run.judge 是刚判的那一份
//   answer：match [[左,右]…] · sorting {cats:[箱id], placement:{条:箱}} · order [id…] · spell '渡口'
//   kit(kit, detail, key) → 新的 kit。整份交（选择、选图用 key={id}；逐项判全对以后不用 key）
const R = require('../../../../contract/dice-run/rules.js');
const EMPTY = { match: () => ({ pairs: [] }), sorting: () => ({ placement: {}, cats: {} }), order: () => ({ order: [] }), spell: () => ({ text: '' }) };

function check(state, payload, answer) {
  const kind = payload.pair ? 'match' : payload.rows ? 'sorting' : payload.text !== undefined ? 'spell' : 'order';
  const all = state.run.judges || {}, old = all[state.stop] || { stop: state.stop, kind, seq: 0, done: EMPTY[kind]() };
  const j = JSON.parse(JSON.stringify(old)), v = R.JUDGE[kind](answer, j.done, payload);
  Object.assign(j, { seq: j.seq + 1, bad: v.bad, result: v.bad.length ? 'wrong' : v.solved ? 'solved' : 'step' });
  return { run: Object.assign({}, state.run, { judge: j, judges: Object.assign({}, all, { [state.stop]: j }) }), stop: state.stop };
}

function kit(k, detail, key) {
  const ok = key && key.id !== undefined ? detail.optionId === key.id : true, next = Object.assign({}, k);
  if (!ok) next.attempts = (Number(k.attempts) || 0) + 1;
  else next[k.type === 'hangman' ? 'solved' : 'passed'] = true;
  if (detail.mode === 'pick') next.lastOptionId = detail.optionId;
  return next;
}

module.exports = { check, kit };
