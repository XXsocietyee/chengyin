'use strict';
// 七种题的接口：现有玩法的 kit（pages/play/utils/playkit-view.js 产出）⇄ 新题组件。
// 纯函数，不判对错。交题有两条路：
//   via:'kit'   现有接口，detail 和现有 playkit-* 组件逐字段一样
//   via:'check' 逐项判，掷不掷骰都一样（合同 contract/dice-run/README.md 第 9 节），全部判对以后再走一次 via:'kit'

const KINDS = ['spell', 'order', 'match', 'image', 'sorting', 'story', 'choice', 'choice-dot', 'table'];
const DOT_LOOKS = ['stardust', 'survival'];   // 圆形句号；纸本、城市是竹简卷轴（业主 12-23，发布者不能选）
const FIXED = ['SEPARATOR', 'PREFILLED'];
const STEPS = ['match', 'sorting', 'order', 'spell'];   // 会逐项判的四种

/** 页面按路径更新时数组会变成 {0:…}，进来先归一 */
function toList(v) {
  if (Array.isArray(v)) return v;
  if (!v || typeof v !== 'object') return [];
  return Object.keys(v).filter((k) => /^\d+$/.test(k)).map(Number).sort((a, b) => a - b).map((k) => v[k]);
}
const str = (v) => (v == null ? '' : String(v));

/** 这个 kit 用哪种题；'' = 新题不接，照旧走现有组件 */
function kindOf(kit, look) {
  const k = kit || {};
  // 新输入要按局恢复。没有局号的旧调用（含支线）不接管这些变体。
  const live = !!k.sessionId;
  if (k.referenceUrl && !live) return '';
  if (k.type === 'qa') {
    if (k.audioUrl || k.imageUrl) return '';
    if (k.mode === 'type') {
      const pool = k.letterPool;
      return (pool ? toList(pool.chars).length && pool.answerLength > 0 : live) ? 'spell' : '';
    }
    if (k.mode !== 'pick') return '';
    if (tableOf(k)) return 'table';   // 表和选项对不上、又是多选的，照旧当普通选项
    const o = toList(k.options);
    if (o.length < 2 || o.some(x => !x)) return '';
    const pics = o.filter(x => x.img).length;
    if (pics) return live || (pics === o.length && pics <= 4) ? 'image' : '';
    return DOT_LOOKS.includes(look) ? 'choice-dot' : 'choice';
  }
  if (k.type === 'hangman') {
    const input = k.inputMode === 'keyboard' ? live : k.inputMode === 'pool' && toList(k.pool).length;
    return input && toList(k.slots).length ? 'spell' : '';
  }
  if (k.type === 'sort') { const o = toList(k.items); return o.length > 1 && o.every(x => x && (live || !x.img)) ? 'order' : ''; }
  if (k.type === 'match') return toList(k.left).length > 1 && toList(k.left).length <= toList(k.right).length ? 'match' : '';   // 右边可以多出几条
  if (k.type === 'classify') return toList(k.bins).length > 1 && toList(k.items).length ? 'sorting' : '';
  if (k.type === 'branch') return !k.ended && toList(k.options).length ? 'story' : '';   // 走到只剩一个选项的段也要接
  return '';
}

/**
 * 支线的题 → kit。支线只下发那个玩法的配置段（合同「支线的题」），没有现成的 kit；页面给 data.kit = sideKit(run)、data.stop = 0。
 * 没有支线、没有题是 null，读完就算做完。
 */
