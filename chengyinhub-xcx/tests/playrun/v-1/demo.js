'use strict';
// 截图用的场景：真的外壳里装着真的题组件。名字 = 题-走到哪。walk.js 用它拼图，shot.js 也认。
const { open } = require('../m5-0/stage.js');
const V = require('./kits.js');
const M = require('../m5-0/kits.js');
const STOP = { picks: ['half', 'wait', 'wrong', 'right', 'off', 'over'] };
const mounted = (name, act) => (env) => {
  const q = V.KITS[name], long = act === 'long';
  M.KITS[name] = { kit: q.kit, ok: q.ok, no: q.no, key: {} };       // stage 按名字取题
  const P = open(env, { name, kit: long ? V.LONG[name] : {}, walk: true, entry: act === 'enter' });
  let fast = 0;
  P.judge = () => { const a = P.acts[P.acts.length - 1]; P.set(V.judge(name, P.kit, a.payload.detail, act === 'over' ? { tries: 1, reveal: true } : null)); };
  const shell = P.s, kid = () => P.kid();
  const tap = (i) => { const k = kid(); if (k.m) { k.m.choose(i); k.kick(); } else if (k.scene) k.scene.tap(i); else if (k.r) k.r.m.choose(i); };
  const each = (list, t) => { (Array.isArray(list) ? list : [list]).forEach((i, n) => P.at(t + n * 450, () => tap(i))); return t + 450 * (list.length || 1) + 500; };
  const t0 = act === 'enter' ? 9e9 : 3000;
  if (act === 'half' || act === 'long') { each(Array.isArray(q.right) ? q.right : q.wrong, t0); if (name === 'table') P.at(t0 - 300, () => { kid().m.strike(0); kid().kick(); }); }
  if (['wait', 'wrong', 'right', 'off', 'over', 'again'].includes(act)) {
    const t = each(act === 'right' || act === 'wait' || act === 'off' ? q.right : q.wrong, t0);
    P.at(t, () => shell.onGo());
    if (act === 'off') P.at(t + 300, () => P.fail()); else if (act !== 'wait') P.at(t + 300, () => P.judge());
    if (act === 'again') { const u = each(q.right, t + 5200); P.at(u, () => shell.onGo()); P.at(u + 300, () => P.judge()); }
  }
  void fast; void STOP; return P;
};
const AT = { open: [2800], enter: [400, 900, 1500], half: [5000], wait: [5600], wrong: [4900, 5300, 7500], right: [5400, 6200, 10500], off: [6500], over: [6000, 7600], again: [14000], long: [2800, 5000] };
const scenes = {};
Object.keys(V.KITS).forEach((name) => Object.keys(AT).forEach((act) => { scenes[`${name}-${act}`] = { at: AT[act], mount: mounted(name, act) }; }));
module.exports = { scenes };
