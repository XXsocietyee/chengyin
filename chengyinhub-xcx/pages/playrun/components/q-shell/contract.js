'use strict';
// 七种题的接口：现有玩法的 kit（pages/play/utils/playkit-view.js 产出）⇄ 新题组件。
// 纯函数，不判对错。提交的 detail 和现有 playkit-* 组件逐字段一样，页面照旧交给 onPlayKitAction。

const KINDS = ['spell', 'order', 'match', 'image', 'sorting', 'story', 'choice', 'choice-dot'];
const DOT_LOOKS = ['stardust', 'survival'];   // 圆形句号；纸本、城市是竹简卷轴（业主 12-23，发布者不能选）
const FIXED = ['SEPARATOR', 'PREFILLED'];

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
  if (k.type === 'qa') {
    if (k.mode === 'type') return k.letterPool && toList(k.letterPool.chars).length && k.letterPool.answerLength > 0 ? 'spell' : '';
    if (k.mode !== 'pick' || k.multi || k.table || k.audioUrl || k.imageUrl) return '';
    const o = toList(k.options);
    if (o.length < 2) return '';
    const pics = o.filter((x) => x && x.img).length;
    if (pics === o.length) return 'image';
    if (pics) return '';
    return DOT_LOOKS.indexOf(look) >= 0 ? 'choice-dot' : 'choice';
  }
  if (k.type === 'hangman') return k.inputMode === 'pool' && toList(k.pool).length && toList(k.slots).length ? 'spell' : '';
  if (k.type === 'sort') { const o = toList(k.items); return o.length > 1 && !o.some((x) => x && x.img) ? 'order' : ''; }
  if (k.type === 'match') return toList(k.left).length > 1 && toList(k.left).length === toList(k.right).length ? 'match' : '';
  if (k.type === 'classify') return toList(k.bins).length > 1 && toList(k.items).length ? 'sorting' : '';
  if (k.type === 'branch') return !k.ended && toList(k.options).length > 1 ? 'story' : '';
  return '';
}

/** kit → 题组件的 data。只有题面，没有答案。extra = { hints:[], word, name } 由页面给 */
function question(kit, look, extra) {
  const k = kit || {}, e = extra || {}, kind = kindOf(k, look);
  if (!kind) return null;
  const base = { kind, q: str(k.prompt || k.title), hints: toList(e.hints), name: str(e.name) };
  if (kind === 'spell') {
    const qa = k.type === 'qa';
    const slots = qa ? Array.from({ length: k.letterPool.answerLength }, (_, i) => ({ i, kind: 'BLANK', ch: '' }))
      : toList(k.slots).map((s) => ({ i: s.i, kind: s.kind, ch: s.kind === 'BLANK' ? '' : str(s.ch) }));
    return Object.assign(base, { from: k.type, slots, pool: toList(qa ? k.letterPool.chars : k.pool).slice() });
  }
  if (kind === 'order') return Object.assign(base, { items: rows(k.items), lastOrder: toList(k.lastOrder).slice(), word: k.passed ? str(e.word) : '' });
  if (kind === 'match') return Object.assign(base, { step: k.stepJudge === true, left: rows(k.left), right: rows(k.right) });
  if (kind === 'sorting') return Object.assign(base, { step: k.stepJudge === true && toList(k.bins).length > 2, bins: rows(k.bins), items: rows(k.items) });
  if (kind === 'story') return Object.assign(base, { q: str(k.title), body: str(k.body), stepId: str(k.stepId), options: opts(k.options) });
  return Object.assign(base, { judge: k.judge !== false, options: opts(k.options) });
}
function rows(v) { return toList(v).map((x) => ({ id: str(x && x.id), label: str(x && x.label) })); }
function opts(v) { return toList(v).map((x) => { const o = { id: str(x && x.id), label: str(x && x.t) }; if (x && x.img) { o.img = x.img; o.alt = str(x.alt); } return o; }); }

/** 玩家的作答 → { action, detail }；没做完回 null。answer 的样子见 API.md */
function submit(data, answer) {
  const d = data || {}, a = answer || {};
  switch (d.kind) {
    case 'choice': case 'choice-dot': case 'image': {
      const o = d.options[a.index];
      return o ? { action: 'submit', detail: { mode: 'pick', index: a.index, optionId: o.id } } : null;
    }
    case 'story': {
      const o = d.options[a.index];
      return o ? { action: 'choose', detail: { index: a.index, optionId: o.id } } : null;
    }
    case 'spell': {
      const picks = a.picks || {}, open = d.slots.filter((s) => FIXED.indexOf(s.kind) < 0), ch = (s) => (picks[s.i] != null ? picks[s.i] : (s.kind === 'FILLED' ? s.ch : ''));
      if (!open.length || open.some((s) => !ch(s))) return null;
      if (d.from === 'qa') return { action: 'submit', detail: { mode: 'type', input: open.map(ch).join('') } };
      const slots = {};
      open.forEach((s) => { if (picks[s.i] != null) slots[String(s.i)] = picks[s.i]; });
      return Object.keys(slots).length ? { action: 'submit', detail: { slots } } : null;
    }
    case 'order': return perm(a.order, d.items) ? { action: 'submit', detail: { order: a.order.slice() } } : null;
    case 'match': {
      const p = a.pairs || [], L = p.map((x) => x[0]), R = p.map((x) => x[1]);
      if (!p.length || !some(L, d.left) || !some(R, d.right)) return null;
      const detail = { pairs: p.map((x) => [x[0], x[1]]) };
      if (p.length < d.left.length) { if (!d.step) return null; detail.step = L[L.length - 1]; }
      return { action: 'submit', detail };
    }
    case 'sorting': {
      const m = a.placement || {}, bins = d.bins.map((b) => b.id);
      const placement = {}, put = d.items.filter((x) => bins.indexOf(m[x.id]) >= 0);
      put.forEach((x) => { placement[x.id] = m[x.id]; });
      if (d.items.length && put.length === d.items.length) return { action: 'submit', detail: { placement } };
      return d.step && bins.indexOf(a.bin) >= 0 ? { action: 'submit', detail: { placement, step: a.bin } } : null;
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
 * ok 这一次判对没有；all 整道题过了没有（连线、三类以上分类要判好几次）；
 * wrong 错在哪（连线：左 id；分类：从上往下第一条分错的 id；排序：断开的接缝下面那条的 id；选字：格号），
 * null = 服务器没说，按整体错来演。
 */
function receipt(kit) {
  const k = kit || {}, j = k.judged && typeof k.judged === 'object' ? k.judged : null, all = k.type === 'hangman' ? !!k.solved : !!k.passed;
  const text = k.type === 'hangman' ? (k.solved ? k.feedback : k.wrongFeedback) : k.feedback, bad = j && toList(j.wrong).map(str);
  return { seq: Number(j ? j.seq : k.attempts) || 0, ok: all || !!(j && j.ok), all, over: !!k.finished && !all, text: typeof text === 'string' ? text : '',
    pick: str(k.lastOptionId), answer: k.reveal ? str(k.answerId) : '', wrong: bad && bad.length ? bad : null,
    cool: Number(k.mistakeCooldownSec) || 0, fail: Number(k.failureSeq) || 0 };
}

module.exports = { KINDS, DOT_LOOKS, toList, kindOf, question, submit, receipt };
