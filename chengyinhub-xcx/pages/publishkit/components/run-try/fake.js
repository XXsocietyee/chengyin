'use strict';
// 试玩用的假服务器:照合同 contract/dice-run 回应,全在手机里算,不发请求。
// 数和参考实现 contract/dice-run/rules.js 一样(单测拿它逐步对拍);试玩用不到的动作(小游戏、道具、换提示)不做。
// 「规则」来自正在填的 rules 和 question,没填完也能走。
const { isLetter } = require('../../../../utils/letter-pool.js');
const CAP = { hp: 5, sta: 10, luck: 5 };
const GRADED = ['choice', 'image', 'spell', 'order', 'match', 'sorting', 'estimate'];
const NAME = { peng: '阿蓬', douya: '豆芽', gudu: '咕嘟', mashu: '麻薯', mian: '绵绵' };

const str = v => (v == null ? '' : String(v));
const arr = v => (Array.isArray(v) ? v : []);
const copy = v => JSON.parse(JSON.stringify(v));
const int = (v, def) => (Number.isInteger(v) ? v : def);
const fail = code => { const e = new Error(code); e.code = code; return e; };
const petOf = p => (NAME[p] ? p : 'peng');

/** opt = {rules, question, pet, endingId, die:() => 1～20} */
function create(opt) {
  const c = opt.rules || {}, side = c.side || {}, heal = c.heal || {}, q = opt.question || null;
  const lines = arr(side.lines).filter(t => str(t).trim());
  const cfg = {
    startNeed: int(c.startNeed, 11), midNeed: int(c.midNeed, 16), endNeed: int(c.endNeed, 22), afterStop: Math.max(1, int(c.afterStop, 3)),
    heal: { hp: int(heal.hp, 2), sta: int(heal.sta, 3), hits: int(heal.hits, 3) },
    hasClue: !!str(c.clue).trim(), hasSide: !!(lines.length || str(side.title).trim() || str(side.gift).trim() || q), hasSideQuestion: !!q, sideHints: q ? arr(q.hints).length : 0,
    staStops: Array.isArray(c.staStops) ? c.staStops : null,
  };
  // 站数只要够走:骰子那一站,再加一站当终点
  return {
    cfg, rules: c, side: { title: str(side.title), lines, gift: str(side.gift) }, q, pick: opt.pet, endingId: opt.endingId == null ? null : opt.endingId, die: opt.die,
    ver: 0, stops: cfg.afterStop + 1, now: 1, over: false, pet: null, start: null, points: null, stat: null, mid: null, end: null, branch: null,
    heals: { hp: 0, sta: 0 }, done: [], misses: {}, log: [], tally: { first: 0, wrong: 0, act: 0 }, judge: null, reply: null, echo: [], word: '',
  };
}
const zero = r => (r.stat ? ['hp', 'sta'].filter(k => r.stat[k] === 0) : []);
const hasMid = r => r.done.indexOf(r.cfg.afterStop) >= 0 && (r.cfg.hasSide || (r.cfg.hasClue && !!r.start && !r.start.ok));
function phase(r) {
  if (!r.start) return 'START';
  if (!r.points) return 'POINTS';
  if ((r.mid && !r.mid.final) || (r.end && !r.end.final)) return 'ASK';
  return r.end ? 'DONE' : 'PLAY';
}
function canRoll(r) {
  if (phase(r) !== 'PLAY' || zero(r).length) return '';
  if (!r.mid && hasMid(r)) return 'mid';
  return r.over ? 'end' : '';
}
function suggest(total) {
  const v = { hp: Math.floor(total * 0.25 + 0.5), sta: 0, luck: Math.floor(total * 0.25 + 0.5) };
  v.sta = total - v.hp - v.luck;
  while (v.sta > CAP.sta) { v.sta -= 1; if (v.hp < CAP.hp) v.hp += 1; else v.luck += 1; }
  return v;
}
function bonus(r, at) {
  const out = Array.from({ length: r.stat.hp }, () => ({ k: 'hp', n: 1 }));
  if (at === 'mid' && r.start.ok) out.push({ k: 'clue', n: 2 });
  if (at === 'end' && r.branch && r.branch.done) out.push({ k: 'side', n: 2 });
  return out;
}
function result(n, need, plus, luck) {
  if (n === 20) return { total: 20, ok: true, crit: true, lucky: false };
  if (n <= luck) return { total: n, ok: true, crit: false, lucky: true };
  return { total: n + plus, ok: n + plus >= need, crit: false, lucky: false };
}
const needOf = (r, at) => (at === 'start' ? r.cfg.startNeed : at === 'mid' ? r.cfg.midNeed : r.cfg.endNeed);
const plusOf = list => list.reduce((s, b) => s + b.n, 0);
function roll(r, at, same) {
  const list = same || bonus(r, at), n = r.die(), need = needOf(r, at), luck = r.stat.luck;
  return Object.assign({ n, need, luck, bonus: list }, result(n, need, plusOf(list), luck));
}
function settle(r, at) {
  r[at].final = true;
  r[at].canReroll = false;
  if (at === 'mid' && r.mid.ok && r.cfg.hasSide) r.branch = { tries: 0, hints: 0, done: !r.cfg.hasSideQuestion, step: r.q && r.q.kind === 'story' ? r.q.config.startStepId : '' };
}
/** 想看掷过或没掷过时,挑一个真能这样的点数;先用原型的 18 和 6。怎么掷都一样的门槛,就给最接近的。 */
function pickDie(r, at, want) {
  const prev = r[at], list = at === 'start' ? [] : prev ? prev.bonus : bonus(r, at), luck = at === 'start' || prev ? 0 : r.stat.luck;
  const all = (want ? [18] : [6]).concat(Array.from({ length: 20 }, (_, i) => (want ? 20 - i : i + 1)));
  const hit = all.find(n => { const v = result(n, needOf(r, at), plusOf(list), luck); return want ? v.ok && !v.lucky : !v.ok; });
  return hit || (want ? 20 : luck + 1);
}

