'use strict';
// 试玩用的假服务器:照合同 contract/dice-run 回应,全在手机里算,不发请求。
// 数和参考实现 contract/dice-run/rules.js 一样(单测拿它逐步对拍);试玩用不到的动作(小游戏、道具、换提示)不做。
// 「规则」来自正在填的 rules 和 question,没填完也能走。
const { isLetter } = require('../../../../utils/letter-pool.js');
const preview = require('../run-rules/preview.js');
const steps = require('../q-try/steps.js');
const BALL = { hits: 60, n: 1, wait: 12 };
const CAP = { hp: 5, sta: 10, luck: 5 };
const GRADED = ['choice', 'image', 'spell', 'order', 'match', 'sorting', 'estimate'];
const { NAME } = preview;

const str = v => (v == null ? '' : String(v));
const arr = v => (Array.isArray(v) ? v : []);
const copy = v => JSON.parse(JSON.stringify(v));
const int = (v, def) => (Number.isInteger(v) ? v : def);
const fail = code => { const e = new Error(code); e.code = code; return e; };
const petOf = p => (NAME[p] ? p : 'peng');

/** opt = {rules, question, pet, endingId, die:() => 1～20} */
function create(opt) {
  // 和正式开局一样，后续编辑只影响下一局。
  const c = copy(opt.rules || {}), side = c.side || {}, heal = c.heal || {}, q = copy(opt.question || null);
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
    lost: [], ver: 0, stops: cfg.afterStop + 1, now: 1, over: false, pet: null, start: null, points: null, stat: null, mid: null, end: null, branch: null,
    heals: { hp: 0, sta: 0 }, done: [], misses: {}, log: [], tally: { first: 0, wrong: 0, act: 0 }, judge: null, hit: false, reply: null, echo: [], word: '',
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
/** 能不能摸一件,同 rules.js 的 canTouch。试玩不做摸(没有宠物模式),所以没有摸过的站,「下一掷 +2」也总能得 */
const canTouch = r => !!r.points && r.now > 0 && !zero(r).length && r.stat.luck > 0;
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
  const gift = (r.rules.loseGive || {})[at];
  if (!r[at].ok && gift && str(gift.id).trim() && str(gift.name).trim()) {
    r.lost.push({ id: str(gift.id).trim(), name: str(gift.name).trim(), ...(gift.img ? { img: gift.img } : {}),
      from: at, stop: r.done[r.done.length - 1], stat: null, d: 0, in: 'bag' });
  }
  if (at === 'mid' && r.mid.ok && r.cfg.hasSide) r.branch = { tries: 0, hints: 0, done: !r.cfg.hasSideQuestion, step: r.q && r.q.kind === 'story' ? r.q.config.startStepId : '' };
}
/** 没过、还没认,差的点数不超过手里的幸运,才能花幸运补 */
const canNudge = (r, d) => !d.final && d.need - d.total <= r.stat.luck;
// 没过、还没认、还有体力,才能再掷
const again = (r, d) => d && Object.assign(d, { canReroll: !d.final && r.stat.sta > 0, nudges: d.nudges || 0, canNudge: canNudge(r, d) });
/** 想看掷过或没掷过时,挑一个真能这样的点数;先用原型的 18 和 6。怎么掷都一样的门槛,就给最接近的。 */
function pickDie(r, at, want) {
  const prev = r[at], list = at === 'start' ? [] : prev ? prev.bonus : bonus(r, at), luck = at === 'start' ? 0 : r.stat.luck;
  const all = (want ? [18] : [6]).concat(Array.from({ length: 20 }, (_, i) => (want ? 20 - i : i + 1)));
  const hit = all.find(n => { const v = result(n, needOf(r, at), plusOf(list), luck); return want ? v.ok && !v.lucky : !v.ok; });
  return hit || (want ? 20 : luck + 1);
}

/* ---------- 判题:答案只在这里 ---------- */
// 连线、分类、排序、选字做一步判一步,和主线试玩同一份 q-try/steps.js
const fold = (c, q) => { const k = str(c).normalize('NFKC'); return q.config.caseSensitive === true ? k : k.toLowerCase(); };
const bad = on => { if (on) throw fail('DR_BAD_REQUEST'); };
/** 排错以后看一眼大词:连着接得上的算一截,只说每一截头一条该在第几(合同第 9 节 peek);作者没填大词就没有 */
function peek(q, order, cuts) {
  const text = str(q.config.word).trim(), a = q.config.answerOrder;
  return text ? { text, at: [order[0]].concat(cuts).reduce((o, id) => Object.assign(o, { [id]: a.indexOf(id) }), {}) } : null;
}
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

