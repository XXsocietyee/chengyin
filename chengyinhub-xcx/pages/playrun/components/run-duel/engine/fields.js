/* 服务器字段 → 这个组件自己用的名字。合同 contract/dice-run/ v1，只在这一处翻。 */
'use strict';
const { WHY } = require('../../../core/pet-words.js');
const ORDER = { hp: 0, deed: 1, clue: 2, side: 3, thought: 4, mod: 5, touch: 6, luck: 7 };
const NEED = { first: 'start', mid: 'mid', end: 'end' };
const SLOT = NEED;
/* 作者没写时服务器给的那句（合同第 8 节）。一字不差才当成没写，换成手机自己的话 */
const STOCK = { start: n => `掷到 ${n}，我给你看样东西。`, mid: () => '那边好像有东西，要不要看看？', end: () => '最后一次，我陪你掷。' };

const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
const tidy = (list, lead) => brief((Array.isArray(list) ? list : []).filter(b => b && b.n)
  .map((b, i) => ({ k: b.k, n: b.n, i, label: b.label, stop: b.stop }))
  .sort((a, b) => (ORDER[a.k] === undefined ? 1 : ORDER[a.k]) - (ORDER[b.k] === undefined ? 1 : ORDER[b.k]) || a.i - b.i)
  .reduce((l, b) => { const label = String(b.label || WHY[b.k] || ''), same = l.find(a => a.k === b.k && a.label === label && a.n > 0 === b.n > 0); if (same) same.n += b.n; else l.push({ k: b.k, n: b.n, label }); if (b.stop != null) (same || l[l.length - 1]).stop = b.stop; return l; }, []), lead);   // 同一样合成一条
/* 按大小排，最多露 FEW 条（为什么掷两颗那条也算，lead 是 1），其余并成一条「其他」；只多出一条就不并。一样大的先露扣的。
   扣的在前：先扣再加，过门槛那一颗才准。花幸运补的不并，外面要按它认 */
const FEW = 4;
function brief(all, lead) {
  const luck = all.filter(b => b.k === 'luck'), l = all.filter(b => b.k !== 'luck').sort((a, b) => Math.abs(b.n) - Math.abs(a.n) || a.n - b.n), rest = l.length + lead > FEW + 1 ? l.splice(FEW - lead) : [], n = rest.reduce((s, b) => s + b.n, 0);
  return l.concat(n ? { k: 'rest', n, label: '其他' } : [], luck).sort((a, b) => (a.n > 0) - (b.n > 0));
}
/* 为什么掷两颗，也写在宠物旁边那几行里 */
const tell = q => (q && q.why ? { t: q.why, up: q.mode[0] === 'a', n: q.mode[0] === 'a' ? '↑' : '↓' } : null);
/* 它那颗上写几、旁边挂几：骰子上没有比 20 大的数，大于 20 就写 18，差的挂在旁边 */
const rivalOf = need => (need > 20 ? { n: 18, more: '+' + (need - 18) } : { n: need, more: '' });
const twin = d => (/^(dis)?advantage$/.test(d.mode) ? { mode: d.mode, why: d.why } : { mode: '' });

/* 一颗骰子。没有掷过返回 null */
function readDie(d) {
  if (!d || typeof d.n !== 'number') return null;
  const r = d.rolls || [];
  return {
    ...twin(d), other: r[1] ? r[r[0] === d.n ? 1 : 0] : 0, fumble: !!d.fumble && !d.ok, canNudge: !!d.canNudge, nudges: num(d.nudges, 0),   // other：两颗里没取的那颗
    n: d.n, need: num(d.need, 0), total: num(d.total, d.n), ok: !!d.ok, crit: !!d.crit, lucky: !!d.lucky,
    luck: num(d.luck, 0), bonus: tidy(d.bonus, tell(twin(d)) ? 1 : 0), canReroll: !!d.canReroll, rerolled: !!d.rerolled, times: num(d.rerolls, d.rerolled ? 1 : 0), many: typeof d.rerolls === 'number',   // many：新后端，一次花 1 点体力、能掷好几次；没有这个数的旧后端还是花光幸运、只掷一次
    final: d.final !== false,
    extra: num(d.extra, 0), base: num(d.base, 0)
  };
}

/* 还没掷的时候，手里有哪些加成：照合同第 3 节摆出来给玩家看。只摆样子，算数以回执为准 */
function preview(run, kind) {
  if (!run || kind === 'first' || !run.stat) return [];
  const out = [];
  out.push({ k: 'hp', n: num(run.stat.hp, 0) }, { k: 'deed', n: Math.min(3, (run.deeds || []).length), stop: run.deeds && run.deeds.length ? Math.max(...run.deeds) : undefined });
  if (kind === 'mid' && run.start && run.start.ok) out.push({ k: 'clue', n: 2 });
  if (kind === 'end' && run.side && run.side.done) out.push({ k: 'side', n: 2 });
  return tidy(out, 0);
}

/* 整份一局状态。error 不为空就是没拿到（断网、超时、DR_xxx） */
function read(raw, kind) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.error || raw.errorCode) return { error: String(raw.errorCode || raw.error) };
  if (raw.enabled === false) return { off: true };
  if (raw.enabled === undefined && raw.stateVersion === undefined) return null;
  const say = raw.say || {}, slot = SLOT[kind], a = raw.canRoll === slot && raw.ahead || (raw[slot] || {}).ahead, ahead = a ? { bonus: tidy(a.bonus, tell(twin(a)) ? 1 : 0), ...twin(a) } : null;
  const need = num(raw.need && raw.need[slot], 0), stock = say[slot] || '';
  const own = stock === STOCK[slot](need) ? '' : stock;
  return {
    sid: raw.sessionId == null ? '' : String(raw.sessionId), ver: num(raw.stateVersion, 0), phase: raw.phase || '',
    canRoll: kind === 'first' ? raw.phase === 'START' : raw.canRoll === slot,
    luck: kind === 'first' ? 0 : num(raw.stat && raw.stat.luck, 0), sta: num(raw.stat && raw.stat.sta, 0),
    need, die: readDie(raw[slot]), ahead, hand: ahead ? ahead.bonus : preview(raw, kind),
    lead: kind === 'first' ? say.lead || '' : '', say: kind === 'first' && need ? own.replace(/\d+/, String(need)) : own, stock, won: !!(raw.start && raw.start.ok), clue: raw.clue || '', pet: raw.pet || ''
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
module.exports = { tell, rivalOf, read, readDie, preview, ask, ORDER };