/* ---------- 判题:答案只在这里 ---------- */
const fold = (c, q) => { const k = str(c).normalize('NFKC'); return q.config.caseSensitive === true ? k : k.toLowerCase(); };
const sameIds = (a, b) => Array.isArray(a) && a.length === b.length && new Set(a).size === b.length && a.every(x => b.indexOf(x) >= 0);
const bad = on => { if (on) throw fail('DR_BAD_REQUEST'); };
const JUDGE = {
  match(q, done, p) {
    const pairs = q.config.pairs, extra = arr(q.config.extra), l = arr(p.pair)[0], k = arr(p.pair)[1];
    bad(!pairs.some(a => a[0] === l) || (!pairs.some(a => a[1] === k) && !extra.some(x => x.id === k)) || done.pairs.some(a => a[0] === l || a[1] === k));
    if (!pairs.some(a => a[0] === l && a[1] === k)) return { bad: [l, k] };
    done.pairs.push([l, k]);
    return { bad: [], solved: done.pairs.length === pairs.length };
  },
  sorting(q, done, p, j) {
    const cats = q.config.bins.map(b => b.id), answer = q.config.answer, left = q.config.items.map(x => x.id).filter(i => !done.placement[i]), n = j.round || 0;
    bad(p.cat !== cats[n] || !sameIds(p.rows, left) || !Array.isArray(p.in) || p.in.some(i => left.indexOf(i) < 0));
    const x = p.rows.find(i => (answer[i] === cats[n]) !== (p.in.indexOf(i) >= 0));
    if (x !== undefined) return { bad: [x] };
    p.in.forEach(i => { done.placement[i] = cats[n]; });
    j.round = n + 1;
    const last = n === cats.length - 2;
    if (last) p.rows.forEach(i => { if (!done.placement[i]) done.placement[i] = cats[n + 1]; });
    return { bad: [], solved: last };
  },
  order(q, done, p) {
    const a = q.config.answerOrder;
    bad(!sameIds(p.order, a));
    const x = p.order.filter((i, k) => k && a.indexOf(i) !== a.indexOf(p.order[k - 1]) + 1);
    if (x.length) return { bad: x };
    done.order = p.order.slice();
    return { bad: [], solved: true };
  },
  spell(q, done, p) {
    const a = Array.from(q.config.answer), t = Array.from(str(p.text));
    bad(t.length !== a.length);
    const x = t.map((ch, i) => (fold(ch, q) === fold(a[i], q) ? -1 : i)).filter(i => i >= 0);
    if (x.length) return { bad: x };
    done.text = p.text;
    return { bad: [], solved: true };
  },
};
const EMPTY = { match: () => ({ pairs: [] }), sorting: () => ({ placement: {} }), order: () => ({ order: [] }), spell: () => ({ text: '' }) };
/** 作者写的回话:答对以后 / 答错以后 */
const said = (q, right) => str(right ? q.ok : q.no).trim() || null;
/** 整份交:和现有玩法提交的一样。回 {right, reply, more} */
function whole(r, p) {
  const q = r.q, c = q.config;
  if (q.kit === 'qa') {
    const o = c.options.find(x => x.id === p.optionId);
    bad(!o);
    return { right: !!o.correct, reply: str(o.fb).trim() || said(q, !!o.correct) };
  }
  if (q.kind === 'story') {
    let last = null;
    arr(p.path || [p.optionId]).forEach(id => {
      const at = c.steps.find(s => s.id === r.branch.step), o = at && at.options.find(x => x.id === id);
      bad(!o);
      last = c.steps.find(s => s.id === o.nextStepId) || { body: '', options: [] };
      r.branch.step = last.id;
      r.echo.push({ stop: 0, text: o.label, after: str(last.body).split('\n').filter(Boolean) });
    });
    bad(!last);
    return { right: !last.options.length, reply: str(last.body) || null };
  }
  if (q.kind === 'spell') {
    const a = Array.from(c.answer), t = p.slots ? a.map((ch, i) => (p.slots[i] == null ? ch : p.slots[i])) : Array.from(str(p.text || p.input));
    return { right: t.length === a.length && t.every((ch, i) => fold(ch, q) === fold(a[i], q)) };
  }
  if (q.kind === 'order') return { right: JSON.stringify(p.order) === JSON.stringify(c.answerOrder) };
  if (q.kind === 'match') return { right: arr(p.pairs).length === c.pairs.length && c.pairs.every(a => p.pairs.some(b => b[0] === a[0] && b[1] === a[1])) };
  return { right: c.items.every(x => (p.placement || {})[x.id] === c.answer[x.id]) };
}

