/* 每个状态的假数据。字段照 contract/dice-run v1；只有这里可以造点数。
   reply(state, n, lateMs)：假装服务器过了一会儿才回。 */
const run = (o = {}) => ({v: 1, enabled: true, stateVersion: 3, pet: 'peng', stat: {hp: 3, sta: 6, luck: 3}, need: {start: 11, mid: 16, end: 22}, start: null, mid: null, end: null, ...o});
const die = (kind, n, o = {}) => ({kind, n, need: {start: 11, mid: 16, end: 22}[kind], total: n, ok: n === 20, crit: n === 20, lucky: false, luck: 0, bonus: [], canReroll: false, rerolled: false, final: true, ...o});
const base = {show: true, look: 'stardust', pal: 'default', reduced: false, pet: 'peng', petName: ''};
const states = {
  '开局，等你扔': {...base, run: run({stateVersion: 0, stat: null}), data: {at: 'start'}},
  '路上，三颗幸运': {...base, run: run(), data: {at: 'mid'}},
  '路上，一颗幸运': {...base, run: run({stat: {hp: 3, sta: 6, luck: 1}}), data: {at: 'mid'}},
  '结尾，满五颗幸运': {...base, run: run({stat: {hp: 4, sta: 4, luck: 5}}), data: {at: 'end'}},
  '已经掷完': {...base, run: run({mid: die('mid', 14)}), data: {at: 'mid'}},
  '掷完是 20': {...base, run: run({mid: die('mid', 20)}), data: {at: 'mid'}},
  '重掷，幸运烧光': {...base, run: run({stateVersion: 5, stat: {hp: 3, sta: 6, luck: 0}, mid: die('mid', 9, {rerolled: true})}), data: {at: 'mid'}},
  '减弱动态': {...base, reduced: true, run: run(), data: {at: 'mid'}},
  '没开掷骰': {...base, run: {v: 1, enabled: false}, data: {at: 'start'}}
};
const answer = (state, n, o) => { const at = state.data.at; return {...state.run, stateVersion: state.run.stateVersion + 1, [at]: die(at, n, o)}; };
const reply = (state, n = 1 + Math.floor(Math.random() * 20), late = 600) => new Promise(res => setTimeout(() => res(answer(state, n)), late));
module.exports = {states, answer, reply};