function sideKit(run) {
  const s = (run && run.side) || {}, q = s.question, c = (q && q.config) || {}, type = q && q.kit;
  if (!type) return null;
  const said = str(s.reply), base = { type, attempts: Number(s.tries) || 0, passed: !!s.done, feedback: said, failureSeq: 0, mistakeCooldownSec: 0 };
  if (type === 'branch') {
    const p = toList(c.steps)[0] || {};
    if (s.done) return Object.assign(base, { ended: true, title: '', body: said, options: [] });
    delete base.attempts;                      // 剧情没有对错，看走到哪一步
    return Object.assign(base, { ended: false, title: str(p.title), body: str(p.body), stepId: str(p.id), options: toList(p.options).map((o) => ({ id: o.id, t: o.label })) });
  }
  if (type === 'qa') return Object.assign(base, { mode: str(c.mode).toLowerCase(), multi: !!c.multi, judge: c.judge, imageUrl: c.imageUrl, audioUrl: c.audioUrl, table: c.table, rules: c.rules, title: str(c.title), options: toList(c.options).map((o) => ({ id: o.id, t: o.label, img: o.img || '', alt: str(o.alt) })) });
  if (type === 'hangman') return Object.assign(base, { title: str(q.q || c.title), inputMode: c.inputMode, slots: toList(c.slots).map((x, i) => Object.assign({ i: x.i == null ? i : x.i, kind: x.kind, ch: x.ch }, x.stub ? { stub: x.stub } : {})), pool: toList(c.pool), solved: !!s.done, wrongFeedback: s.done ? '' : said });
  return Object.assign(base, { prompt: str(c.prompt), items: toList(c.items), left: toList(c.left), right: toList(c.right), bins: toList(c.bins) }, type === 'sort' && c.hasWord === true ? { hasWord: true } : null);
}

/** 这一站在 judges 里的键：掷骰的局是站号，别的局是 nodeId。没问到这个接口（run 是空的）就是 null，照现有接口整份交 */
function slot(extra) {
  const e = extra || {}, r = e.run || {};
  if (r.enabled) return e.stop != null ? { stop: e.stop } : null;
  return r.v && e.node && e.stop !== 0 ? { nodeId: str(e.node) } : null;
}
/** 这一站判到哪了。每站一份，换手机、主线支线来回都从这里摆；还没判过是 null */
function judged(extra) {
  const at = slot(extra);
  return (at && (extra.run.judges || {})[at.nodeId || at.stop]) || null;
}

/**
 * kit → 题组件的 data。只有题面，没有答案。
 * extra = { hints:[], name, run, stop, node, tried }：tried 是刚交的那一份排序，run 是 check/run 接口回的状态，stop 是第几站（从 1 数，支线是 0），node 是这道题的 nodeId。
 * step = 这道题逐项判；done = 已经判对的，重进照它摆回来。
 */
function question(kit, look, extra) {
  const k = kit || {}, e = extra || {}, kind = kindOf(k, look);
  if (!kind) return null;
  const two = kind === 'spell' && k.title && k.prompt && k.title !== k.prompt;   // 标题和做法分开写的，两句都要在
  const base = { kind, q: str(two ? k.title : k.prompt || k.title || e.stem), body: [k.lead, two ? k.prompt : ''].map(str).filter(Boolean).join('\n'), hints: toList(e.hints), name: str(e.name), step: STEPS.includes(kind) && !!slot(e) };
  const shape = fields => Object.assign(base, fields);
  const keyboard = kind === 'spell' && (k.type === 'qa' ? !k.letterPool : k.inputMode === 'keyboard');
  const options = toList(k.options);
  if (keyboard || (kind === 'order' && toList(k.items).some(x => x.img)) ||
      (kind === 'image' && (options.length > 4 || options.some(x => !x.img)))) {
    base.form = JSON.stringify([k.sessionId, k.nodeId || e.node, k.type]);
    if (keyboard) base.step = false;   // 自由输入没有逐项判合同
  }
  const done = base.step && (judged(e) || {}).done || {};
  if (kind === 'spell') {
    const qa = k.type === 'qa';
    if (qa && keyboard) return shape({ from: k.type });
    const slots = qa ? Array.from({ length: k.letterPool.answerLength }, (_, i) => ({ i, kind: 'BLANK', ch: '' }))
      : toList(k.slots).map((s) => ({ i: s.i, kind: s.kind, ch: s.kind === 'BLANK' ? '' : str(s.ch), stub: s.stub || null }));
    const cells = slots.filter((s) => !FIXED.includes(s.kind)), text = Array.from(str(done.text)), picks = {};
    if (text.length === slots.length) cells.forEach((s) => { picks[s.i] = text[slots.indexOf(s)]; });
    return shape({ from: k.type, slots, pool: toList(qa ? k.letterPool.chars : k.pool).slice(), done: { picks } });
  }
  if (kind === 'order') return shape({ items: rows(k.items, base.form && 'label'), lastOrder: toList(k.lastOrder).slice(), word: wordOf(e), peek: base.step ? peekOf(e, rows(k.items)) : null, hasWord: k.hasWord === true && !(e.run && e.run.v && !e.run.enabled), first: k.first || null, done: { order: toList(done.order).slice() } });
  if (kind === 'match') return shape({ left: rows(k.left), right: rows(k.right), done: { pairs: toList(done.pairs).map((p) => [str(p[0]), str(p[1])]) } });
  if (kind === 'sorting') return shape({ bins: rows(k.bins), items: rows(k.items), done: Object.assign({ placement: Object.assign({}, done.placement), cats: Object.assign({}, done.cats) }, done.rounds == null ? {} : { rounds: done.rounds }) });
  if (kind === 'story') return shape({ q: str(k.title || e.stem), body: str(k.body), stepId: str(k.stepId), options: rows(k.options, 't') });
  if (kind === 'table') Object.assign(base, tableOf(k), { memo: JSON.stringify([str(k.sessionId), str(k.nodeId || e.node)]) });   // memo：划掉的行按这一局这一站记
  return shape({ judge: k.judge !== false, multi: many(k), options: rows(k.options, 't') });
}
// hasWord：没开掷骰的主题（run 回来了、enabled 是 false）照旧按没有大词画，要放开就去掉后半句
/** 多选。judge:false 的题服务器只收一项（optionIds 会被拒），照旧组件当单选 */
const many = (k) => !!k.multi && k.judge !== false;
/** 证据表 → {columns, rows, rules}；不是单选、列行不够、行和选项的 id 没有同序对上，都是 null（旧组件 tableSpec） */
function tableOf(k) {
  const t = k.table || {}, o = toList(k.options), columns = toList(t.columns).map(str), rs = toList(t.rows);
  if (k.multi || columns.length < 2 || rs.length < 2 || rs.length !== o.length || rs.some((x, i) => !x || str(x.id) !== str(o[i] && o[i].id))) return null;
  return { columns, rows: rs.map((x) => ({ id: str(x.id), cells: columns.map((_, i) => str(toList(x.cells)[i])) })), rules: toList(k.rules).map((x) => ({ k: str(x && x.k), t: str(x && x.t) })) };
}
function rows(v, field) {
  return toList(v).map(x => {
    const o = { id: str(x && x.id), label: str(x && x[field || 'label']) };
    if (field && x && x.img) { o.img = x.img; o.alt = str(x.alt); }
    return o;
  });
}

