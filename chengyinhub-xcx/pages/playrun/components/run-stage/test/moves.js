'use strict';
// 占位替身：真组件没合进来以前，用它发一样的事件。真组件的接口在各自的 HOOK.md / API.md。
const act = (text, name, payload) => ({ text, on: 'act', name, payload: payload || {} });
const done = (text, detail) => ({ text, on: 'done', detail: detail || {} });

function duel(data, run) {
  const at = data.kind === 'first' ? 'start' : data.kind;
  const d = run[at];
  if (!d) return [act('掷', at === 'start' ? 'start' : 'roll', at === 'start' ? {} : { at })];
  if (!d.final) return [d.canReroll ? act('再掷', 'reroll', { at }) : act('去摇球', 'ball', { what: 'sta' }), act('认了', 'accept', { at })];
  return [done('继续', { kind: data.kind, n: d.n, total: d.total, ok: d.ok })];
}

function quiz(data, run) {
  const { stop } = data;
  if (stop === 0 ? run.side && run.side.done : (run.answers || []).some((a) => a.stop === stop)) return [done('继续', { kind: data.kind || '' })];
  if (stop !== 0) return [act('答对', 'kitaction', { stop, right: true }), act('答错', 'kitaction', { stop, right: false }), act('关', 'close')];
  return ((data.kit || {}).options || []).map((o) => act(o.t, 'side', { optionId: o.id })).concat(act('关', 'close'));
}

const MOVES = {
  'run-duel': duel,
  'run-open': (d) => (d.step === 'after' ? [done('收下')] : []),
  'run-points': (d, run) => (run.stat ? [done('继续')] : [act('就这样分', 'points', run.suggest)]),
  'run-ball': (d, run) => (run.zero.length ? [act('撞满', 'heal', { what: run.zero.length > 1 ? 'all' : run.zero[0] })] : [done('继续')]),
  'run-pet': () => [act('宠物', 'pet.tap')],
  'run-pet-mode': (d, run) => (run.road.now && !run.deeds.includes(run.road.now) ? [act('玩赢', 'pet.play', { stop: run.road.now })] : []).concat(done('回到故事')),
  'q-shell': quiz,
  'run-feel': (d) => (d.event ? [done('', { id: d.event.id })] : []),
  'story-ending': (d) => (d.part === 'solo' ? [done('继续')] : [act('收下', 'memento')]),
  'run-passport': () => [act('分享', 'share'), act('再走一条线', 'again'), act('这一趟的记录', 'record')],
};
const moves = (part, data, run) => (run && MOVES[part] ? MOVES[part](data || {}, run) : []);

// 替身上写的字：只放服务器给的数
function lines(part, data, run) {
  if (!run) return [];
  if (part === 'run-duel') {
    const d = run[data.kind === 'first' ? 'start' : data.kind];
    return d ? [`${d.total}`, d.ok ? '过了' : '没过'] : (data.kind === 'first' ? run.say.lead : run.say[data.kind] || '最后一次，我陪你掷。').split('\n');
  }
  if (part === 'run-open') return data.step === 'after' ? [run.clue || String(run.start.base)] : [];
  if (part === 'run-points') { const v = run.stat || run.suggest; return [`生命 ${v.hp}`, `体力 ${v.sta}`, `幸运 ${v.luck}`]; }
  if (part === 'run-ball') return run.zero.map((k) => (k === 'hp' ? '生命 0' : '体力 0'));
  if (part === 'story-ending') return run.ending.lines;
  if (part === 'run-passport') return run.card ? [run.card.serial] : [];
  return [];
}

module.exports = { moves, lines };
