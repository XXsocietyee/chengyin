/* 掷骰那场的气泡：多大的字、多宽多高、放多高。只往上长：底边贴着头顶，最多四行，字不小于 13；放不下就拆成两句先后说。右上角有胶囊，长到那么高就让开它。
   断行、拆句在 core/lines.js，宽是 core/measure.js 量出来的。纯函数。 */
'use strict';
const { len, lines, page, sizes, read, widest, big, MAX } = require('../../../core/lines.js'), SAY = 13, SIDE = 14;
/* o: {W, bottom 气泡底边最低到哪, top 最高能到哪, cap: {left, bottom} 胶囊} → {size, lines, w, h, y, right, text 这回说的, rest 还没说的} */
function layout(text, o) {
  const cap = o.cap || { left: o.W, bottom: 0 }, room = o.bottom - o.top;
  const box = (t, size, beside, n) => {
    const px = Math.round(size * 1.125), py = Math.round(size * 0.8), lh = Math.round(size * 1.5), right = beside ? cap.left - 8 : o.W - SIDE, max = Math.min(270 * big(), right - SIDE), per = Math.min(SAY * 16 * big() / size, (max - px * 2 - 2) / size);
    if (n && len(t.replace(/[ \n]/g, '')) > per * n) return null; const rows = lines(t, per, MAX), h = rows.length * lh + py * 2; return { size, px, py, lh, right, lines: rows, w: Math.min(right - SIDE, widest(rows, size, 500) + px * 2), h, y: o.bottom - h };
  };
  const fits = (t, z) => { for (const beside of [false, true]) { const g = box(t, z, beside, MAX); if (!g || g.lines.length > MAX || g.h > room) continue; if (beside || g.y >= cap.bottom + 4) return g; } return null; };   // 先当够不着胶囊排；够着了再让开它重排一次
  return page(text, sizes(16), fits, (t, z) => box(t, z, cap.bottom > o.top, 0));
}
const even = (text, per) => lines(text, per).join('\n');
/* 加成那一排里的小纸条，46 宽：四行以内，放不下就把字再收小一点；多高由字定，一行都不切 */
function slip(text) {
  let per = 7.4, l = lines(text || '', per); while (l.length > 4 && per < 60) l = lines(text, per *= 1.2);
  const w = Math.max(per, ...l.map(len)) * 34 + 36, k = 46 / w, n = v => +v.toFixed(3); return { text: l.join('\n'), box: `height:${n(l.length * 49 * k + 9)}px`, ink: `width:${n(w)}px;padding:${n(4.5 / k)}px 0 0;transform:scale(${n(k * 10) / 10})` };
}
module.exports = { layout, slip, len, even, lines, read, SAY };