/** 玩家的作答 → 要发的东西；没做完、不合规矩回 null。answer 的样子见 API.md */
function submit(data, answer) {
  const d = data || {}, a = answer || {};
  if (!d.step) return whole(d, a);
  const send = (payload) => ({ via: 'check', payload });
  switch (d.kind) {
    case 'match': {
      const p = a.pairs || [], last = p[p.length - 1], past = d.done.pairs;
      if (!last || !some([last[0]], d.left) || !some([last[1]], d.right) || past.some((x) => x[0] === last[0] || x[1] === last[1])) return null;
      return send({ pair: [last[0], last[1]] });
    }
    case 'sorting': {
      const left = d.items.filter((x) => !d.done.placement[x.id]), rs = a.rows || [], put = a.in || [];
      if (!d.bins.some((b) => b.id === a.bin) || !(left.length ? perm(rs, left) : !rs.length) || !some(put, left)) return null;   // 后面几类都没有条目时也要一轮一轮问完
      return send({ cat: a.bin, rows: rs.slice(), in: put.slice() });
    }
    case 'order': return perm(a.order, d.items) ? send({ order: a.order.slice() }) : null;
    case 'spell': { const t = letters(d, a.picks); return t ? send({ text: t.join('') }) : null; }
    default: return null;
  }
}
/** 逐项判全对以后，把整份照现有接口交一次，这一站才算过。judge = run.judge */
function finish(data, judge) {
  const j = judge || {};
  if (!data || !data.step || j.result !== 'solved' || j.kind !== data.kind) return null;
  const done = j.done || {}, t = Array.from(str(done.text)), picks = {};
  if (data.kind === 'spell') data.slots.forEach((s, n) => { if (!FIXED.includes(s.kind)) picks[s.i] = t[n]; });
  return whole(data, { pairs: toList(done.pairs), placement: done.placement, order: toList(done.order), picks });
}
/** 选字：整个词，连同本来就写好的字和间隔，一格一个 */
function letters(d, picks) {
  const p = picks || {}, t = d.slots.map((s) => (!FIXED.includes(s.kind) && p[s.i] != null ? p[s.i] : s.ch));
  return t.length && t.every(Boolean) ? t : null;
}
function whole(d, a) {
  const kit = (action, detail) => ({ via: 'kit', action, detail });
  switch (d.kind) {
    case 'choice': case 'choice-dot': case 'image': case 'table': {
      if (d.multi) { const ids = d.options.filter((_, i) => (a.indexes || []).indexOf(i) >= 0).map((x) => x.id); return ids.length ? kit('submit', { mode: 'pick', optionIds: ids }) : null; }   // 按选项的顺序，和旧组件一样
      const o = d.options[a.index];
      return o ? kit('submit', { mode: 'pick', index: a.index, optionId: o.id }) : null;
    }
    case 'story': {
      const o = d.options[a.index];
      return o ? kit('choose', { index: a.index, optionId: o.id }) : null;
    }
    case 'spell': {
      if (d.form && d.from === 'qa') return typeof a.input === 'string' && a.input.trim() ? kit('submit', { mode: 'type', input: a.input }) : null;
      const picks = a.picks || {}, open = d.slots.filter((s) => !FIXED.includes(s.kind)), t = letters(d, picks);
      if (!open.length || (d.form ? open.some(s => !picks[s.i]) : !t)) return null;
      if (d.from === 'qa') return kit('submit', { mode: 'type', input: t.join('') });
      const slots = {};
      open.forEach((s) => { if (picks[s.i] != null) slots[String(s.i)] = picks[s.i]; });
      return Object.keys(slots).length ? kit('submit', { slots }) : null;
    }
    case 'order': return perm(a.order, d.items) ? kit('submit', { order: a.order.slice() }) : null;
    case 'match': {
      const p = a.pairs || [];
      if (p.length !== d.left.length || !perm(p.map((x) => x[0]), d.left) || !some(p.map((x) => x[1]), d.right)) return null;
      return kit('submit', { pairs: p.map((x) => [x[0], x[1]]) });
    }
    case 'sorting': {
      const m = a.placement || {}, bins = d.bins.map((b) => b.id), placement = {};
      if (!d.items.length || d.items.some((x) => bins.indexOf(m[x.id]) < 0)) return null;
      d.items.forEach((x) => { placement[x.id] = m[x.id]; });
      return kit('submit', { placement });
    }
    default: return null;
  }
}
function perm(ids, list) {
  if (!Array.isArray(ids) || !list.length || ids.length !== list.length) return false;
  const want = list.map((x) => x.id);
  return want.every((id) => ids.indexOf(id) >= 0);
}
function some(ids, list) { return ids.every((id, i) => ids.indexOf(id) === i && list.some((x) => x.id === id)); }

