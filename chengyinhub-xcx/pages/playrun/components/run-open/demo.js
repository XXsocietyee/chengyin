// 单独跑用的假数据：每个状态一份。形状照合同 v1（contract/dice-run/samples.json），样例主题《最后一件失物》。点数只在这里造。
const CLUE = '录音机底下压着半张船票，日期是十一年前的今天。';
const LONG = '录音机底下压着半张船票，日期是十一年前的今天，背面有一行铅笔字：末班船，靠窗的座位，别等我。';
function run(o) {
  const q = Object.assign({ n: 14, ok: true, clue: CLUE, phase: 'POINTS', ver: 1, id: '9000001', suggest: undefined, stat: null }, o);
  const base = Math.max(6, q.n), h = Math.min(5, Math.floor(base * 0.25 + 0.5)), sg = { hp: h, luck: h, sta: base - 2 * h };
  while (sg.sta > 10) { sg.sta--; if (sg.hp < 5) sg.hp++; else sg.luck++; }
  const start = q.phase === 'START' ? null : { kind: 'start', n: q.n, need: 11, total: q.n, ok: q.ok, crit: q.n === 20, lucky: false, bonus: [], extra: Math.max(0, 6 - q.n), base, canReroll: false, final: true };
  return {
    v: 1, enabled: true, sessionId: q.phase === 'START' ? null : q.id, stateVersion: q.phase === 'START' ? 0 : q.ver, pet: null, phase: q.phase, canRoll: '', stat: q.stat,
    caps: { hp: 5, sta: 10, luck: 5 }, zero: [], start, suggest: q.phase === 'POINTS' ? (q.suggest === undefined ? sg : q.suggest) : null,
    say: { lead: '跟我摇骰子\n决定你的点数', start: '掷到 11，我给你看样东西。' }, clue: q.ok && start ? q.clue : null,
  };
}
const STATES = {
  请你掷: { run: run({ phase: 'START' }), data: { step: 'lead' } },
  赢了给线索: { run: run({ n: 14 }), data: { step: 'after' } },
  '掷出 20': { run: run({ n: 20 }), data: { step: 'after' } },
  赢了没线索: { run: run({ n: 15, clue: null }), data: { step: 'after' } },
  最长的线索: { run: run({ n: 12, clue: LONG }), data: { step: 'after' } },
  输了收回去: { run: run({ n: 8, ok: false }), data: { step: 'after' } },
  输了本来就没线索: { run: run({ n: 9, ok: false }), data: { step: 'after', hasClue: false } },
  '补到 6': { run: run({ n: 3, ok: false }), data: { step: 'after' } },
  '掷出 1': { run: run({ n: 1, ok: false }), data: { step: 'after' } },
};
module.exports = { run, STATES, CLUE, LONG };
