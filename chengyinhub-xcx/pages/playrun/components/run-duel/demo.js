/* 每个状态的假数据，和一台假服务器（规则照合同 contract/dice-run v1）。只有这里可以造点数。
   样例用《最后一件失物》。正式代码不引用这个文件。 */
'use strict';
const SLOT = { first: 'start', mid: 'mid', end: 'end' };
const NEED = { start: 11, mid: 16, end: 22 };
const PET = { peng: '阿蓬', douya: '豆芽', gudu: '咕嘟', mashu: '麻薯', mian: '绵绵' };

function createServer(o) {
  o = o || {};
  const need = Object.assign({}, NEED, o.need), dice = (o.dice || []).slice(), pet = o.pet || 'peng', log = [];
  let seed = o.seed || 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const roll = () => (dice.length ? dice.shift() : 1 + Math.floor(rnd() * 20));
  const s = { ver: 1, stat: Object.assign({ hp: 4, sta: 6, luck: 3 }, o.stat), deeds: o.deeds || [1, 2], start: null, mid: null, end: null, sideDone: !!o.sideDone, points: o.kind !== 'first' };
  if (o.kind !== 'first') s.start = { n: 12, need: need.start, total: 12, ok: o.clue !== false, crit: false, lucky: false, bonus: [], extra: 0, base: 12, canReroll: false, rerolled: false, final: true };
  const bonus = at => {
    const b = []; for (let i = 0; i < s.stat.hp; i++) b.push({ k: 'hp', n: 1 });
    s.deeds.slice(-3).forEach(stop => b.push({ k: 'deed', n: 1, stop }));
    if (at === 'mid' && s.start && s.start.ok) b.push({ k: 'clue', n: 2 }); if (at === 'end' && s.sideDone) b.push({ k: 'side', n: 2 }); return b;
  };
  const die = at => {
    const n = roll(), b = bonus(at), plus = b.reduce((a, c) => a + c.n, 0), luck = s.stat.luck, d = { kind: at, n, need: need[at], luck, bonus: b, crit: false, lucky: false };
    if (n === 20) Object.assign(d, { total: 20, ok: true, crit: true }); else if (n <= luck) Object.assign(d, { total: n, ok: true, lucky: true }); else Object.assign(d, { total: n + plus, ok: n + plus >= need[at] });
    return d;
  };
  const text = t => t.replace(/\{pet\}/g, PET[pet]);
  function state() {
    const open = ['mid', 'end'].find(k => s[k] && !s[k].final);
    return JSON.parse(JSON.stringify({
      v: 1, enabled: !o.off, pet, sessionId: 'demo', stateVersion: s.ver, phase: !s.start ? 'START' : !s.points ? 'POINTS' : open ? 'ASK' : s.end ? 'DONE' : 'PLAY',
      canRoll: o.kind === 'first' || open || (o.kind && s[SLOT[o.kind]]) ? '' : SLOT[o.kind] || '', stat: s.points ? s.stat : null, need, deeds: s.deeds, start: s.start, mid: s.mid, end: s.end,
      side: s.sideDone ? { done: true } : null, clue: s.start && s.start.ok ? '录音机底下压着半张船票，日期是十一年前的今天。' : null,
      say: { lead: '跟我摇骰子\n决定你的点数', start: '掷到 11，我给你看样东西。', mid: o.long ? text('{pet}说那边好像有东西，灯一亮一灭的，要不要一起过去看看究竟是谁落下的？') : '那边好像有东西，要不要看看？', end: '最后一次，我陪你掷。' }
    }));
  }
  function act(type, p) {
    log.push(type); p = p || {};
    if (type === 'start') { if (!s.start) { const n = roll(), base = Math.max(6, n); s.start = { kind: 'start', n, need: need.start, total: n, ok: n === 20 || n >= need.start, crit: n === 20, lucky: false, bonus: [], extra: base - n, base, canReroll: false, rerolled: false, final: true }; s.ver++; } return state(); }
    if (type === 'roll') { if (!s[p.at]) { const d = die(p.at); d.rerolled = false; d.canReroll = !d.ok && s.stat.luck > 0; d.final = !d.canReroll; s[p.at] = d; s.ver++; } return state(); }
    if (type === 'reroll') { const d = s[p.at]; if (d && !d.rerolled && !d.final) { s.stat.luck = 0; s[p.at] = Object.assign(die(p.at), { rerolled: true, canReroll: false, final: true, first: { n: d.n, total: d.total, luck: d.luck } }); s.ver++; } return state(); }
    if (type === 'accept') { const d = s[p.at]; if (d && !d.final) { d.final = true; d.canReroll = false; s.ver++; } return state(); }
    return state();
  }
  return { act, state, log, raw: s };
}

/* 名字 → 怎么摆。dice 是接下来依次掷出的点数 */
const CASES = {
  'first-win': { kind: 'first', dice: [15] }, 'first-edge': { kind: 'first', dice: [11] }, 'first-lose': { kind: 'first', dice: [4] }, 'first-20': { kind: 'first', dice: [20] },
  'mid-win': { kind: 'mid', dice: [18] }, 'mid-leap': { kind: 'mid', dice: [9] }, 'mid-near': { kind: 'mid', dice: [7] }, 'mid-far': { kind: 'mid', dice: [4], deeds: [], stat: { hp: 2, sta: 4, luck: 3 }, clue: false },
  'mid-lucky': { kind: 'mid', dice: [2] }, 'mid-20': { kind: 'mid', dice: [20] }, 'mid-noluck': { kind: 'mid', dice: [5], stat: { hp: 3, sta: 4, luck: 0 } }, 'mid-gold': { kind: 'mid', dice: [6, 14], deeds: [], stat: { hp: 5, sta: 4, luck: 5 }, clue: false },
  'mid-again': { kind: 'mid', dice: [6, 14] }, 'mid-long': { kind: 'mid', dice: [6], long: true },
  'end-win': { kind: 'end', dice: [18], sideDone: true, deeds: [1, 2, 4] }, 'end-leap': { kind: 'end', dice: [14], sideDone: true, stat: { hp: 5, sta: 2, luck: 1 }, deeds: [1, 2, 4] },
  'end-lose': { kind: 'end', dice: [5] }, 'end-20': { kind: 'end', dice: [20], sideDone: true }, 'end-lucky': { kind: 'end', dice: [1] }
};
module.exports = { createServer, CASES, PET };
