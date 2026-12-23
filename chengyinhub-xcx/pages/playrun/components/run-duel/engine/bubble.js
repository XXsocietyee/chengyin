/* 一句话排成几行、多大的字。只往上长：底边贴着头顶，最多四行；上面放不下就把字缩小。右上角有胶囊，长到那么高就让开它。
   行自己断好（逗号句号不落在行首），量出来多高就是多高，才敢说一定盖不住脸。纯函数。 */
'use strict';
const SIZES = [16, 15, 14, 13, 12, 11, 10], MAX = 4, STOP = /[，。！？、；：…」』”’）》,.!?;:)]/, OPEN = /[「『“‘（《(]/;
const wide = c => (/[\x20-\x7e]/.test(c) ? (/[ilj.,;:!'|]/.test(c) ? 0.34 : /[mwMW@]/.test(c) ? 0.9 : 0.6) : 1);
const len = t => [...t].reduce((n, c) => n + wide(c), 0);
/* 每行最多 per 个字宽 */
function lines(text, per) {
  const out = []; let l = [], n = 0;
  for (const c of [...text]) {
    if (c === '\n') { out.push(l); l = []; n = 0; continue; }
    const w = wide(c);
    if (n + w > per + 0.01 && l.length) { const next = []; if (STOP.test(c)) while (l.length > 1) { const q = l.pop(); next.unshift(q); if (!STOP.test(q)) break; } while (l.length > 1 && OPEN.test(l[l.length - 1])) next.unshift(l.pop()); out.push(l); l = next; n = next.reduce((a, q) => a + wide(q), 0); }
    l.push(c); n += w;
  }
  if (l.length) out.push(l);
  return out.map(a => a.join(''));
}
/* o: {W, bottom 气泡底边最低到哪, top 最高能到哪, cap: {left, bottom} 胶囊} → {size, lines, w, h, y, right} */
function layout(text, o) {
  const cap = o.cap || { left: o.W, bottom: 0 }, room = o.bottom - o.top; let last = null;
  for (const size of SIZES) for (const beside of [false, true]) {      // 先当够不着胶囊排；够着了再让开它重排一次
    const px = Math.round(size * 1.125), py = Math.round(size * 0.8), lh = Math.round(size * 1.5), right = beside ? cap.left - 8 : o.W - 14, max = Math.min(270, right - 14), rows = lines(text, (max - px * 2) / size), n = Math.min(rows.length, MAX), h = n * lh + py * 2, y = o.bottom - h;
    if (!beside && y < cap.bottom + 4) continue;
    last = { size, px, py, lh, right, lines: rows, w: Math.min(max, Math.ceil(Math.max(...rows.map(len)) * size) + px * 2 + 2), h, y };
    if (rows.length <= MAX && h <= room) return last;
  }
  if (last.lines.length > MAX) { const k = last.lines.slice(0, MAX); k[MAX - 1] = [...k[MAX - 1]].slice(0, -1).join('') + '…'; last.lines = k; }
  return last;
}
module.exports = { layout, len };
