/* 服务器字段 → 自己用的名字。合同是 contract/dice-run v1；字段改了只改这里。at：start 开局，mid 路上，end 结尾 */
function read(run, at) {
  if (!run || !run.enabled) return null;
  const d = run[at], stat = run.stat || {};
  return {version: +run.stateVersion || 0, luck: at === 'start' ? 0 : +stat.luck || 0, need: d && d.need || run.need && run.need[at] || 0, die: d && d.n ? {n: d.n, again: !!d.rerolled, crit: !!d.crit, key: at + (d.rerolled ? ':2:' : ':1:') + d.n} : null};
}
const ask = at => at === 'start' ? {type: 'start', payload: {}} : {type: 'roll', payload: {at}};
module.exports = {read, ask};
