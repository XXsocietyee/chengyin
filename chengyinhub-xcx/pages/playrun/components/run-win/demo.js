// 每个状态的假数据，字段照 contract/dice-run v1 的一局状态。只有这里能造点数。
const die = (kind, need, n, total, o) => Object.assign({ kind, n, need, total, ok: total >= need, crit: n === 20, lucky: false, luck: 0, bonus: [], canReroll: false, rerolled: false, final: true }, o);
const run = (at, d, v) => ({ v: 1, enabled: true, pet: 'peng', sessionId: 'demo', stateVersion: v || 5, phase: d.canReroll ? 'ASK' : 'PLAY', start: at === 'start' ? d : die('start', 11, 12, 12), mid: at === 'mid' ? d : null, end: at === 'end' ? d : null });
const S = (at, d, more) => Object.assign({ show: true, look: 'stardust', pal: 'default', reduced: false, pet: 'peng', data: { at }, result: run(at, d) }, more);
module.exports = {
  开局大胜: S('start', die('start', 11, 19, 19)), 开局险胜: S('start', die('start', 11, 11, 11)), 开局险输: S('start', die('start', 11, 10, 10)), 开局惨败: S('start', die('start', 11, 3, 3)), 开局二十: S('start', die('start', 11, 20, 20)),
  路上大胜: S('mid', die('mid', 16, 18, 23)), 路上险胜: S('mid', die('mid', 16, 11, 16)), 路上险输: S('mid', die('mid', 16, 10, 15)), 路上惨败: S('mid', die('mid', 16, 2, 6)), 路上二十: S('mid', die('mid', 16, 20, 20)),
  路上幸运: S('mid', die('mid', 16, 2, 2, { ok: true, lucky: true, luck: 3 })), 路上满幸运: S('mid', die('mid', 16, 4, 4, { ok: true, lucky: true, luck: 5 })), 路上还能再掷: S('mid', die('mid', 16, 9, 14, { luck: 2, canReroll: true, final: false })), 重掷翻盘: S('mid', die('mid', 16, 15, 18, { rerolled: true })),
  结尾大胜: S('end', die('end', 22, 19, 28)), 结尾险胜: S('end', die('end', 22, 15, 22)), 结尾险输: S('end', die('end', 22, 14, 21)), 结尾惨败: S('end', die('end', 22, 3, 9)), 结尾二十: S('end', die('end', 22, 20, 20)), 结尾幸运: S('end', die('end', 22, 1, 1, { ok: true, lucky: true, luck: 2 })),
  减弱动态赢: S('mid', die('mid', 16, 13, 18), { reduced: true }), 减弱动态输: S('mid', die('mid', 16, 6, 10), { reduced: true }), 没开掷骰: { show: true, data: { at: 'mid' }, result: { v: 1, enabled: false } }
};