/**
 * 服务器回执。seq 涨了才是「刚判」。
 * ok 这一次判对没有；all 整道题对了没有；wrong 错在哪，null = 服务器没说，按整体错来演：
 *   连线 [左id] · 分类 [从上往下第一条分错的id] · 排序 [断缝下面那条的id…] · 选字 [格号…]
 * data 是 question() 的结果；run、stop 同 question 的 extra；extra.fail 是逐项判没交上的次数，外壳自己数。
 */
function receipt(kit, data, extra) {
  const k = kit || {}, d = data || {}, hm = k.type === 'hangman', passed = hm ? !!k.solved : !!k.passed, j = d.step ? judged(extra) : null;
  const text = j && typeof j.text === 'string' ? j.text : hm ? (k.solved ? k.feedback : k.wrongFeedback) : k.feedback;
  let wrong = null;
  if (j && j.result === 'wrong') {
    wrong = toList(j.bad).map(str);
    if (d.kind === 'match') wrong = wrong.slice(0, 1);
    if (d.kind === 'spell') wrong = wrong.map((n) => d.slots[n]).filter(Boolean).map((s) => String(s.i));
  }
  const solved = !!j && j.result === 'solved', all = passed || solved, dice = !!((extra && extra.run) || {}).enabled;
  // 收了：服务器说这一局结束；次数用完。掷骰的局逐项判，不看题目自己的次数
  const out = !!k.terminal || (!(dice && d.step) && !!k.finished) || (!!j && !dice && j.left === 0 && j.result === 'wrong');
  const say = d.multi && !text && !all && !k.finished && Number(k.attempts) > 0 ? '还不对，可以再选一次。' : text;   // 多选没写反馈时，旧组件的那一句
  return { seq: Number(d.step ? j && j.seq : k.attempts) || 0, ok: all || (!!j && j.result === 'step'), all, over: out && !all, text: typeof say === 'string' ? say : '',
    pick: str(k.lastOptionId), answer: k.reveal ? str(k.answerId) : '', picks: toList(k.lastOptionIds).map(str), answers: k.reveal ? toList(k.answerIds).map(str) : [], rule: Number(k.lastRule) || 0, wrong: wrong && wrong.length ? wrong : null,
    cool: Number(k.mistakeCooldownSec) || 0, fail: (Number(k.failureSeq) || 0) + (Number(extra && extra.fail) || 0) };
}
/** 排序答错过以后：大词和每条该在第几条（从 0 数），用来露出错位的大字。服务器只说每一截头一条在第几，后面照刚交的那一份往下数。没错过、作者没填、对不上都是 null */
function peekOf(extra, items) {
  const p = (judged(extra) || {}).peek, ids = items.map((x) => x.id), at = {}, L = toList(extra.tried).map(str); let n = -1;
  if (!p || !str(p.text)) return null;
  const know = perm(L, items);
  if (!know && !ids.every((id) => Number.isInteger((p.at || {})[id]))) return null;   // 重进以后没有当时那一份，后面几条数不出来，就不画
  (know ? L : ids).forEach((id) => { const h = (p.at || {})[id]; n = Number.isInteger(h) ? h : n < 0 ? NaN : n + 1; at[id] = n; });
  return ids.every((id) => at[id] >= 0 && at[id] < ids.length) && new Set(Object.values(at)).size === ids.length ? { text: str(p.text), at } : null;
}
/** 排序答对以后的大词，作者没填就是空，不许自己编 */
function wordOf(extra) {
  const e = extra || {}, w = toList(e.run && e.run.words).find((x) => (e.run.enabled ? Number(x.stop) === Number(e.stop) : str(x.nodeId) === str(e.node)));
  return w ? str(w.text) : '';
}

