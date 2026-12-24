/* 服务器字段 → 这个组件自己用的名字。合同 contract/dice-run/ v1，只在这一处翻。 */
'use strict';
const ORDER = { hp: 0, deed: 1, clue: 2, side: 3, thought: 4, mod: 5, touch: 6, luck: 7 };
const NEED = { first: 'start', mid: 'mid', end: 'end' };
const SLOT = NEED;
/* 作者没写时服务器给的那句（合同第 8 节）。一字不差才当成没写，换成手机自己的话 */
const STOCK = { start: n => `掷到 ${n}，我给你看样东西。`, mid: () => '那边好像有东西，要不要看看？', end: () => '最后一次，我陪你掷。' };

const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
const tidy = list => (Array.isArray(list) ? list : []).filter(b => b && b.n)
  .map((b, i) => ({ k: b.k, n: b.n, stop: b.stop || 0, i, label: b.label }))
  .sort((a, b) => (a.n > 0) - (b.n > 0) || (ORDER[a.k] === undefined ? 1 : ORDER[a.k]) - (ORDER[b.k] === undefined ? 1 : ORDER[b.k]) || a.i - b.i)
  .map(b => Object.assign({ k: b.k, n: b.n, stop: b.stop }, b.label ? { label: String(b.label) } : null));   // 扣的在前：先扣再加，过门槛那一颗才准
/* 加的、扣的各算一样，分开摆 */
const key = b => b.k + (b.n < 0 ? '-' : '');
/* 掷之前宠物旁边那几行：有原因的里面最要紧的两样，再加为什么掷两颗。up 是往好的那边 */
const tell = q => (!q ? [] : q.bonus.filter(b => b.label).sort((a, b) => Math.abs(b.n) - Math.abs(a.n)).slice(0, 2).map(b => ({ t: b.label, n: (b.n > 0 ? '+' : '−') + Math.abs(b.n), up: b.n > 0 })).concat(q.mode && q.why ? { t: q.why, n: q.mode === 'advantage' ? '↑' : '↓', up: q.mode === 'advantage' } : []));
const twin = d => ({ mode: /^(dis)?advantage$/.test(d.mode) ? d.mode : '', why: d.why ? String(d.why) : '' });

/* 一颗骰子。没有掷过返回 null */
function readDie(d) {
  if (!d || typeof d.n !== 'number') return null;
  const r = Array.isArray(d.rolls) && d.rolls.length > 1 ? d.rolls : null;
  return {
    ...twin(d), other: r ? r[r[0] === d.n ? 1 : 0] : 0, fumble: !!d.fumble && !d.ok, canNudge: !!d.canNudge, nudges: num(d.nudges, 0),   // other：两颗里没取的那颗
    n: d.n, need: num(d.need, 0), total: num(d.total, d.n), ok: !!d.ok, crit: !!d.crit, lucky: !!d.lucky,
    luck: num(d.luck, 0), bonus: tidy(d.bonus), canReroll: !!d.canReroll, rerolled: !!d.rerolled, times: num(d.rerolls, d.rerolled ? 1 : 0), many: typeof d.rerolls === 'number',   // many：新后端，一次花 1 点体力、能掷好几次；没有这个数的旧后端还是花光幸运、只掷一次
    final: d.final !== false,
    extra: num(d.extra, 0), base: num(d.base, 0)
  };
}

/* 还没掷的时候，手里有哪些加成：照合同第 3 节摆出来给玩家看。只摆样子，算数以回执为准 */
function preview(run, kind) {
  if (!run || kind === 'first' || !run.stat) return [];
  const out = [];
  for (let i = 0; i < num(run.stat.hp, 0); i++) out.push({ k: 'hp', n: 1, stop: 0 });
  (run.deeds || []).slice().sort((a, b) => a - b).slice(-3).forEach(stop => out.push({ k: 'deed', n: 1, stop }));
  if (kind === 'mid' && run.start && run.start.ok) out.push({ k: 'clue', n: 2, stop: 0 });
  if (kind === 'end' && run.side && run.side.done) out.push({ k: 'side', n: 2, stop: 0 });
  return out;
}

/* 整份一局状态。error 不为空就是没拿到（断网、超时、DR_xxx） */
function read(raw, kind) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.error || raw.errorCode) return { error: String(raw.errorCode || raw.error) };
  if (raw.enabled === false) return { off: true };
  if (raw.enabled === undefined && raw.stateVersion === undefined) return null;
  const say = raw.say || {}, slot = SLOT[kind], a = raw[slot] && raw[slot].ahead, ahead = a ? { bonus: tidy(a.bonus), ...twin(a) } : null;
  return {
    sid: raw.sessionId == null ? '' : String(raw.sessionId), ver: num(raw.stateVersion, 0), phase: raw.phase || '',
    canRoll: kind === 'first' ? raw.phase === 'START' : raw.canRoll === slot,
    luck: kind === 'first' ? 0 : num(raw.stat && raw.stat.luck, 0), sta: num(raw.stat && raw.stat.sta, 0),
    need: num(raw.need && raw.need[NEED[kind]], 0), die: readDie(raw[slot]), ahead, hand: ahead ? ahead.bonus : preview(raw, kind),
    lead: kind === 'first' ? say.lead || '' : '', say: say[slot] === STOCK[slot](num(raw.need && raw.need[slot], 0)) ? '' : say[slot] || '', stock: say[slot] || '', won: !!(raw.start && raw.start.ok), clue: raw.clue || '', pet: raw.pet || ''
  };
}

/* 要发给服务器的事。名字和接口一样 */
const ask = {
  roll: kind => (kind === 'first' ? { type: 'start', payload: {} } : { type: 'roll', payload: { at: SLOT[kind] } }),
  reroll: (kind, d) => ({ type: 'reroll', payload: d && d.many ? { at: SLOT[kind], seq: d.times } : { at: SLOT[kind] } }),
  nudge: (kind, d) => ({ type: 'nudge', payload: { at: SLOT[kind], seq: d.nudges } }),
  ball: () => ({ type: 'ball', payload: { what: 'sta' } }),
  accept: kind => ({ type: 'accept', payload: { at: SLOT[kind] } }),
  refresh: () => ({ type: 'refresh', payload: {} })
};
module.exports = { key, tell, read, readDie, preview, ask, ORDER };
