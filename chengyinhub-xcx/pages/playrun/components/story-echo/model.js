/* 做完的站：把页面给的数据归一成要显示的几行。答案只认传进来的，没有就留空，不推断。 */
const { lookOf, palOf } = require('../../core/look.js');

const PAD = 18;
const MAX = 1365;

const str = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');

/* 页面按路径更新后，数组可能变成 {0:…,1:…} 或空。都收成干净的数组 */
function list(v) {
  if (Array.isArray(v)) return v.filter((x) => x != null);
  if (v && typeof v === 'object') return Object.keys(v).filter((k) => /^\d+$/.test(k)).sort((a, b) => a - b).map((k) => v[k]).filter((x) => x != null);
  return [];
}

function saidOf(v) {
  const one = v && typeof v === 'object' && !Array.isArray(v) && 'text' in v ? [v] : list(v);
  return one.map((s) => {
    const fs = Number(s && s.fs);
    return {
      text: str(s && s.text),
      fs: fs >= 12 && fs <= 60 ? fs : 26,
      lines: list(s && s.lines).map(String).filter(Boolean),
      dwell: str(s && s.dwell).replace(/\D/g, ''),
      after: list(s && s.after).map(str).filter(Boolean),
    };
  }).filter((s) => s.text);
}

/* 错过几次、一次答对的占几成（0～1，也认 true / false）：只认传进来的，没给就是 null */
const missesOf = (v) => (typeof v === 'number' && v >= 0 ? Math.min(9, Math.floor(v)) : null);
const cleanOf = (v) => (typeof v === 'boolean' || (typeof v === 'number' && v >= 0 && v <= 1) ? v : null);

/* → { kind, station, img, answer, said, label, misses, clean }；kind: said | image | text | none */
function view(data) {
  const d = data && typeof data === 'object' ? data : {};
  const said = saidOf(d.said), img = str(d.img), answer = str(d.answer).replace(/[。；;]$/, ''), station = str(d.station);
  let kind = 'none';
  if (d.kind === 'said' && said.length) kind = 'said';
  else if (d.kind === 'image' && img) kind = 'image';
  else if (d.kind !== 'said' && answer) kind = 'text';
  const tail = kind === 'text' ? '，' + answer : kind === 'image' ? '，你圈出的那一张' : '';
  return { kind, station, img: kind === 'image' ? img : '', answer: kind === 'text' ? answer : '', said: kind === 'said' ? said : [], label: (station ? station + '，' : '') + '已完成' + tail, misses: missesOf(d.misses), clean: cleanOf(d.clean) };
}

/* 同一句、同一套样子只画一次 */
const inkKey = (s, o) => [s.text, s.fs, s.lines.join('/'), s.dwell, o.look, o.pal, o.font || '', Math.round(o.width)].join('|');

const dotKey = (m, o) => ['dot', o.look, o.pal, m.misses, m.clean].join('|');

/* 画布不能超过 1365：太大就降清晰度，不裁字 */
function sizeOf(l, dpr) {
  const w = Math.ceil(l.w + PAD * 2), h = Math.ceil(l.h + PAD * 2);
  const k = Math.min(Math.max(1, Math.min(Number(dpr) || 2, 3)), MAX / w, MAX / h);
  return { w, h, k, pw: Math.floor(w * k), ph: Math.floor(h * k) };
}

module.exports = { missesOf, cleanOf, PAD, MAX, lookOf, palOf, str, list, saidOf, view, inkKey, dotKey, sizeOf };