/**
 * 逐项判、支线没交成时，页面收到的那份回应 → 外壳怎么办。先看 errorCode：DR_NOT_YOURS 也是 404，不能当成老后端。
 *   whole 退回整份交（只有没这个接口、DR_OFF、DR_BAD_REQUEST） | wait 等 wait 秒 | later 限流，过一会儿自己再发 | ended 收了 | say 说那句话 | lost 没交上
 */
const SAY = { DR_NOT_YOURS: '找不到这一局', DR_ORDER: '还没轮到这一步' };
function refusal(res, wait) {
  const r = res || {}, code = str(r.errorCode), http = Number(r.upstreamCode || r.status || r.code) || 0, w = Number(wait || r.wait || (r.data && r.data.wait)) || 0;
  if (code === 'DR_WAIT' || (!code && w > 0)) return { do: 'wait', wait: Math.max(1, w) };
  if (code === 'DR_ENDED') return { do: 'ended' };
  if (code === 'DR_OFF' || code === 'DR_BAD_REQUEST' || (!code && http === 404)) return { do: 'whole' };
  if (code === 'RATE_LIMITED' || http === 429) return { do: 'later' };
  if (code) return { do: 'say', text: str(r.msg) || SAY[code] || '没交上' };
  return { do: 'lost' };
}
/** 收了以后说的话，照旧面板（playkit 的 terminal-result、play-verdict）。timeUp：在手机上走到了点 */
function closing(kit, timeUp, said) {
  const k = kit || {}, head = timeUp ? '时间到' : k.terminal && k.sessionStatus === 'EXPIRED' ? '本次玩法已超时' : k.terminal || !k.finished ? '本次玩法未通过' : '';   // 页面还没重取也先写上，字才不会往下跳；重取了说不算失败，就只留作者的话
  const body = timeUp && !k.terminal ? [] : [k.terminalDetail, k.terminalFeedback || (timeUp ? '' : said), k.terminal ? k.retryWho : ''];
  return [head].concat(body).map(str).filter(Boolean).join('\n') || '本次玩法未通过';
}

module.exports = { KINDS, DOT_LOOKS, toList, kindOf, question, submit, finish, slot, judged, receipt, wordOf, sideKit, refusal, closing };
