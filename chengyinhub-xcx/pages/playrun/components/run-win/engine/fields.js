/* 服务器的字段 → 输赢这一段自己用的名字。只在这一处翻，合同（contract/dice-run v1）改了只改这里。
   只读不判：ok、crit、lucky、total 都照服务器给的。 */
const AT = { first: 'start', start: 'start', mid: 'mid', end: 'end' };
function die(run, at) { const k = AT[at] || 'mid'; return run && run.enabled !== false && run[k] || null; }
function read(run, at) {
  const d = die(run, at); if (!d || !d.n) return null;
  return { kind: d.kind === 'start' ? 'first' : d.kind || (AT[at] === 'start' ? 'first' : at), n: d.n, need: d.need, total: d.total, ok: !!d.ok, crit: !!d.crit, lucky: !!d.lucky, luck: d.luck || 0, again: !!d.canReroll };
}
/* 认这一掷：重复的回执、迟到的回执都不再演 */
function key(run, at) { const d = die(run, at); return d && d.n ? [run.sessionId || '', at, d.rerolled ? 1 : 0].join('/') : ''; }
module.exports = { read, key };
