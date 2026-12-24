/* 气泡放哪、怎么断行。纯函数，单位 css px。
   layout(text, { x, y, tall, W, H, place, act }) → { lines, left, bottom, w, h, size, tail }
   x、y、tall 是宠物脚下的点和身高；place：'head' 头的旁边（故事角落）、'side' 旁边（做题）、'low' 头顶一条（站到按钮右边的时候，话在按钮上面，不压按钮）
   故事角落照原型写满一行再换，别处两行尽量一样长。两行放不下字先缩到 12，再不够就排三行，一个字都不省。 */
const EDGE = 12, PX = 14, PY = 10, LINE = 1.4, WIDE = 190;
/* 故事角落照原型：离中线 43、上沿离脚 135（身高 103），最宽 236，字 15；都按那时的大小 .9 换算 */
const HEAD = { side: 43 / 103.3, top: 135.1 / 103.3, wide: 212, size: 13.5, px: 13.5 };
/* 微信里把字调大了，故事角落的气泡跟着放大（1～1.3），index.js 建的时候给 */
let big = 1; const setBig = k => { big = k || 1; };
const wide = c => (c.charCodeAt(0) > 0x2e7f || c === '…' ? 1 : .58);
const len = t => Array.from(t).reduce((s, c) => s + wide(c), 0);
const STICK = /[，。！？、；：…）」』”,.!?]/;
function wrap(text, em) {
  const c = Array.from(text), out = []; let s = '';
  c.forEach(k => { if (s && len(s + k) > em) { if (STICK.test(k) && s.length > 1) { out.push(s.slice(0, -1)); s = s.slice(-1) + k; } else { out.push(s); s = k; } } else s += k; });
  if (s) out.push(s); return out;
}
function fit(text, max, big) {
  for (const size of [big || 14, 13, 12]) {
    const em = max / size, all = len(text); if (all <= em) return { size, lines: [text] };
    /* 两行尽量一样长，别剩一个字 */
    for (let e = Math.max(all / 2, 3); e <= em; e += .5) { const l = wrap(text, e); if (l.length <= 2) return { size, lines: l }; }
    const l = wrap(text, em); if (l.length <= 2) return { size, lines: l };
  }
  return { size: 12, lines: wrap(text, max / 12) };
}
/* 做题的气泡，数字和网页 pet.css 的 .pt__bub 一样：离宠物那个 150×159 格子的右边（或左边 left）和底边多远，都跟着大小 s 缩。
   web(text, {right|left, bottom, max 含内边距, size, lh, pad:[上下, 左右], zoom 网页另外把整个气泡放大几倍（尺寸已经是放大后的，只有弹起来沉的那 8 像素要跟着乘）}, {x, y 脚下, s, W, H, low}) */
const CELL = [150, 159, 38 * 159 / 508], WEB = { right: 118, bottom: 66, max: 190, size: 15, lh: 1.4, pad: [11, 15] };
/* even：行数不变，几行尽量一样长（网页 text-wrap: balance） */
function even(text, em, on) {
  const l = wrap(text, em); if (!on || l.length < 2) return l;
  for (let e = Math.max(1, Math.floor(len(text) / l.length)); e < em; e += .5) { const m = wrap(text, e); if (m.length <= l.length) return m; }
  return l;
}
function web(text, b, o) {
  const q = { ...WEB, ...(b && b.left != null ? { right: null } : null), ...b }, s = o.s, z = q.size * s, py = q.pad[0] * s, px = q.pad[1] * s, room = o.W - 2 * EDGE;
  const max = Math.min(q.max * s, room), lines = even(text, Math.max(1, (max - 2 * px) / z + .01), q.even), w = lines.length > 1 ? max : Math.min(max, len(text) * z + 2 * px + 1), h = lines.length * z * q.lh + 2 * py;
  const l = o.x - CELL[0] / 2 * s, r = o.x + CELL[0] / 2 * s, left = q.left != null ? l + q.left * s : r - q.right * s - w, bottom = o.H - (o.y + CELL[2] * s) + q.bottom * s, n = v => +v.toFixed(2);
  return { lines, size: n(z), lh: q.lh, py: n(py), px: n(px), w: n(w), h: n(h), left: n(Math.max(EDGE, Math.min(o.W - EDGE - w, left))), bottom: n(Math.max(4, Math.min(o.H - EDGE - h, bottom))), sink: n(8 * s * (q.zoom || 1)), tail: q.left != null ? 'l' : 'r' };
}
/* 写满再换行，和网页一样，几行都行；微信里字调大了、放不下两行，就先退回原来的大小 */
function fill(text, max) {
  for (const size of [+(HEAD.size * big).toFixed(2), HEAD.size]) { const lines = wrap(text, max / size); if (lines.length < 3 || size === HEAD.size) return { size, lines, full: lines.length > 1 }; }
}
function layout(text, o) {
  const half = o.tall * .55, l = o.x - half - EDGE, r = o.W - EDGE - (o.x + half), right = r > l;
  const gap = o.tall * HEAD.side, room = Math.max(o.x, o.W - o.x) - gap - EDGE;
  let place = o.place || 'side', px = place === 'head' ? HEAD.px : PX, max = (place === 'head' ? Math.min(HEAD.wide * big, room) : Math.min(WIDE, place === 'side' ? Math.max(l, r) : o.W - 2 * EDGE)) - 2 * px, f;
  if (place === 'low') { px = o.box ? 13 : PX; max = (o.box ? o.box.max : o.W - 2 * EDGE) - 2 * px; f = o.box ? { size: 15, lines: even(text, max / 15, true) } : fit(text, max); }
  f = f || (place === 'head' ? fill(text, max) : fit(text, max));
  const py = place === 'low' ? 6 : PY, w = place === 'low' ? Math.min(max + 2 * px, Math.ceil(Math.max(...f.lines.map(len)) * f.size + 2 * px) + 2) : f.full ? Math.floor(max + 2 * px) : Math.ceil(Math.max(...f.lines.map(len)) * f.size + 2 * px) + (place === 'head' ? 0 : 2), h = Math.ceil(f.lines.length * f.size * LINE) + 2 * py;
  const inside = (v, n) => Math.max(EDGE, Math.min(o.W - EDGE - n, v)), foot = o.H - o.y;
  let left, bottom, tail = right ? 'l' : 'r';
  if (place === 'head') { left = right ? o.x + gap : o.x - gap - w; bottom = Math.max(EDGE, foot + o.tall * HEAD.top - h); tail = right ? 'hl' : 'hr'; }
  else if (place === 'low') { left = inside(o.x + half - w, w); bottom = foot + o.tall + 8; tail = 'r'; if (o.box) { const q = o.box; tail = 'b'; left = Math.max(EDGE, o.W - q.right - w); bottom = Math.max(q.least, Math.min(q.bottom, q.roof - h)); } }
  else { left = right ? o.x + half : o.x - half - w; bottom = Math.max(EDGE, foot + o.tall * .5); }
  bottom = Math.min(bottom, o.H - EDGE - h);
  return { lines: f.lines, size: f.size, w, h, py, left: Math.round(left), bottom: Math.round(bottom), tail };
}
module.exports = { layout, web, len, setBig };
