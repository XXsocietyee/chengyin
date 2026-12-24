// 按 pages/play/utils 生成,只留本分包用到的部分;别手改,跑 scripts/gen-shared-copies.js --write
// 章节翻转过场的数据(纯函数,已单测)。只写拿得到的真读数:没有的格子整格不出,不拿 0 凑。
/** 通关:三面 = 倒数第二章、最后一章、金色通关面;数据只写拿得到的合计。 */
function asText(v) {
  if (v == null) return '';
  return String(v).trim();
}
function asList(v) {
  if (!Array.isArray(v)) return [];
  return v.map((item) => {
    if (item == null) return '';
    if (typeof item === 'string' || typeof item === 'number') return String(item).trim();
    if (typeof item === 'object') return asText(item.t || item.name || item.title || item.label);
    return '';
  }).filter(Boolean).slice(0, 8);
}
/** 分数条只在拿到真比例时填长度:「3/5」或调用方给的 0–100 的 p。没有就不画假百分比。 */
function barOf(s) {
  if (!s || s.v == null || s.v === '') return null;
  const v = String(s.v);
  const m = /^(\d+)\s*\/\s*(\d+)$/.exec(v.trim());
  let p = '';
  if (m && Number(m[2]) > 0) p = Math.max(0, Math.min(100, Math.round(Number(m[1]) / Number(m[2]) * 100)));
  else if (typeof s.p === 'number' && s.p >= 0 && s.p <= 100) p = Math.round(s.p);
  return { k: s.k ? String(s.k) : '', v, p };
}
/** 结算单上的收藏长什么样:跟章节门同一套外观(原型 stamps.js STAMP_KIND)。 */
function stampKind(variant) {
  if (variant === 'brush') return 'paper';
  if (variant === 'fog') return 'pin';
  if (variant === 'board') return 'ticket';
  return 'token';
}
/** 分数条只在调用方给了真分数时出:score+max,或 bars 里带比例的那一条。不拿站数去编满分。 */
function scoreFrom(src) {
  const s = src || {};
  if (s.score != null && s.score !== '' && s.max != null && s.max !== '' && Number(s.max) > 0 && isFinite(Number(s.score))) {
    const t = Number(s.score), m = Number(s.max), p = Math.max(0, Math.min(1, t / m));
    return { total: String(Math.round(t)), of: '分 / ' + String(Math.round(m)), w: (p * 100).toFixed(1) + '%' };
  }
  const hit = (Array.isArray(s.bars) ? s.bars : []).map(barOf).filter(Boolean).find((b) => b.p !== '');
  if (!hit) return null;
  const ratio = /^(\d+)\s*\/\s*(\d+)$/.exec(String(hit.v).trim());
  if (ratio) return { total: ratio[1], of: '分 / ' + ratio[2], w: Number(hit.p).toFixed(1) + '%' };
  return { total: String(hit.v), of: hit.k || '', w: Number(hit.p).toFixed(1) + '%' };
}
/** 纪念卡下面的结算单(原型 stamps.js recapSheet 的分数条 / 评语 / 成就 / 这一外观的收藏)。
 *  只用卡 / info 上已经有的字段;没传的槽留空,不编成就、收藏或同伴那句话。 */
function sheetFrom(card, info, variant) {
  const src = card && typeof card === 'object' ? card : {};
  const inf = info && typeof info === 'object' ? info : {};
  const line = asText(src.line || src.note || src.companion || inf.line || inf.note || inf.companion);
  const who = asText(src.who || inf.who);
  const achievements = asList(src.achievements != null ? src.achievements : inf.achievements);
  const keeps = asList(src.keeps != null ? src.keeps : (src.collection != null ? src.collection : (inf.keeps != null ? inf.keeps : inf.collection)));
  const score = scoreFrom(src.score != null || src.max != null || src.bars ? src : inf);
  return {
    score: score,
    line: line,
    who: who,
    achievements: achievements,
    keeps: keeps,
    kind: stampKind(variant),
    show: !!(score || line || achievements.length || keeps.length),
  };
}
module.exports = { sheetFrom };
