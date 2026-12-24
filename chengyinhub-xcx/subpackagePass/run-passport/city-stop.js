// 城市那本前面各站的几面，和「走过的那条线」。都画在透明底上，盖在刻好网纹的卡面上：图嵌在卡里，一边散成斜的刻线；站名磨白，时刻和章是荧光墨。
// 只有画布和数，不碰显卡、不碰 wx。单位是页面像素，画布已经放大过，o.k 是放大了几倍
const { HEX, fat, clamp, random } = require('./kit.js');
const { lines } = require('./stardust-bag.js');
const { draw: stamp } = require('./stamp.js');
const { shade } = require('./skins/passport.js');
const TONE = require('./skins/passport-cyber.js');

const TAU = Math.PI * 2, LEAN = .30;   // 图散开的那条边斜多少
const SMALL = .0235;                   // 最小的字，页宽的倍数，和这本原来最小的一样
const INKPX = 380;                      // 一枚章最多画多少像素：屏上够清楚，墨那一步不占太久
const css = (c) => (c ? `rgb(${c.map((v) => Math.round(v * 255)).join(',')})` : TONE.solid);
const count = (s) => [...String(s || '')].length;
function box(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }

// 一个名字排几行、多大：放得下的里头挑字最大的
function setName(s, w, h, most, rows = 3) {
  const n = count(s); let best = { f: 0, L: [] };
  for (let r = 1; r <= rows; r += 1) { const L = r > 1 ? lines(s, Math.ceil(n / r)) : [String(s)]; if (r > 1 && L.some((t) => count(t) < 2)) continue; const f = Math.min(most, w / (Math.max(...L.map(count)) * 1.0), h / (L.length * 1.18)); if (f > best.f + .4) best = { f, L }; }
  return best;
}
// 图嵌进卡里。to 是散开的那一边：1 右、-1 左、0 不散
function inlay(x, im, a, b, w, h, to, { k, make, W, edge }) {
  const c = make(w * k, h * k), y = c.getContext('2d'), v = Math.max(w / im.width, h / im.height), r = W * .02, s = h * LEAN, m = 13, gap = W * .0105;
  y.scale(k, k); box(y, 0, 0, w, h, r); y.save(); y.clip(); y.drawImage(im, (w - im.width * v) / 2, (h - im.height * v) / 2, im.width * v, im.height * v); y.restore();
  if (to) { // 越往外刻线之间的空越宽，最后只剩细线
    if (to < 0) { y.translate(w, 0); y.scale(-1, 1); }
    y.globalCompositeOperation = 'destination-out'; y.fillStyle = TONE.solid; y.beginPath();
    for (let i = 0; i <= m; i += 1) { const u = (i + 1) / (m + 1), z = gap * (.12 + .74 * u), q = w - (m - i) * gap - z; y.moveTo(q, 0); y.lineTo(q + (i < m ? z : z + s), 0); y.lineTo(q + (i < m ? z : z + s) - s, h); y.lineTo(q - s, h); y.closePath(); }
    y.fill();
  }
  y.getImageData(0, 0, 1, 1); x.drawImage(c, a, b, w, h); c.width = c.height = 1;
  x.save(); x.lineWidth = Math.max(1 / k, .8); x.strokeStyle = edge; x.globalAlpha = .9;
  if (!to) { box(x, a, b, w, h, r); x.stroke(); } else {
    if (to < 0) { x.translate(a * 2 + w, 0); x.scale(-1, 1); }
    const z = w - (m + 1) * gap; x.beginPath(); x.moveTo(a + z, b); x.arcTo(a, b, a, b + h, r); x.arcTo(a, b + h, a + w, b + h, r); x.lineTo(a + z - s, b + h); x.stroke();
    x.strokeStyle = x.fillStyle = TONE.ink; x.globalAlpha = 1; x.lineWidth = W * .0048; const q = a + w + gap * .55; x.beginPath(); x.moveTo(q, b); x.lineTo(q - s, b + h); x.stroke();
  }
  x.restore();
}
// 没有图：窗里刻的是防伪那种细线。第几站定是哪一种，站名定花样，挨着的两站不会一样。回一张画布，当图用
const hash = (t) => { let h = 2166136261; for (const c of String(t)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
function etch(name, no, w, h, { edge, k, make }) {
  const c = make(w * k, h * k), x = c.getContext('2d'), r = random(hash(name) + no * 7919), kind = no % 4, R = Math.hypot(w, h) * .56, a = w * (.42 + r() * .16), b = h * (.42 + r() * .16), pen = (i, o) => { x.strokeStyle = i ? edge : TONE.ink; x.globalAlpha = o; };
  x.scale(k, k); x.fillStyle = shade(.55); x.fillRect(0, 0, w, h); x.lineWidth = Math.max(1 / k, w * .0034); x.lineJoin = 'round';
  if (kind === 0) { // 多边形一圈圈转着收进去
    const n = [3, 5, 6, 4, 8][Math.floor(r() * 5)], t = (r() > .5 ? 1 : -1) * (.045 + r() * .06), z = n < 5 ? 1.5 : 1.1; x.translate(a, b); x.rotate(r() * TAU);
    for (let i = 0; i < 44; i += 1) { const q = R * z * .935 ** i; x.rotate(t); pen(i % 4, .95 - .5 * i / 44); x.beginPath(); for (let j = 0; j < n; j += 1) x[j ? 'lineTo' : 'moveTo'](Math.cos(j / n * TAU) * q, Math.sin(j / n * TAU) * q); x.closePath(); x.stroke(); }
  } else if (kind === 1) { // 花瓣：同一条曲线错着角度叠
    const p = 5 + Math.floor(r() * 7), m = 18, d = .30 + r() * .16; x.translate(a, b);
    for (let i = 0; i < m; i += 1) { pen(i % 3, .85); x.beginPath(); for (let j = 0; j <= 150; j += 1) { const u = j / 150 * TAU, q = R * (i % 2 ? .52 : .92) * (1 - d + d * Math.cos(p * u + i / m * TAU)); x[j ? 'lineTo' : 'moveTo'](Math.cos(u) * q, Math.sin(u) * q); } x.stroke(); }
  } else if (kind === 2) { // 波：一条条挨着，腰身收紧
    const f = 1.2 + r() * 1.8, g = 2.2 + r() * 2.6, o = r() * TAU, m = 34;
    for (let i = 0; i < m; i += 1) { const v = i / (m - 1) * 2 - 1; pen(i % 5, .9); x.beginPath(); for (let j = 0; j <= 60; j += 1) { const u = j / 60, e = .30 + .42 * Math.abs(Math.sin(u * f * Math.PI + o)); x[j ? 'lineTo' : 'moveTo'](u * w, h * (.5 + v * e + .15 * Math.sin(u * g * Math.PI * 2 + o))); } x.stroke(); }
  } else { // 两圈水波碰在一起
    const q = [[w * (.12 + r() * .2), h * (.2 + r() * .6)], [w * (.68 + r() * .2), h * (.2 + r() * .6)]], z = h * (.052 + r() * .02);
    q.forEach(([X, Y], n) => { for (let i = 1; i < 30; i += 1) { pen(i % 6, n ? .8 : .6); x.beginPath(); x.arc(X, Y, z * i, 0, TAU); x.stroke(); } });
  }
  return c;
}
// 一枚荧光章，外面晕开一圈。top、low 是日期上下两行；小到看不清的那行不印
async function seal(x, top, low, a, b, d, seed, o) {
  const { k, date, make, rest, W, note } = o; if (note) note({ kind: 'seal', x: a - d * .53, y: b - d * .53, w: d * 1.06, h: d * 1.06, paint: (y, q) => seal(y, top, low, a, b, d, seed, { ...o, ...q, note: null }) });
  const z = Math.min(INKPX, Math.round(d * k)), c = make(z, z), s = make(24, 24), r = random(seed);
  await stamp(c, { stop: top || '', date, route: d * .0768 >= W * SMALL * .85 ? low || '' : '', ink: TONE.ink, seed }, rest);
  s.getContext('2d').drawImage(c, 2, 2, 20, 20); x.save(); x.translate(a, b); x.rotate((r() - .5) * .3);
  x.globalAlpha = .42; const g = d * 1.2; x.drawImage(s, -g / 2, -g / 2, g, g); x.globalAlpha = 1; x.drawImage(c, -d / 2, -d / 2, d, d); x.drawImage(c, -d / 2, -d / 2, d, d); x.restore(); c.width = c.height = s.width = s.height = 1; await rest();
}
// 站名，靠左，整块落在 (a, b) 起 w × h 的正中
function title(x, s, a, b, w, h, big) {
  const { f, L } = setName(s.name, w, h, big); let y = b + (h - L.length * f * 1.18) / 2; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillStyle = TONE.solid; x.font = `900 ${f}px ${fat}`;
  L.forEach((t) => { x.fillText(t, a, y + f * .59); y += f * 1.18; });
}
// 字底下压暗一点，网纹不抢字
function dim(x, a, b, w, h) { x.save(); x.translate(a + w / 2, b + h / 2); x.scale(w * .62, h * .62); const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, shade(.42)); g.addColorStop(.55, shade(.30)); g.addColorStop(1, shade(0)); x.fillStyle = g; x.fillRect(-1, -1, 2, 2); x.restore(); }

/* 画一面。face = {stops, wide, up}：up 真是上页（图在右），下页图在左；wide 的上页只有图、下页只有字和章。站名写大字，章里是到站的时间，一面里站名只出现一次。
   o：{seed, no 这一面头一站是第几站, date, route, make, rest, k 放大几倍, lamps 两种灯色} */
async function paintStop(x, { W, H }, face, o) {
  const m = W * .032, h = H - m * 2, t = { k: 2, no: 0, ...o, W, edge: css(o.lamps && o.lamps[1]) }, S = face.stops, pic = (s, i, a, b, w, z, to) => { const im = s.image || etch(s.name, t.no + i, w, z, t); inlay(x, im, a, b, w, z, to, t); if (!s.image) im.width = im.height = 1; };
  x.lineJoin = x.lineCap = 'round';
  if (face.wide) {
    const [s] = S; if (face.up) { pic(s, 0, m, m, W - m * 2, h, 0); await t.rest(); return; }
    dim(x, 0, m, W * .52, h); title(x, s, W * .055, m, W * .40, h, W * .094); await seal(x, s.time, t.route, W * .73, H / 2, W * .49, t.seed, t); return;
  }
  if (S.length === 1) {
    const [s] = S, w = W * .60, d = W * .325, side = face.up ? 1 : -1, tw = side > 0 ? W * .285 : W * .33, ta = side > 0 ? W * .05 : W * .635;
    pic(s, 0, side > 0 ? W - m - w : m, m, w, h, -side); await t.rest(); dim(x, side > 0 ? 0 : W * .62, m, W * .38, h);
    title(x, s, ta, m, tw, h - d, W * .076); await seal(x, s.time, t.route, side > 0 ? W * .04 + d / 2 : W * .965 - d / 2, H - m * .9 - d / 2, d, t.seed, t); return;
  }
  // 两站：一站一条，上下错开
  const g = W * .018, bh = (h - g) / 2, d = Math.min(bh, W * .285), w = W * .40;
  for (const [i, s] of S.entries()) {
    const b = m + i * (bh + g), side = i % 2 ? 1 : -1, tw = W * .215, ta = side < 0 ? W * .452 : m + d + W * .015;
    pic(s, i, side < 0 ? m : W - m - w, b, w, bh, -side); await t.rest(); dim(x, ta - W * .03, b, tw + W * .05, bh); title(x, s, ta, b, tw, bh, W * .064); await seal(x, s.time, t.route, side < 0 ? W - m - d / 2 : m + d / 2, b + bh / 2, d, t.seed + i * 5, t);
  }
}
// 这一路的章：名字长的分两行。给清点那一页盖满一面用
async function chop(s, D, o) { const n = count(s.name), L = n > 6 ? lines(s.name, Math.ceil(n / 2)) : [s.name, s.time], c = o.make(D, D); await stamp(c, { stop: L[0] || '', date: o.date, route: L.slice(1).join(''), ink: TONE.ink, seed: o.seed }, o.rest); const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(c, 0, 0); return c; }

/* ---------- 走过的那条线 ---------- */
// 怎么拐、每站在哪。只有站的先后，不按真方位。回 {nodes, path, pic, cw, f}；pic 是线头落上去的那张图的框
function track(names, b, W, image) {
  const n = names.length, cells = n + (image ? 1 : 0), rows = Math.min(4, Math.ceil(cells / 5)); let cols = Math.ceil(cells / rows); if (image && n > 1 && n % cols === 0) cols += 1;
  const cw = b.w / cols, rh = b.h / Math.ceil(cells / cols), nodes = [], path = [], cut = Math.min(cw * .2, rh * .2), most = Math.max(...names.map(count)), one = rh > W * .3; let pic = null;
  const f = clamp(Math.min(W * (n > 6 ? .036 : .046), (cw - W * .02) / Math.max(1, Math.ceil(most / 2))), W * SMALL, W * .06), room = f * 1.2 * (most * f > cw - W * .02 ? 2 : 1);
  names.forEach((name, i) => {
    const r = Math.floor(i / cols), c = i % cols, way = r % 2 ? -1 : 1, X = b.x + (way > 0 ? c + .5 : cols - c - .5) * cw, Y = b.y + r * rh + (n === 1 ? rh * .36 : one ? rh * (i % 2 ? .64 : .36) : Math.max(W * .03, (rh - room) * .42));
    if (image && i === n - 1) { const left = (cols - c) * cw, h = rh - f * 1.5, w = Math.min(left - W * .03, h * 2.5), x0 = X - way * cw * .5 + way * W * .015 + (way < 0 ? -w : 0) + way * (left - W * .03 - w) / 2; pic = { x: x0, y: b.y + r * rh + W * .004, w, h }; nodes.push({ name, x: x0 + w / 2, y: pic.y + h, w, last: true, way }); return; }
    nodes.push({ name, x: X, y: Y, w: cw - W * .02, r, way, last: i === n - 1, above: one && n > 1 && i % 2 === 0 });
  });
  const go = (x, y) => path.push([x, y]), first = nodes[0]; go(b.x - (n === 1 ? 0 : -cw * .06), pic && n === 1 ? pic.y + pic.h / 2 : first.y);
  nodes.forEach((q, i) => {
    const end = pic && i === n - 1, to = end ? [q.way > 0 ? pic.x : pic.x + pic.w, Math.min(pic.y + pic.h * .5, b.y + b.h)] : [q.x, q.y], p = path[path.length - 1], prev = nodes[i - 1], r = Math.floor(i / cols);
    if (prev && Math.floor((i - 1) / cols) !== r) { const w = Math.floor((i - 1) / cols) % 2 ? -1 : 1, e = w > 0 ? b.x + b.w : b.x; go(e - w * cut * .4 - w * cut, p[1]); go(e - w * cut * .4, p[1] + cut); go(e - w * cut * .4, to[1] - cut); go(e - w * cut * 1.4, to[1]); } else if (Math.abs(to[1] - p[1]) > 1) { const dy = to[1] - p[1], w = Math.sign(to[0] - p[0]), mid = (p[0] + to[0]) / 2, k = Math.min(Math.abs(dy), Math.abs(to[0] - p[0]) * .6) / 2; go(mid - w * k, p[1]); go(mid + w * k, to[1]); }
    go(...to);
  });
  if (n === 1 && !pic) go(b.x + b.w, first.y);
  return { nodes, path, pic, f };
}
const trace = (x, P) => { x.beginPath(); P.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[0], p[1])); };
/* x 写站名；框 = {x, y, w, h}；o.W 页宽。o.ink = {to 画线的那支笔, color, under 线底下垫的颜色, glow 要不要自己晕}，不给就画在 x 上。回排好的线，图由外面放到 pic 那个框里 */
function paintLine(x, b, line, o) {
  const { W } = o, names = line.names.length ? line.names : [o.route || o.date || ''], L = track(names, b, W, line.image), { to: y = x, color = TONE.ink, under = shade(.55), glow = true } = o.ink || {}, z = names.length === 1 ? W * .034 : W * .0175;
  y.save(); y.lineCap = y.lineJoin = 'round';
  if (glow) { y.strokeStyle = color; [[.050, .07], [.032, .12], [.020, .2]].forEach(([w, a]) => { y.globalAlpha = a; y.lineWidth = W * w; trace(y, L.path); y.stroke(); }); y.globalAlpha = 1; }
  if (under) { y.strokeStyle = under; y.lineWidth = W * .019; trace(y, L.path); y.stroke(); }
  y.strokeStyle = y.fillStyle = color; y.lineWidth = W * .0095; trace(y, L.path); y.stroke();
  const hex = (q, r) => { y.beginPath(); HEX.forEach((p, i) => y[i ? 'lineTo' : 'moveTo'](q.x + p[0] * r, q.y + p[1] * r)); y.closePath(); };
  L.nodes.forEach((q) => { if (L.pic && q.last) return; hex(q, z * (q.last ? 1.35 : 1)); y.fill(); if (names.length === 1) for (let i = 1; i < 6; i += 1) { y.lineWidth = W * .004; y.globalAlpha = 1 - i * .13; hex(q, z * (1.2 + i * .42)); y.stroke(); } }); y.restore();
  x.save(); x.fillStyle = o.text || TONE.solid; x.textAlign = 'center'; x.textBaseline = 'middle';
  L.nodes.forEach((q) => { if (L.pic && q.last) { const f = Math.min(L.f * 1.1, q.w / Math.max(1, count(q.name))); x.font = `900 ${Math.max(f, W * SMALL)}px ${fat}`; x.fillText(q.name, q.x, q.y + L.f * .8); return; }
    const f = names.length === 1 ? W * .10 : L.f, s = count(q.name) * f > q.w ? setName(q.name, q.w, f * 2.5, f, 2) : { f, L: [q.name] }; x.font = `900 ${s.f}px ${fat}`; s.L.forEach((t, i) => x.fillText(t, q.x, q.above ? q.y - W * .028 - s.f * (.58 + (s.L.length - 1 - i) * 1.16) : q.y + (names.length === 1 ? W * .115 : W * .028) + s.f * (.58 + i * 1.16))); });
  x.restore(); return L;
}

module.exports = { paintStop, paintLine, track, trace, setName, count, chop };
