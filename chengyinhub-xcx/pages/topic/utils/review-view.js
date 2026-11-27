'use strict';

const SPOILER_RE = /^\s*(?:\[剧透\]|【剧透】)\s*/;
const DIM_RE = /\[氛围(\d)\/玩法(\d)\/实景(\d)\]\s*/;
const TAG_RE = /[\[【]\s*(?:标签|tags?)\s*[:：]\s*([^\]】]+)[\]】]\s*/gi;

function normalizeDimensions(raw) {
  if (Array.isArray(raw)) {
    return raw.map((x) => String(x || '').trim()).filter(Boolean);
  }
  if (raw && typeof raw === 'object') {
    return Object.keys(raw).reduce((acc, k) => {
      const val = Number(raw[k]);
      if (k && Number.isFinite(val) && val > 0) acc.push(String(k).trim() + ' ' + val);
      return acc;
    }, []);
  }
  return [];
}

function normalizeTags(raw) {
  if (Array.isArray(raw)) {
    return raw.map((x) => String(x || '').trim()).filter(Boolean);
  }
  if (typeof raw === 'string' && raw.trim()) {
    return raw.split(/[,，;；、]/).map((s) => s.trim()).filter(Boolean);
  }
  return [];
}

function buildRatingBars(distribution, totalCount) {
  const dist = distribution && typeof distribution === 'object' ? distribution : {};
  let sum = 0;
  const counts = [5, 4, 3, 2, 1].map((star) => {
    const c = Math.max(0, Number(dist[star] != null ? dist[star] : dist[String(star)]) || 0);
    sum += c;
    return { star, count: c };
  });
  const denom = Math.max(sum, Number(totalCount) || 0, 1);
  return counts.map((row) => ({
    star: row.star,
    count: row.count,
    percent: sum > 0 ? Math.round((row.count / denom) * 100) : 0,
  }));
}

function parsePhotos(item, formatUrl) {
  const fmt = typeof formatUrl === 'function' ? formatUrl : (u) => u;
  const raw = Array.isArray(item && item.imgList) && item.imgList.length
    ? item.imgList
    : String((item && item.imgArr) || '').split(';');
  return raw.map((s) => String(s || '').trim()).filter(Boolean).map((u) => fmt(u));
}

function decorateComment(item, formatUrl) {
  const row = item && typeof item === 'object' ? item : {};
  let text = String(row.contents || '');
  const isSpoiler = row.spoiler === true || SPOILER_RE.test(text) || text.indexOf('[剧透]') >= 0 || text.indexOf('【剧透】') >= 0;
  text = text.replace(SPOILER_RE, '').replace(/\[剧透\]|【剧透】/g, '').trim();
  const dimMatch = DIM_RE.exec(text);
  if (dimMatch) text = text.replace(DIM_RE, '').trim();
  const backendDims = normalizeDimensions(row.dimensions);
  const dimensions = backendDims.length ? backendDims : (dimMatch ? [
    '氛围 ' + dimMatch[1],
    '玩法 ' + dimMatch[2],
    '实景 ' + dimMatch[3],
  ] : []);
  const inlineTags = [];
  text = text.replace(TAG_RE, (_full, inner) => {
    normalizeTags(inner).forEach((t) => { if (inlineTags.indexOf(t) < 0) inlineTags.push(t); });
    return '';
  }).trim();
  const backendTags = normalizeTags(row.tags);
  const tags = backendTags.length ? backendTags : inlineTags;
  const cleanText = String(row.displayContent || '').trim() || text || String(row.contents || '');
  const verified = row.verifiedPlayer === true || row.verified === true || row.verifiedCompletion === true
    || Number(row.isCompleted) === 1 || row.completed === true || Number(row.ownerType) === 2;
  const photos = parsePhotos(row, formatUrl);
  return Object.assign({}, row, {
    displayContents: cleanText,
    isSpoiler,
    spoilerRevealed: !isSpoiler,
    verified,
    dimensions,
    tags,
    photos,
  });
}

function encodeReviewContents(opts) {
  const o = opts || {};
  const parts = [];
  if (o.spoiler) parts.push('[剧透]');
  const s = Number(o.story) || 0;
  const p = Number(o.play) || 0;
  const r = Number(o.route) || 0;
  if (s > 0 && p > 0 && r > 0) parts.push('[氛围' + s + '/玩法' + p + '/实景' + r + ']');
  const tags = Array.isArray(o.tags) ? o.tags.filter(Boolean) : [];
  const body = String(o.text || '').trim();
  const main = [tags.join('，'), body].filter(Boolean).join('。');
  if (main) parts.push(main);
  const maxLen = Number(o.maxLen) > 0 ? Number(o.maxLen) : 500;
  return parts.join(' ').trim().slice(0, maxLen);
}

module.exports = { buildRatingBars, parsePhotos, decorateComment, encodeReviewContents };
