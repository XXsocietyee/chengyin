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
  /* 封顶 +6 照合同第 10 节：先减生命，再减做成的事……；摸来的是花幸运换的，不受封顶。没配那六样的路线不封 */
  const cap = l => { l = l.map(b => Object.assign({}, b)); let over = o.d20 ? l.reduce((n, b) => n + (b.k === 'touch' ? 0 : b.n), 0) - 6 : 0; for (const k of ['hp', 'deed', 'side', 'clue', 'thought', 'mod']) for (let i = l.length - 1; i >= 0 && over > 0; i--) if (l[i].k === k && l[i].n > 0) { const n = Math.min(over, l[i].n); l[i].n -= n; over -= n; } return l.filter(b => b.n); };
  const bonus = at => {
    const b = []; for (let i = 0; i < s.stat.hp; i++) b.push({ k: 'hp', n: 1 });
    s.deeds.slice(-3).forEach(stop => b.push({ k: 'deed', n: 1, stop }));
    if (at === 'mid' && s.start && s.start.ok) b.push({ k: 'clue', n: 2 }); if (at === 'end' && s.sideDone) b.push({ k: 'side', n: 2 }); return cap(b.concat(at === 'start' ? [] : o.extra || []));
  };
  const die = at => {
    const two = o.mode ? [roll(), roll()] : null, n = two ? Math[o.mode === 'advantage' ? 'max' : 'min'](...two) : roll(), b = bonus(at), plus = b.reduce((a, c) => a + c.n, 0), luck = s.stat.luck, d = { kind: at, n, need: need[at], luck, bonus: b, crit: false, lucky: false }; if (two) Object.assign(d, { rolls: two, mode: o.mode, why: o.why }); if (o.d20) Object.assign(d, { nudges: 0, canNudge: false });
    if (o.d20 && n === 1 && luck < 1) Object.assign(d, { total: n + plus, ok: false, fumble: true }); else if (n === 20) Object.assign(d, { total: 20, ok: true, crit: true }); else if (n <= luck) Object.assign(d, { total: n, ok: true, lucky: true }); else Object.assign(d, { total: n + plus, ok: n + plus >= need[at] });
    return d;
  };
  const text = t => t.replace(/\{pet\}/g, PET[pet]);
  function state() {
    if (!o.old) ['mid', 'end'].forEach(k => { if (s[k]) s[k].canReroll = !s[k].final && s.stat.sta > 0; if (s[k] && o.d20) s[k].canNudge = !s[k].final && !s[k].fumble && s.stat.luck > 0 && s[k].need - s[k].total <= s.stat.luck; });
    const open = ['mid', 'end'].find(k => s[k] && !s[k].final), at = SLOT[o.kind], ahead = o.d20 && !s[at] && { ahead: Object.assign({ bonus: bonus(at) }, o.mode ? { mode: o.mode, why: o.why } : null) };
    return JSON.parse(JSON.stringify({
      v: 1, enabled: !o.off, pet, sessionId: 'demo', stateVersion: s.ver, phase: !s.start ? 'START' : !s.points ? 'POINTS' : open ? 'ASK' : s.end ? 'DONE' : 'PLAY',
      canRoll: o.kind === 'first' || open || (o.kind && s[SLOT[o.kind]]) ? '' : SLOT[o.kind] || '', stat: s.points ? s.stat : null, need, deeds: s.deeds, start: s.start, mid: s.mid, end: s.end,
      ...ahead, side: s.sideDone ? { done: true } : null, clue: s.start && s.start.ok ? o.clueText || '录音机底下压着半张船票，日期是十一年前的今天。' : null,
      say: { lead: '跟我摇骰子\n决定你的点数', start: o.kind === 'first' && o.say ? o.say : '掷到 11，我给你看样东西。', mid: o.kind === 'mid' && o.say ? o.say : o.long ? text('{pet}说那边好像有东西，灯一亮一灭的，要不要一起过去看看究竟是谁落下的？') : '那边好像有东西，要不要看看？', ...(o.kind === 'end' && o.say ? { end: o.say } : {}) }
    }));
  }
  function act(type, p) {
    log.push(type); p = p || {};
    if (type === 'start') { if (!s.start) { const n = roll(), base = Math.max(6, n); s.start = { kind: 'start', n, need: need.start, total: n, ok: n === 20 || n >= need.start, crit: n === 20, lucky: false, bonus: [], extra: base - n, base, canReroll: false, rerolled: false, final: true }; s.ver++; } return state(); }
    if (type === 'roll') { if (!s[p.at]) { const d = die(p.at); d.rerolled = false; if (o.old) { d.canReroll = !d.ok && s.stat.luck > 0; d.final = !d.canReroll; } else { d.rerolls = 0; d.final = d.ok; } s[p.at] = d; s.ver++; } return state(); }
    if (type === 'reroll' && !o.old) {
      const d = s[p.at]; if (!d || p.seq < d.rerolls) return state(); if (d.final) return { errorCode: 'DR_SETTLED' }; if (s.stat.sta < 1) return { errorCode: 'DR_NO_STA' };
      s.stat.sta--; const e = die(p.at); s[p.at] = Object.assign(e, { rerolled: true, rerolls: d.rerolls + 1, final: e.ok, first: { n: d.n, total: d.total, luck: d.luck } }); s.ver++; return state();
    }
    if (type === 'nudge') {      // 花 1 点幸运补 1 点。号对不上就是重发，不再扣
      const d = s[p.at]; if (!d || p.seq < d.nudges) return state(); if (d.final) return { errorCode: 'DR_SETTLED' }; if (s.stat.luck < 1 || d.need - d.total > s.stat.luck) return { errorCode: 'DR_NO_LUCK' };
      s.stat.luck--; d.nudges++; d.total++; const l = d.bonus.find(b => b.k === 'luck'); if (l) l.n++; else d.bonus.push({ k: 'luck', n: 1 }); d.ok = d.final = d.total >= d.need; s.ver++; return state();
    }
    if (type === 'ball') { s.stat.sta++; s.ver++; return state(); }      // 总控开恢复球、补 1 点那一段，这里当场补上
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

/* d20 的六样和差一点。加成合计不过 +6 */
const RAIN = { k: 'mod', n: -1, label: '地上有水' }, CUP = { k: 'mod', n: 2, label: '热茶暖手' }, NOTE = { k: 'thought', n: 1, label: '船票的日期' }, TWO = { d20: true, kind: 'mid', clue: false, deeds: [], stat: { hp: 2, sta: 4, luck: 0 } };
const MORE = {
  '原因': { ...TWO, extra: [CUP, RAIN], dice: [14] }, '原因多': { ...TWO, stat: { hp: 1, sta: 4, luck: 1 }, deeds: [1], clue: true, extra: [CUP, RAIN, NOTE, { k: 'touch', n: 2 }], dice: [12], mode: 'advantage', why: '灯还亮着' },
  '优势': { ...TWO, extra: [CUP], dice: [15, 6], mode: 'advantage', why: '灯还亮着' }, '劣势': { ...TWO, extra: [RAIN], dice: [15, 6], mode: 'disadvantage', why: '天黑了' },
  '扣': { ...TWO, extra: [RAIN, { k: 'touch', n: 2 }, NOTE], dice: [13] }, '三条': { kind: 'mid', dice: [9] }, '七条': { kind: 'end', d20: true, dice: [12], stat: { hp: 2, sta: 4, luck: 0 }, deeds: [1, 2], sideDone: true, extra: [RAIN, NOTE, CUP, { k: 'touch', n: 2 }, { k: 'mod', n: 1, label: '收着那封信' }] }, '一条': { ...TWO, stat: { hp: 4, sta: 4, luck: 0 }, dice: [13] }, '掷出1': { ...TWO, extra: [CUP], dice: [1] }, '差一点': { ...TWO, stat: { hp: 2, sta: 2, luck: 3 }, extra: [CUP], dice: [10] }, '差一点没体力': { ...TWO, stat: { hp: 2, sta: 0, luck: 3 }, extra: [CUP], dice: [10] }
};

/* ---------- 给 scripts/dice-shot 用的场景 ---------- */
let desk = null;                                                       // 正在演的那一局的假服务器
const reply = (run, a) => desk.act(a.type, a.payload);
const one = (c, more) => Object.assign({ component: true, props: ({ pet }) => { desk = createServer(Object.assign({ pet }, c)); return { run: desk.state(), data: { kind: c.kind, from: c.from || null, icons: c.icons || {} } }; } }, more);
const cast = type => [{ call: ['onCast'] }, { expect: 'act', type }, { server: reply }], SHOWN = { 'mid-again': 6200, 'mid-far': 5200, 'mid-near': 6200, 'mid-gold': 6200, 'mid-long': 6200, 'end-lose': 5600 };
const web = (c, more) => Object.assign({ go: [c.kind === 'first' ? 'start' : c.kind, String(c.dice[0])] }, more);
const scenes = {};
/* 前四个只是等着：开局、手里 1 样、3 样、7 样 */
scenes['开局'] = one({ kind: 'first', dice: [15] }, { at: [1200], proto: { go: ['start', '15'], wait: 1200 } });
[['1 样', { hp: 1, sta: 5, luck: 1 }, [], false], ['3 样', { hp: 1, sta: 5, luck: 3 }, [1], true], ['7 样', { hp: 3, sta: 5, luck: 5 }, [1, 2, 3], true]].forEach(([k, stat, deeds, clue]) => { const c = { kind: 'mid', dice: [18], stat, deeds, clue }; scenes[k] = one(c, { at: [1200], proto: web(c, { wait: 1200 }) }); });
Object.keys(CASES).forEach(k => {
  const c = CASES[k]; scenes[k] = one(c, { steps: [{ wait: 1800 }, ...cast(c.kind === 'first' ? 'start' : 'roll'), { wait: SHOWN[k] || 4200 }, { shot: '演完' }], proto: web(c, { cast: true, wait: SHOWN[k] || 4200 }) });
});
scenes['再掷'] = one(CASES['mid-again'], { steps: [{ wait: 1800 }, ...cast('roll'), { wait: 7000 }, { shot: '问你' }, { tap: '.dz__star2' }, { wait: 240 }, { shot: '烧掉' }, { wait: 1800 }, ...cast('reroll'), { wait: 4200 }, { shot: '再掷完' }] });
scenes['去摇球'] = one(Object.assign({}, CASES['mid-again'], { dice: [6], stat: { hp: 4, sta: 0, luck: 3 } }), { steps: [{ wait: 1800 }, ...cast('roll'), { wait: 7000 }, { shot: '没体力了' }, { tap: '.dz__star2' }, { expect: 'act', type: 'ball' }, { server: reply }, { wait: 200 }, { shot: '补上了' }] });
scenes['不肯重掷'] = one(CASES['mid-again'], { steps: [{ wait: 1800 }, ...cast('roll'), { wait: 7000 }, { tap: '.dz__quit' }, { expect: 'act', type: 'accept' }, { server: reply }, { wait: 200 }, { shot: '认了' }] });
scenes['断网'] = one(CASES['mid-win'], { steps: [{ wait: 1800 }, { call: ['onCast'] }, { expect: 'act', type: 'roll' }, { wait: 600 }, { call: ['fail', 'NET'] }, { wait: 1200 }, { shot: '回手里' }] });

/* 掷之前、滚着、停稳、问你，一样一个 */
const two = (k, steps, more) => { scenes[k] = one({ ...MORE[k], ...more }, { steps: [{ wait: 1500 }, ...steps] }); }, late = [{ wait: 6500 }, { shot: '问你' }];
two('原因', [{ shot: '掷之前' }]); two('原因多', [{ shot: '掷之前' }]);
['优势', '劣势'].forEach(k => two(k, [{ shot: '掷之前' }, ...cast('roll'), { wait: 900 }, { shot: '滚着' }, { wait: 1960 }, { shot: '停稳' }, { wait: 1600 }, { shot: '演完' }]));
two('扣', [{ shot: '掷之前' }, ...cast('roll'), { wait: 2650 }, { shot: '扣和加' }, { wait: 1800 }, { shot: '演完' }]);
/* 加成一条条来：net 200 毫秒回，之后按落定算 */
['三条', '七条', '一条'].forEach(k => two(k, [{ shot: '掷之前' }, ...cast('roll'), { wait: 2300 }, ...Array.from({ length: 24 }, (_, i) => [{ wait: 100 }, { shot: 'z' + String(i).padStart(2, '0') }]).flat()]));
scenes['七条大字'] = Object.assign({}, scenes['七条'], { wx: { getAppBaseInfo: () => ({ SDKVersion: '3.7.0', fontSizeSetting: 21 }) } });
two('掷出1', [...cast('roll'), { wait: 2350 }, { shot: '愣住' }, { wait: 450 }, { shot: '乐了' }, ...late]);
two('差一点', [...cast('roll'), ...late, { tap: '.add' }, { wait: 160 }, { shot: '飞过去' }, { expect: 'act', type: 'nudge' }, { server: reply }, { wait: 700 }, { shot: '补了一点' }, { tap: '.add' }, { expect: 'act', type: 'nudge' }, { server: reply }, { wait: 1700 }, { shot: '补够了' }]);
two('差一点没体力', [...cast('roll'), ...late]);

module.exports = { createServer, CASES, MORE, PET, scenes, one, reply };
