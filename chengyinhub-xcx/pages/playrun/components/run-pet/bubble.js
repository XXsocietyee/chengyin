/* 气泡放哪、怎么断行。纯函数，单位 css px。
   layout(text, { x, y, tall, W, H, place, act }) → { lines, left, bottom, w, h, size, tail }
   x、y、tall 是宠物脚下的点和身高；place：'up' 头顶（故事角落）、'side' 旁边（做题）、'low' 脚下一条（没地方站的时候）
   最长两行，字先缩到 12，再不够就省略。 */
const EDGE = 12, PX = 14, PY = 10, LINE = 1.4, WIDE = 190;
/* 头顶离脚多高，按身高算：量自切图（待机 147/508，欢呼会蹿到顶） */
const TOP = { cheer: 1.43 }, TOP0 = 1.02;
const wide = c => (c.charCodeAt(0) > 0x2e7f || c === '…' ? 1 : .58);
const len = t => Array.from(t).reduce((s, c) => s + wide(c), 0);
const STICK = /[，。！？、；：…）」』”,.!?]/;
function wrap(text, em) {
  const c = Array.from(text), out = []; let s = '';
  c.forEach(k => { if (s && len(s + k) > em) { if (STICK.test(k) && s.length > 1) { out.push(s.slice(0, -1)); s = s.slice(-1) + k; } else { out.push(s); s = k; } } else s += k; });
  if (s) out.push(s); return out;
}
function fit(text, max) {
  for (const size of [14, 13, 12]) {
    const em = max / size, all = len(text); if (all <= em) return { size, lines: [text] };
    /* 两行尽量一样长，别剩一个字 */
    for (let e = Math.max(all / 2, 3); e <= em; e += .5) { const l = wrap(text, e); if (l.length <= 2) return { size, lines: l }; }
    const l = wrap(text, em); if (l.length <= 2) return { size, lines: l };
  }
  const l = wrap(text, max / 12), last = Array.from(l[1]); while (last.length && len(last.join('') + '…') > max / 12) last.pop();
  return { size: 12, lines: [l[0], last.join('') + '…'] };
}
function layout(text, o) {
  const half = o.tall * .55, l = o.x - half - EDGE, r = o.W - EDGE - (o.x + half), right = r > l;
  let place = o.place || 'side', max = Math.min(WIDE, place === 'side' ? Math.max(l, r) : o.W - 2 * EDGE) - 2 * PX, f;
  if (place === 'low') { f = { size: 14, lines: [text] }; if (len(text) * 14 > o.W - 2 * EDGE - 2 * PX) { place = 'side'; max = Math.min(WIDE, Math.max(l, r)) - 2 * PX; f = null; } }
  f = f || fit(text, max);
  const py = place === 'low' ? 6 : PY, w = Math.ceil(Math.max(...f.lines.map(len)) * f.size) + 2 * PX + 2, h = Math.ceil(f.lines.length * f.size * LINE) + 2 * py;
  const inside = (v, n) => Math.max(EDGE, Math.min(o.W - EDGE - n, v)), foot = o.H - o.y;
  let left, bottom, tail = right ? 'l' : 'r';
  if (place === 'up') { left = inside(right ? o.x - half * .3 : o.x + half * .3 - w, w); bottom = foot + o.tall * (TOP[o.act] || TOP0) + 6; }
  else if (place === 'low') { left = inside(o.x + half - w, w); bottom = Math.max(4, foot - 6 - h); tail = 't'; }
  else { left = right ? o.x + half : o.x - half - w; bottom = Math.max(EDGE, foot + o.tall * .5); }
  bottom = Math.min(bottom, o.H - EDGE - h);
  return { lines: f.lines, size: f.size, w, h, py, left: Math.round(left), bottom: Math.round(bottom), tail };
}
module.exports = { layout, len };