const WHY = { wrong: '答错', clean: '一次答对', reroll: '重掷', heal: '撞回来的', nudge: '差一点，补上' };
/** 走一步,type 就是合同的接口名;stop 是「走完一站」(真的走站在现有接口里) */
function act(r, type, p0) {
  const p = p0 || {}, was = r.stat && Object.assign({}, r.stat), before = JSON.stringify(r, skipDie);
  core(r, type, p);
  if (was) {
    ['hp', 'sta', 'luck'].forEach(k => {
      const n = r.stat[k] - was[k], why = type === 'heal' || type === 'reroll' || type === 'nudge' ? type : k === 'sta' ? 'stop' : k === 'hp' ? 'wrong' : 'clean';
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
  if (['roll', 'reroll', 'nudge', 'accept'].indexOf(type) >= 0) bad(at !== 'mid' && at !== 'end');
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
    Object.assign(d, { rerolled: false, rerolls: 0, final: false });
    if (d.ok) settle(r, at);
  } else if (type === 'reroll') {
    const d = r[at];
    if (!d) throw fail('DR_ORDER');
    const seq = p.seq === undefined ? d.rerolls : p.seq;
    if (seq < d.rerolls) return;
    bad(seq > d.rerolls);
    if (d.final) throw fail('DR_SETTLED');
    if (r.stat.sta < 1) throw fail('DR_NO_STA');
    r.stat.sta -= 1;
    r[at] = Object.assign(roll(r, at, d.bonus.filter(b => b.k !== 'luck')), { rerolled: true, rerolls: d.rerolls + 1, final: false, first: { n: d.n, total: d.total, luck: d.luck } });
    if (r[at].ok) settle(r, at);
  } else if (type === 'nudge') { // 差一点:1 点幸运换总点数 +1,骰面不重判
    const d = r[at], n = d ? d.nudges || 0 : 0;
    if (!d) throw fail('DR_ORDER');
    if (p.seq < n) return;
    bad(p.seq !== n);
    if (d.final) throw fail('DR_SETTLED');
    if (!canNudge(r, d)) throw fail('DR_NO_LUCK');
    r.stat.luck -= 1;
    d.nudges = n + 1;
    d.total += 1;
    d.bonus = d.bonus.filter(b => b.k !== 'luck').concat({ k: 'luck', n: d.nudges });
    if (d.total >= d.need) { d.ok = true; settle(r, at); }
  } else if (type === 'accept') {
    if (!r[at]) throw fail('DR_ORDER');
    if (!r[at].final) settle(r, at);
  } else if (type === 'heal') {
    bad(['hp', 'sta', 'all'].indexOf(p.what) < 0);
    const seq = p.what === 'all' ? r.heals.hp + r.heals.sta : r.heals[p.what];
    if (p.seq < seq) return;
    bad(p.seq > seq);
    if (p.ball) {
      bad(p.what === 'all' || ![1, 2].includes(p.ball));
      const have = r.stat[p.what];
      if (have >= CAP[p.what] || (have && (p.ball === 2 || phase(r) !== 'PLAY'))) throw fail('DR_ORDER');
      r.stat[p.what] += BALL.n;
      r.heals[p.what] += 1;
      return;
    }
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
    bad(!r.q || !steps.JUDGE[r.q.kind] || p.stop !== 0);
    if (!r.branch) throw fail('DR_ORDER');
    const j = r.judge, seq = j ? j.seq : 0, pay = p.payload || {};
    if (r.branch.done || p.seq < seq || (j && j.result === 'solved')) return;
    bad(p.seq > seq);
    if (pay.again) { // 重新来过:判对的全拿掉
      r.judge = { stop: 0, kind: r.q.kind, seq: seq + 1, result: '', bad: [], done: steps.EMPTY[r.q.kind]() };
      r.reply = null;
      return;
    }
    const now = steps.check(r.q, j, 0, pay), no = now.result === 'wrong', eye = no && r.q.kind === 'order' ? peek(r.q, pay.order, now.bad) : null;
    delete now.peek;
    r.judge = eye ? Object.assign(now, { peek: eye }) : now;
    r.reply = no ? said(r.q, false) : null;
    if (no) wrong(r);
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
/** 掷骰的局每错一步都算一次:生命 −1、答错 +1(合同第 9 节) */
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
  const echo = r.mid && r.mid.final ? (c.sayEndIf || {})[r.mid.ok ? 'ok' : 'no'] : '';
  const end = str(echo).trim() || str(c.sayEnd).trim();
  // DiceRunView.say：到结尾才给台词，归零等待恢复也算轮到。
  const atEnd = r.end || (r.over && (r.mid ? r.mid.final : !hasMid(r)));
  const last = r.now || r.done[r.done.length - 1], j = r.judge && { stop: 0, kind: r.judge.kind, seq: r.judge.seq, result: r.judge.result, bad: r.judge.bad, done: r.judge.done };
  if (j && r.judge.peek) j.peek = r.judge.peek;
  const out = {
    v: 1, enabled: true, sessionId: r.start ? '1' : null, stateVersion: r.ver, pet: r.pet, phase: phase(r), canRoll: canRoll(r),
    road: { now: r.now, over: r.over, nodeId: String(last), chapterId: '1' }, answers: r.done.map(n => ({ stop: n, nodeId: String(n), kind: null, payload: null })),
    stat: r.stat, caps: CAP, zero: phase(r) === 'DONE' ? [] : zero(r), heals: r.heals, healTo: { ...r.cfg.heal, ball: BALL }, need: { start: r.cfg.startNeed, mid: r.cfg.midNeed, end: r.cfg.endNeed },
    place: { afterStop: r.cfg.afterStop, afterLine: int(c.afterLine, 1), afterChapter: str(c.afterChapter), afterKey: str(c.afterKey), ...(c.afterPara ? { afterPara: c.afterPara } : {}), quiet: arr(c.quietStops), noBall: arr(c.noBallStops) },
    start: die('start', r.start), suggest: phase(r) === 'POINTS' ? suggest(r.start.base) : null, mid: again(r, die('mid', r.mid)), end: again(r, die('end', r.end)),
    deeds: [], made: [], gifts: [], items: r.lost, passes: {}, swaps: 0, touched: [], next: 0, canTouch: canTouch(r), judge: j, judges: j ? { 0: j } : {}, words: r.word ? [{ stop: 0, text: r.word }] : [], log: r.log, tally: r.tally, misses: r.misses,
    say: { lead: say('lead', '跟我摇骰子\n决定你的点数'), start: say('sayStart', '掷到 ' + r.cfg.startNeed + '，我给你看样东西。'), mid: say('sayMid', '那边好像有东西，要不要看看？'), ...(end ? { end: atEnd ? end : '' } : {}) },
    hasClue: r.cfg.hasClue,
    clue: r.cfg.hasClue && (won(r.start) || won(r.mid)) ? str(c.clue) : null,
    miss: r.mid && r.mid.final && !r.mid.ok ? say('miss', '{pet}绕了一圈回来，什么也没找着。') : null,
    side: r.branch ? { title: r.side.title, lines: r.side.lines, tries: r.branch.tries, done: r.branch.done, hints: arr(r.q && r.q.hints).slice(0, r.branch.hints), hintLeft: r.cfg.sideHints - r.branch.hints, question: r.q ? safe(r) : null, reply: r.reply, gift: r.branch.done && r.side.gift ? r.side.gift : null } : null,
    ending: ending(r), echo: r.echo, card: r.end && r.end.final ? { serial: '000001', completedAt: '2026-12-23 20:15' } : null,
  };
  if (c.petStops) out.leg = r.over ? null : preview.leg(c, r.now);
  return JSON.parse(JSON.stringify(out).split('{pet}').join(NAME[petOf(r.pet || r.pick)]));
}

/** 直接站到某一步(原型看稿面板的「从哪儿看」):前面按普通的一局走过来。step = start | mid | side | zero | end;what = hp | sta */
function jump(r, step, what) {
  const own = r.die, fix = n => { r.die = () => n; };
  if (step !== 'start') {
    // 只配了线索时，开局没掷过才会出现路上那一掷。
    fix(step === 'mid' && !r.cfg.hasSide && r.cfg.hasClue ? r.cfg.startNeed - 1 : 15);
    act(r, 'start');
    act(r, 'points', suggest(r.start.base));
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
