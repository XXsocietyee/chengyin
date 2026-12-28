'use strict';
/* 小游戏本体在 subpackagePass/pet-games（与护照同一分包；避免把 subpackagePlaykit 顶过 signup 页预下载 2MB 上限）。
   这里保留同步的代号表与 can(leg)，启动小游戏前用 load() 异步取回并绑定 cam / things / cube。 */
const IDS = ['turn', 'code', 'strike', 'catch', 'hide', 'toss', 'hop', 'pose', 'fit', 'light', 'watch', 'dice', 'd20', 'ask'];
const SET = new Set(IDS);
let mod = null, pending = null;
function bindDeps(m) {
  if (!m || typeof m.bind !== 'function') return m;
  const C = require('../cam.js'), T = require('../things.js'), { cube } = require('../die.js');
  m.bind({ C, T, cube });
  return m;
}
function load() {
  if (mod) return Promise.resolve(mod);
  if (pending) return pending;
  const run = typeof require.async === 'function'
    ? () => require.async('../../../../../subpackagePass/pet-games/index.js')
    : () => Promise.resolve().then(() => require('../../../../../subpackagePass/pet-games/index.js'));
  pending = Promise.resolve().then(run).then((m) => { mod = bindDeps(m); return mod; }, (e) => { pending = null; throw e; });
  return pending;
}
const has = (id) => SET.has(id);
const list = () => IDS.slice();
const get = (id) => (mod ? mod.get(id) : null);
const validAsk = (items, key) => (Array.isArray(items) ? items : []).filter((it) => it && typeof it[key] === 'string' && it[key].trim());
const can = (leg) => {
  if (!leg || !SET.has(leg.play)) return false;
  if (mod) return mod.can(leg);
  if (leg.play === 'ask') return validAsk(leg && leg.ask && leg.ask.items, 'q').length > 0;
  return true;
};
module.exports = { has, get, list, can, load };