const WHY = { wrong: '答错', clean: '一次答对', reroll: '重掷', heal: '撞回来的' };
/** 走一步,type 就是合同的接口名;stop 是「走完一站」(真的走站在现有接口里) */
function act(r, type, p0) {
  const p = p0 || {}, was = r.stat && Object.assign({}, r.stat), before = JSON.stringify(r, skipDie);
  core(r, type, p);
  if (was) {
    ['hp', 'sta', 'luck'].forEach(k => {
      const n = r.stat[k] - was[k], why = type === 'heal' || type === 'reroll' ? type : k === 'sta' ? 'stop' : k === 'hp' ? 'wrong' : 'clean';
      if (n) r.log.unshift({ k, n, why, stop: type === 'stop' ? p.stop : 0, text: (WHY[why] || '走到第 ' + p.stop + ' 站') + (n > 0 ? ' +' : ' ') + n });
    });
    r.log.length = Math.min(r.log.length, 12);
  }
  if (JSON.stringify(r, skipDie) !== before) r.ver += 1;
  return state(r);
}
const skipDie = (k, v) => (k === 'rules' || k === 'q' || k === 'ver' ? undefined : v);
function core(r, type, p) {
  const at = p.at;
  if (['roll', 'reroll', 'accept'].indexOf(type) >= 0) bad(at !== 'mid' && at !== 'end');
  if (type === 'start') {
    if (r.start) return;
    const n = r.die(), need = r.cfg.startNeed, base = Math.max(6, n);
    r.start = { n, need, total: n, ok: n === 20 || n >= need, crit: n === 20, lucky: false, bonus: [], extra: base - n, base, canReroll: false, final: true };
    r.pet = petOf(p.pet || r.pick);
    return;
  }
  if (!r.start) throw fail('DR_ORDER');
  if (type === 'points') {
    if (r.points) return;
    const v = { hp: p.hp, sta: p.sta, luck: p.luck };
    if (!Object.keys(v).every(k => Number.isInteger(v[k]) && v[k] >= (k === 'luck' ? 0 : 1) && v[k] <= CAP[k]) || v.hp + v.sta + v.luck !== r.start.base) throw fail('DR_POINTS');
    r.points = v;
    r.stat = Object.assign({}, v);
    return;
  }
  if (!r.points) throw fail('DR_ORDER');
  if (type === 'stop') {
    if (r.done.indexOf(p.stop) >= 0) return;
    if (p.stop !== r.now) throw fail('DR_ORDER');
    r.done.push(p.stop);
    r.over = r.done.length === r.stops;
    r.now = r.over ? 0 : p.stop + 1;
    r.tally.act += 1;
    if (!r.over && (!r.cfg.staStops || r.cfg.staStops.indexOf(p.stop) >= 0)) r.stat.sta = Math.max(0, r.stat.sta - 1);
  } else if (type === 'roll') {
    if (r[at]) return;
    if (zero(r).length) throw fail('DR_ZERO');
    if (canRoll(r) !== at) throw fail('DR_ORDER');
    const d = r[at] = roll(r, at);
    Object.assign(d, { rerolled: false, final: false, canReroll: !d.ok && r.stat.luck > 0 });
    if (!d.canReroll) settle(r, at);
  } else if (type === 'reroll') {
    const d = r[at];
    if (!d) throw fail('DR_ORDER');
    if (d.rerolled) return;
    if (d.final) throw fail(d.ok || d.luck > 0 ? 'DR_SETTLED' : 'DR_NO_LUCK');
    r.stat.luck = 0;
    r[at] = Object.assign(roll(r, at, d.bonus), { rerolled: true, first: { n: d.n, total: d.total, luck: d.luck } });
    settle(r, at);
  } else if (type === 'accept') {
    if (!r[at]) throw fail('DR_ORDER');
    if (!r[at].final) settle(r, at);
  } else if (type === 'heal') {
    bad(['hp', 'sta', 'all'].indexOf(p.what) < 0);
    const seq = p.what === 'all' ? r.heals.hp + r.heals.sta : r.heals[p.what];
    if (p.seq < seq) return;
    bad(p.seq > seq);
    const list = zero(r).filter(k => p.what === 'all' || p.what === k);
    if (!list.length) throw fail('DR_ORDER');
    list.forEach(k => { r.stat[k] = Math.max(1, Math.min(5, r.cfg.heal[k])); r.heals[k] += 1; });
  } else if (type === 'hint') { // 支线的提示:不扣东西
    bad(p.stop !== 0);
    if (!r.branch) throw fail('DR_ORDER');
    if (p.seq < r.branch.hints) return;
    bad(p.seq > r.branch.hints);
    if (r.branch.done || r.branch.hints >= r.cfg.sideHints) throw fail('DR_ORDER');
    r.branch.hints += 1;
  } else if (type === 'check') {
    const f = r.q && JUDGE[r.q.kind];
    bad(!f || p.stop !== 0);
    if (!r.branch) throw fail('DR_ORDER');
    const j = r.judge || { stop: 0, kind: r.q.kind, seq: 0, result: '', bad: [], done: EMPTY[r.q.kind]() };
    if (r.branch.done || p.seq < j.seq || j.result === 'solved') return;
    bad(p.seq > j.seq);
    const v = f(r.q, j.done, p.payload || {}, j);
    r.judge = Object.assign(j, { seq: j.seq + 1, bad: v.bad, result: v.bad.length ? 'wrong' : v.solved ? 'solved' : 'step' });
    r.reply = v.bad.length ? said(r.q, false) : null;
    if (v.bad.length) wrong(r);
  } else if (type === 'side') {
    if (!r.branch || !r.q) throw fail('DR_ORDER');
    const b = r.branch, graded = GRADED.indexOf(r.q.kind) >= 0;
    if (b.done || p.seq < b.tries) return;
    bad(p.seq > b.tries);
    const v = whole(r, p.payload || {});
    b.tries += 1;
    r.reply = v.reply === undefined ? said(r.q, v.right) : v.reply;
    if (v.right) {
      b.done = true;
      if (b.tries === 1 && graded && !r.misses[0]) r.stat.luck = Math.min(CAP.luck, r.stat.luck + 1);
      if (r.q.kind === 'order') r.word = str(r.q.config.word);
    } else if (graded) wrong(r);
  } else bad(true);
}
function wrong(r) {
  r.tally.wrong += 1;
  r.misses[0] = (r.misses[0] || 0) + 1;
  r.stat.hp = Math.max(0, r.stat.hp - 1);
}

