/* 气泡放哪。纯函数，单位 css px。断行、拆句在 core/lines.js，宽是 core/measure.js 量出来的；最多四行，字不小于 13，放不下就拆成两句先后说。
   layout(text, { x, y, tall, W, H, place }) → { lines, left 或 right（贴着宠物的那一边，框万一变大往外长）, l 左沿, bottom, w, h, size, tail, text 这回说的, rest 还没说的 }
   x、y、tall 是宠物脚下的点和身高；place：'head' 头的旁边（故事角落）、'side' 旁边（做题）、'low' 头顶一条（站到按钮右边的时候，话在按钮上面，不压按钮） */
const { len, lines, page, sizes, widest, big, MAX, LEAST } = require('../../core/lines.js'), { setBig } = require('../../core/measure.js');
const EDGE = 12, PX = 14, PY = 10, LINE = 1.4, WIDE = 190, BOLD = 600;
/* 故事角落照原型：离中线 43、上沿离脚 135（身高 103），最宽 236，字 15；都按那时的大小 .9 换算 */
const HEAD = { side: 43 / 103.3, top: 135.1 / 103.3, wide: 212, size: 13.5, px: 13.5 };
/* 一个框：max 连内边距最宽多少，high 最高多少 */
function box(t, z, { max, high, px, py, lh }, n) { const per = (max - 2 * px - 2) / z; if (n && len(t.replace(/[ \n]/g, '')) > per * n) return null; const rows = lines(t, per, MAX), h = Math.ceil(rows.length * z * lh) + 2 * py; return n && (rows.length > n || h > high) ? null : { lines: rows, size: z, w: Math.min(Math.max(max, 0), widest(rows, z, BOLD) + 2 * px), h }; }
const fill = (text, top, q) => page(text, sizes(top), (t, z) => box(t, z, q, MAX), (t, z) => box(t, z, q, 0));
/* 做题的气泡，数字和网页 pet.css 的 .pt__bub 一样：离宠物那个 150×159 格子的右边（或左边 left）和底边多远，都跟着大小 s 缩；字不跟着缩到 13 以下。
   web(text, {right|left, bottom, max 含内边距, size, lh, pad:[上下, 左右]}, {x, y 脚下, s, W, H, low}) */
const CELL = [150, 159, 38 * 159 / 508], WEB = { right: 118, bottom: 66, max: 190, size: 15, lh: 1.4, pad: [11, 15] };
function web(text, b, o) {
  const q = { ...WEB, ...(b && b.left != null ? { right: null } : null), ...b }, s = o.s, py = q.pad[0] * s, px = q.pad[1] * s, n = v => +v.toFixed(2);
  const f = fill(text, Math.max(LEAST, q.size * s), { max: Math.min(q.max * Math.max(s, LEAST / q.size) * big(), o.W - 2 * EDGE), high: o.H - 2 * EDGE, px, py, lh: q.lh }), w = f.w, h = f.lines.length * f.size * q.lh + 2 * py;
  const l = o.x - CELL[0] / 2 * s, r = o.x + CELL[0] / 2 * s, left = q.left != null ? l + q.left * s : r - q.right * s - w, bottom = o.H - (o.y + CELL[2] * s) + q.bottom * s, at = Math.max(EDGE, Math.min(o.W - EDGE - w, left));
  return { ...f, lh: q.lh, py: n(py), px: n(px), w: n(w), h: n(h), l: n(at), left: n(at), ...(q.left == null && { right: n(o.W - at - w) }), bottom: n(Math.max(4, Math.min(o.H - EDGE - h, bottom))), tail: q.left != null ? 'l' : 'r' };
}
function layout(text, o) {
  const half = o.tall * .55, l = o.x - half - EDGE, r = o.W - EDGE - (o.x + half), right = r > l, foot = o.H - o.y, place = o.place || 'side', q = place === 'low' && o.box, gap = o.tall * HEAD.side;
  const px = place === 'head' ? HEAD.px : q ? 13 : PX, py = place === 'low' ? 6 : PY, up = foot + o.tall + 8;
  const max = place === 'head' ? Math.min(HEAD.wide * big(), Math.max(o.x, o.W - o.x) - gap - EDGE) : place === 'side' ? Math.min(WIDE * big(), Math.max(l, r)) : q ? Math.min(q.max * big(), o.W - q.right - EDGE) : o.W - 2 * EDGE;
  const high = place === 'head' ? foot + o.tall * HEAD.top - EDGE : q ? q.roof - q.least : place === 'low' ? o.H - EDGE - up : o.H - 2 * EDGE;
  const f = fill(text, place === 'head' ? HEAD.size : q ? 15 : 14, { max, high, px, py, lh: LINE }), { w, h } = f, inside = v => Math.max(EDGE, Math.min(o.W - EDGE - w, v));
  let left, bottom, tail = right ? 'l' : 'r';
  if (place === 'head') { left = right ? o.x + gap : o.x - gap - w; bottom = Math.max(EDGE, foot + o.tall * HEAD.top - h); tail = right ? 'hl' : 'hr'; }
  else if (q) { left = Math.max(EDGE, o.W - q.right - w); bottom = Math.max(q.least, Math.min(q.bottom, q.roof - h)); tail = 'b'; }
  else if (place === 'low') { left = inside(o.x + half - w); bottom = up; tail = 'r'; }
  else { left = right ? o.x + half : o.x - half - w; bottom = Math.max(EDGE, foot + o.tall * .5); }
  bottom = Math.round(Math.min(bottom, o.H - EDGE - h)); left = Math.round(left);
  return { ...f, px, py, l: left, left, ...(!/l$/.test(tail) && { right: o.W - left - w }), bottom, ...(place === 'head' && { top: o.H - bottom - h }), tail };
}
module.exports = { layout, web, len, setBig };
