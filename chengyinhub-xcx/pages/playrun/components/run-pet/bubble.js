/* 气泡放哪。纯函数，单位 css px。断行、拆句在 core/lines.js，宽是 core/measure.js 量出来的；最多四行，字不小于 13，放不下就拆成两句先后说。
   layout(text, { x, y, tall, W, H, place }) → { lines, left 或 right（贴着宠物的那一边，框万一变大往外长）, l 左沿, bottom, w, h, size, tail, text 这回说的, rest 还没说的 }
   x、y、tall 是宠物脚下的点和身高；place：'head' 头的旁边（故事角落）、'side' 旁边（做题）、'low' 头顶一条（站到按钮右边的时候，话在按钮上面，不压按钮） */
const { len, fill, big, LEAST, page, lines, MAX } = require('../../core/lines.js'), { setBig } = require('../../core/measure.js');
const EDGE = 12, PX = 14, PY = 10, LINE = 1.4, WIDE = 190, GROW = 1.045;   // GROW：有的字体画出来比量的宽 4%，框会往屏边长，先按字的宽留出来
/* 故事角落照原型：离中线 43、上沿离脚 135（身高 103），最宽 236，字 15；都按那时的大小 .9 换算 */
const HEAD = { side: 43 / 103.3, top: 135.1 / 103.3, wide: 212, size: 13.5, px: 13.5 };
/* 做题的气泡，数字和网页 pet.css 的 .pt__bub 一样：离宠物那个 150×159 格子的右边（或左边 left）和底边多远，都跟着大小 s 缩；字不跟着缩到 13 以下。
   web(text, {right|left, bottom, max 含内边距, size, lh, pad:[上下, 左右]}, {x, y 脚下, s, W, H, safe 屏底安全区, act 能点：右边给小箭头留地方})。b.zoom 网页另外把整个气泡放大几倍（尺寸已经是放大后的，只有弹起来沉的那 8 像素要跟着乘） */
const CELL = [150, 159, 38 * 159 / 508], WEB = { right: 118, bottom: 66, max: 190, size: 15, lh: 1.4, pad: [11, 15] };
function web(text, b, o) {
  const q = { ...WEB, ...(b && b.left != null ? { right: null } : null), ...b }, s = o.s, py = q.pad[0] * s, px = q.pad[1] * s, arrow = o.act ? Math.max(0, 15 - px) : 0, n = v => +v.toFixed(2);
  const f = fill(text, Math.max(LEAST, q.size * s), { max: Math.min(q.max * Math.max(s, LEAST / q.size) * big(), o.W - 2 * EDGE) - arrow, high: Math.min(q.high || o.H, o.H - 2 * EDGE), px, py, lh: q.lh }), w = f.w + arrow, h = f.lines.length * f.size * q.lh + 2 * py;
  // 默认多行气泡下沿会碰到宠物，给最宽的半身和跳动留位。题面指定的位置不动。
  const l = o.x - CELL[0] / 2 * s, r = o.x + CELL[0] / 2 * s;
  if (!b && f.lines.length > 1) {
    const room = r - EDGE - w - (f.w - 2 * px) * (GROW - 1);
    q.right = Math.max(q.right, Math.min(144, room / s));
  }
  const left = q.left != null ? l + q.left * s : r - q.right * s - w, bottom = o.H - (o.y + CELL[2] * s) + q.bottom * s, at = Math.max(EDGE, Math.min(o.W - EDGE - w, left));
  return { ...f, lh: q.lh, py: n(py), px: n(px), pr: n(px + arrow), w: n(w), h: n(h), l: n(at), left: n(at), ...(q.left == null && { right: n(o.W - at - w) }), bottom: n(Math.max(EDGE + (o.safe || 0), Math.min(o.H - EDGE - h, bottom))), sink: n(8 * s * (q.zoom || 1)), tail: q.left != null ? 'l' : 'r' };
}
function layout(text, o) {
  const card = o.card && o.place === 'head', half = o.tall * .55, l = o.x - half - EDGE, r = o.W - EDGE - (o.x + half), right = r > l, foot = o.H - o.y, place = o.place || 'side', q = place === 'low' && o.box, z = o.size || {}, gap = card ? 118 - 52 : o.tall * (z.side || HEAD.side), brow = card ? (CELL[1] - CELL[2]) * 104 / CELL[0] - 12 : o.tall * (HEAD.top - (z.top ? (.98 - z.top) * .6 : 0));   // brow：上沿离脚多高，矮的跟着低一点，不悬在头顶上
  const px = place === 'head' ? HEAD.px : q ? 13 : PX, py = place === 'low' ? 6 : PY, up = foot + o.tall + 8;
  const max = place === 'head' ? Math.min((o.inline ? 320 : card ? 236 : HEAD.wide) * big(), (Math.max(o.x, o.W - o.x) - gap - EDGE - 2 * px) / GROW + 2 * px) : place === 'side' ? Math.min(WIDE * big(), Math.max(l, r)) : q ? Math.min(q.max * big(), o.W - q.right - EDGE) : o.W - 2 * EDGE;
  const high = place === 'head' ? foot + brow - EDGE : q ? q.roof - q.least : place === 'low' ? o.H - EDGE - up : o.H - 2 * EDGE;
  const inline = place === 'head' && o.inline;
  const size = inline ? 22 : card ? 15 : place === 'head' ? HEAD.size : q ? 15 : 14;
  // 缩小后先分页，不能把字号再缩一遍。
  const per = (max - 2 * px - 2) / (size * big());
  const count = Math.max(1, Math.min(MAX, Math.floor((high - 2 * py) / (size * big() * LINE))));
  const first = inline ? page(text, [per], t => len(t) <= per * count && lines(t, per, count).length <= count ? {} : null, () => ({})) : { text };
  const f = fill(first.text, size, { max, high, px, py, lh: LINE });
  if (first.rest) f.rest += first.rest;
  const { w, h } = f, inside = v => Math.max(EDGE, Math.min(o.W - EDGE - w, v));
  let left, bottom, tail = right ? 'l' : 'r';
  if (place === 'head') { left = right ? o.x + gap : o.x - gap - w; bottom = Math.max(76 /* 「边走边听」那一条在下面 */, foot + brow - h); tail = right ? 'hl' : 'hr'; }
  else if (q) { left = Math.max(EDGE, o.W - q.right - w); bottom = Math.max(q.least, Math.min(q.bottom, q.roof - h)); tail = 'b'; }
  else if (place === 'low') { left = inside(o.x + half - w); bottom = up; tail = 'r'; }
  else { left = right ? o.x + half : o.x - half - w; bottom = Math.max(EDGE, foot + o.tall * .5); }
  bottom = Math.round(Math.min(bottom, o.H - EDGE - h)); left = Math.round(left);
  return { ...f, px, py, l: left, left, ...(!/l$/.test(tail) && { right: o.W - left - w }), bottom, ...(place === 'head' && { top: o.H - bottom - h }), tail };
}
module.exports = { layout, web, len, setBig };