/* ---------- 下发:没到时候的不出现,题里没有答案 ---------- */
const spin = list => (list.length > 1 ? list.slice(1).concat(list[0]) : list.slice());
/** 候选字打乱:同一题每次一样 */
const mixed = list => list.map((c, i) => [(c.codePointAt(0) * 31 + i * 17) % 101, i, c]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
const only = list => list.map(x => ({ id: x.id, label: x.label }));
function safe(r) {
  const q = r.q, c = q.config, out = { kind: q.kind, kit: q.kit, config: {} };
  if (q.kit === 'qa') out.config = { mode: 'PICK', title: str(c.title), options: spin(c.options).map(o => Object.assign({ id: o.id, label: o.label }, o.img ? { img: o.img, alt: str(o.alt) } : {})) };
  if (q.kind === 'spell') {
    if (str(q.q).trim()) out.q = q.q;
    const a = Array.from(c.answer), format = arr(c.format);
    out.config = { inputMode: 'pool', pool: mixed(c.pool), slots: a.map((ch, i) => {
      const given = format.length === a.length && format[i] && format[i] !== '_';
      return !isLetter(ch) ? { i, kind: 'SEPARATOR', ch } : given ? { i, kind: 'PREFILLED', ch } : { i, kind: 'BLANK', ch: '' };
    }) };
  }
  if (q.kind === 'order') out.config = { prompt: str(c.prompt), items: only(spin(c.items)) };
  if (q.kind === 'match') out.config = { prompt: str(c.prompt), left: only(c.left), right: only(spin(c.right.concat(arr(c.extra)))) };
  if (q.kind === 'sorting') out.config = { prompt: str(c.prompt), bins: only(c.bins), items: only(c.items) };
  if (q.kind === 'story') {
    const s = c.steps.find(x => x.id === r.branch.step) || c.steps[0]; // 只给现在这一段,没走到的不下发
    out.config = { enabled: true, steps: [{ id: s.id, title: str(s.title) || r.side.title, body: str(s.body), terminal: false, options: only(s.options) }] };
  }
  return out;
}
function ending(r) {
  if (!r.end || !r.end.final) return null;
  const c = r.rules, id = r.endingId, own = arr(c.bad).find(b => b.endingId === id && arr(b.lines).length), clean = v => arr(v).filter(t => str(t).trim());
  if (r.end.ok) return { version: 'whole', endingId: id, replace: false, lines: clean(c.win) };
  if (own) return { version: 'regret', endingId: id, replace: true, lines: clean(own.lines) };
  return clean(c.lose).length ? { version: 'regret', endingId: id, replace: false, lines: clean(c.lose) } : { version: 'plain', endingId: id, replace: false, lines: [] };
}
/** 合同第 2 节那一整份 */
function state(r) {
  const c = r.rules, won = d => !!(d && d.final && d.ok), die = (kind, d) => (d ? Object.assign({ kind }, d) : null), say = (k, def) => (str(c[k]).trim() ? str(c[k]) : def);
  const last = r.now || r.done[r.done.length - 1], j = r.judge && { stop: 0, kind: r.judge.kind, seq: r.judge.seq, result: r.judge.result, bad: r.judge.bad, done: r.judge.done };
  const out = {
    v: 1, enabled: true, sessionId: r.start ? '1' : null, stateVersion: r.ver, pet: r.pet, phase: phase(r), canRoll: canRoll(r),
    road: { now: r.now, over: r.over, nodeId: String(last), chapterId: '1' }, answers: r.done.map(n => ({ stop: n, nodeId: String(n), kind: null, payload: null })),
    stat: r.stat, caps: CAP, zero: zero(r), heals: r.heals, healTo: r.cfg.heal, need: { start: r.cfg.startNeed, mid: r.cfg.midNeed, end: r.cfg.endNeed },
    place: { afterStop: r.cfg.afterStop, afterLine: int(c.afterLine, 1), afterChapter: str(c.afterChapter), afterKey: str(c.afterKey), quiet: arr(c.quietStops), noBall: arr(c.noBallStops) },
    start: die('start', r.start), suggest: phase(r) === 'POINTS' ? suggest(r.start.base) : null, mid: die('mid', r.mid), end: die('end', r.end),
    deeds: [], gifts: [], items: [], passes: {}, swaps: 0, judge: j, judges: j ? { 0: j } : {}, words: r.word ? [{ stop: 0, text: r.word }] : [], log: r.log, tally: r.tally, misses: r.misses,
    say: { lead: say('lead', '跟我摇骰子\n决定你的点数'), start: say('sayStart', '掷到 ' + r.cfg.startNeed + '，我给你看样东西。'), mid: say('sayMid', '那边好像有东西，要不要看看？'), end: say('sayEnd', '最后一次，我陪你掷。') },
    clue: r.cfg.hasClue && (won(r.start) || won(r.mid)) ? str(c.clue) : null,
    miss: r.mid && r.mid.final && !r.mid.ok ? say('miss', '{pet}绕了一圈回来，什么也没找着。') : null,
    side: r.branch ? { title: r.side.title, lines: r.side.lines, tries: r.branch.tries, done: r.branch.done, hints: arr(r.q && r.q.hints).slice(0, r.branch.hints), hintLeft: r.cfg.sideHints - r.branch.hints, question: r.q ? safe(r) : null, reply: r.reply, gift: r.branch.done && r.side.gift ? r.side.gift : null } : null,
    ending: ending(r), echo: r.echo, card: r.end && r.end.final ? { serial: '000001', completedAt: '2026-12-23 20:15' } : null,
  };
  return JSON.parse(JSON.stringify(out).split('{pet}').join(NAME[petOf(r.pet || r.pick)]));
}

/** 直接站到某一步(原型看稿面板的「从哪儿看」):前面按普通的一局走过来。step = start | mid | side | zero | end;what = hp | sta */
function jump(r, step, what) {
  const own = r.die, fix = n => { r.die = () => n; };
  if (step !== 'start') {
    fix(15);
    act(r, 'start');
    act(r, 'points', suggest(15));
    while (r.now <= r.cfg.afterStop && r.now) { act(r, 'stop', { stop: r.now }); if (r.stat.sta < 3) r.stat.sta = 3; } // 路长的也别在半路上归零
    if (step !== 'mid' && canRoll(r) === 'mid') { fix(20); act(r, 'roll', { at: 'mid' }); }
    if (step === 'end') { if (r.branch) r.branch.done = true; act(r, 'stop', { stop: r.now }); }
    if (step === 'zero') r.stat[what === 'sta' ? 'sta' : 'hp'] = 0;
    r.log = [];
  }
  r.die = own;
  return state(r);
}

module.exports = { CAP, NAME, create, act, state, jump, pickDie, suggest };
