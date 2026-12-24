// 末世那本前面的各站、走过的那条线。都直接印在再生纸上：图是两块版套出来的（青黑的网点、橘红的线，没对准），几点到的是喷漆漏版，章是红橡皮。
// 单位是页面像素，(0, 0) 是这一面的左上角。o：{seed, date, route, make, rest, k 画布比页面密几倍}
const { SEAL, SANS, fat, random, clamp: cl, smooth: sm } = require('./kit.js');
const { draw: seal } = require('./stamp.js');
const { freeCanvas } = require('../../core/canvas.js');
const tone = require('../../skins/passport-survival.js');

const rgb = (f) => f(1).match(/[\d.]+/g).slice(0, 3).map((v) => v / 255), TAU = Math.PI * 2;
const GREEN = rgb(tone.green).map((v) => v * .62), ORANGE = rgb(tone.orange);
const EDGE = .045, LINE = 1.22, TINY = .0235;       // 离边、行高、最小的字（页宽的倍数，和 kit.js 的 words 同一个）
const noise = (R, n) => { const N = Float32Array.from({ length: n * n }, R); return (u, v) => { const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, p = i & n - 1, q = i + 1 & n - 1, y = (j & n - 1) * n, z = (j + 1 & n - 1) * n; return (N[y + p] * (1 - a) + N[y + q] * a) * (1 - b) + (N[z + p] * (1 - a) + N[z + q] * a) * b; }; };

/* ---------- 图：两块版 ---------- */
// 回一张 w × h 的墨，透明底，正片叠到纸上。大图分几段算，中间让帧。w 是页宽，网点的粗细跟它走
async function plate(im, w, h, W, { k, make, rest, seed, fine = 1 }) {
  const m = Math.max(1, Math.round(w * k)), n = Math.max(1, Math.round(h * k)), c = make(m, n), x = c.getContext('2d'), z = Math.max(m / im.width, n / im.height), a = m / z, b = n / z;
  x.imageSmoothingQuality = 'high'; x.drawImage(im, (im.width - a) / 2, (im.height - b) * .42, a, b, 0, 0, m, n);
  const I = x.getImageData(0, 0, m, n), d = I.data, L = new Uint8Array(m * n), hist = new Uint32Array(256);
  for (let i = 0, j = 0; i < L.length; i += 1, j += 4) { const v = L[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8; hist[v] += 1; }
  // 太黑、太灰的照片先拉开：最暗的 3% 到最亮的 3%，中间调往亮里抬，墨不糊成一团
  const cut = (from, step) => { let s = 0, i = from; while (s < L.length * .03 && i >= 0 && i < 256) { s += hist[i]; i += step; } return i - step; }, lo = cut(0, 1), hi = Math.max(lo + 24, cut(255, -1)); let sum = 0; for (let i = 0; i < 256; i += 1) sum += cl((i - lo) / (hi - lo)) * hist[i];
  const g = cl(Math.log(.56) / Math.log(cl(sum / L.length, .06, .94)), .42, 1.5), D = Float32Array.from({ length: 256 }, (_, i) => 1 - Math.pow(cl((i - lo) / (hi - lo)), g));
  await rest();
  const R = random(seed), N = noise(R, 64), f = TAU / Math.max(3.2, W * .0088 * fine * k) * .7071, p = TAU / Math.max(3, W * .0068 * fine * k), A = Float32Array.from({ length: m + n }, (_, i) => Math.cos(i * f) * .25), B = Float32Array.from({ length: m + n }, (_, i) => Math.cos((i - n) * f) * .25), C = Float32Array.from({ length: m + n * 3 }, (_, i) => Math.cos(i * p * .316) * .5 + .5);
  const ox = Math.round(W * .0046 * k), oy = Math.round(W * .003 * k), e = W * .011 * fine * k, q = 1 / (W * k), T = [0, 0, 0];
  for (let y = 0; y < n; y += 1) {
    if (y % 160 === 159) await rest();
    const ey = Math.min(y, n - 1 - y), Y = Math.max(0, y - oy) * m;
    for (let u = 0; u < m; u += 1) {
      const i = y * m + u, j = i * 4, edge = Math.min(u, m - 1 - u, ey), big = N(u * q * 9, y * q * 9), s = D[L[i]], o = D[L[Y + Math.max(0, u - ox)]], warm = (d[j] - d[j + 2]) / 255;
      let ink = 1 - Math.max(0, big - .62) * 1.1; if (edge < e * 1.6) ink *= cl((edge - e * (N(u * q * 37, y * q * 37) * .55 + N(u * q * 170 + 9, y * q * 170) * .32 + big * .5 - .2)) * .8);
      // 青黑：一半网点一半实墨，脸和字还认得出；橘红：平一点，暖的地方多
      const a1 = ink * cl(.42 * s * s + .62 * cl((s * 1.06 - (.5 + A[u + y] + B[u - y + n])) * 3 + .45)), a2 = ink * cl((.16 + .62 * o + .55 * warm) * (.62 + .55 * C[u + y * 3]), 0, .86);
      let t = 1; for (let v = 0; v < 3; v += 1) { T[v] = (1 - a1 * (1 - GREEN[v])) * (1 - a2 * (1 - ORANGE[v])); if (T[v] < t) t = T[v]; }
      const al = 1 - t; for (let v = 0; v < 3; v += 1) d[j + v] = al > .004 ? (T[v] - t) / al * 255 : 0; d[j + 3] = al * 255;
    }
  }
  x.putImageData(I, 0, 0); return c;
}
async function print(x, im, box, W, o) { const [a, b, w, h] = box, c = await plate(im, w, h, W, o); x.drawImage(c, a, b, w, h); freeCanvas(c); await o.rest(); }

/* ---------- 字 ---------- */
const wide = (x, s) => x.measureText(s).width, STOP = '，。、；：！？」』）》…,.!?', OPEN = '「『（《';
function wrap(x, s, w) { const L = ['']; for (const ch of s) { const l = L.length - 1; if (L[l] && wide(x, L[l] + ch) > w && !(STOP.includes(ch) && wide(x, L[l]) <= w)) { const c = L[l].slice(-1); if (L[l].length > 1 && OPEN.includes(c)) { L[l] = L[l].slice(0, -1); L.push(c + ch); } else L.push(ch); } else L[l] += ch; } return L; }
// 一段字放进 w × h：最大 max，一档一档往下试，行数和大小都由它定。末行只剩一个字就再小一点
function fit(x, s, w, h, max, min, font = fat, wt = 900, line = LINE) {
  let f = max, L; for (let i = 0; i < 40; i += 1) { x.font = `${wt} ${f}px ${font}`; L = wrap(x, s, w); const end = L[L.length - 1]; if (f <= min || (L.length * f * line <= h && L.every((v) => wide(x, v) <= w * 1.02) && !(L.length > 1 && [...end].length < 2))) break; f = Math.max(min, f * .95); } return { f, L, h: L.length * f * line, w: Math.max(...L.map((v) => wide(x, v))) };
}
// 写出来：t 是第一行的上沿，at 0 靠左、1 靠右、.5 居中
function write(x, q, a, t, ink, at = 0, font = fat, wt = 900, line = LINE) { x.font = `${wt} ${q.f}px ${font}`; x.fillStyle = ink; x.textAlign = at ? (at === 1 ? 'right' : 'center') : 'left'; x.textBaseline = 'alphabetic'; q.L.forEach((s, i) => x.fillText(s, a, t + (i + .5) * q.f * line + q.f * .37)); }
// 喷漆漏版：每个字中间留一道连版的筋，边上飘出一点漆。两块版各喷一次
function spray(x, s, a, y, f, W, R, at = 0) {
  x.save(); x.font = `900 ${f}px ${fat}`; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; const w = wide(x, s); a -= w * at; const b = y + f * .36;
  x.fillStyle = tone.orange(.5); x.fillText(s, a + W * .0045, b + W * .003); x.fillStyle = tone.green(.92); x.fillText(s, a, b);
  for (let i = 0; i < 46; i += 1) { x.globalAlpha = .12 + R() * .4; x.beginPath(); x.arc(a + (R() * 1.12 - .06) * w, y + (R() - .5) * f * 1.15, W * (.0006 + R() * R() * .0022), 0, TAU); x.fill(); } x.restore();
  return w;
}
const bars = (x, s, a, y, f) => { x.save(); x.globalCompositeOperation = 'destination-out'; x.fillStyle = tone.solid; x.font = `900 ${f}px ${fat}`; let u = a; for (const ch of s) { const w = wide(x, ch); if (ch !== ':') x.fillRect(u + w / 2 - f * .032, y - f * .6, f * .064, f * 1.2); u += w; } x.restore(); };
function clock(x, s, a, y, f, W, R, at = 0) { x.font = `900 ${f}px ${fat}`; const w = wide(x, s); spray(x, s, a, y, f, W, R, at); bars(x, s, a - w * at, y, f); return w; }

/* ---------- 章 ---------- */
async function stamp(x, stop, cx, cy, r, o, seed, plain) {
  const z = r * 2 / .96, c = o.make(z * o.k, z * o.k), R = random(seed); await seal(c, { stop, date: o.date, route: plain ? '' : o.route, ink: tone.red, seed }, o.rest);
  x.save(); x.translate(cx, cy); x.rotate((R() - .5) * .34); x.globalAlpha = .93; x.drawImage(c, -z / 2, -z / 2, z, z); x.restore(); freeCanvas(c); await o.rest();
}
// 没对准的一道裁切线
function perf(x, a, b, w, W) { [[tone.orange(.34), 0], [tone.green(.42), W * .0035]].forEach(([c, d]) => { x.strokeStyle = c; x.lineWidth = W * .0022; x.setLineDash([W * .011, W * .008]); x.beginPath(); x.moveTo(a + d, b + d); x.lineTo(a + w + d, b + d); x.stroke(); }); x.setLineDash([]); }

/* ---------- 一面 ----------
   place 只算摆在哪，不画：图 pic、站名 name、时刻 time、章 seal，都是 [x, y, 宽, 高]（章是 [圆心, 半径]），flip 图在右边 */
function place({ W, H }, face, up, odd) {
  const e = EDGE * W, top = H * .075, w = W - e * 2, tall = H * .85, out = [];
  if (face.wide) {
    const s = face.stops[0];
    if (up) return [s.image ? { s, pic: [e, top, w, tall] } : { s, big: [e, top, w, tall] }];
    const r = SEAL.r * W * .94; return [{ s, name: [e, H * (s.time ? .14 : .2), W * .43, H * (s.time ? .4 : .6)], time: s.time && [e, H * .70, W * .115], seal: [W * .70, H * .5, r] }];
  }
  if (face.stops.length < 2) {
    const s = face.stops[0], flip = odd, pw = W * .49, a = flip ? W - e - pw : e, t = flip ? e : e + pw + W * .035, tw = w - pw - W * .035;
    if (!s.image) { const r = W * .218, cx = flip ? W - e - r : e + r + W * .01; return [{ s, big: [flip ? e : e + r * 2 + W * .045, top, w - r * 2 - W * .045, H * (s.time ? .55 : .85)], time: s.time && [flip ? e : e + r * 2 + W * .05, H * .78, W * .105], seal: [cx, H * .5, r] }]; }
    const r = Math.min(tw * .43, W * .168); return [{ s, pic: [a, top, pw, tall], name: [t, top, tw, H * .27], time: s.time && [t, H * .405, W * .066], seal: [t + tw - r - W * .004, H * (s.time ? .715 : .68), s.time ? r * .94 : r], small: 1 }];
  }
  face.stops.slice(0, 2).forEach((s, i) => {
    const flip = !!i !== odd, y = H * (i ? .525 : .055), h = H * .42, pw = W * .40, r = h * .47, a = flip ? W - e - pw : e, c = flip ? e + r : W - e - r, g = W * .026, t = flip ? e + r * 2 + g : e + pw + g, tw = w - pw - r * 2 - g * 2;
    out.push({ s, pic: s.image && [a, y, pw, h], name: s.image ? [t, y, tw, h * (s.time ? .62 : 1)] : [flip ? t : e, y, tw + pw + g, h * (s.time ? .6 : 1)], time: s.time && [s.image || flip ? t : e, y + h * .83, W * .048], seal: [c, y + h / 2, r], plain: 1, mid: 1, line: i && H * .5 });
  });
  return out;
}
// 画一面。up 上半页；odd 换一边放图，几面连着看不呆板
async function paintStop(x, { W, H }, face, o) {
  const q = { k: 2, ...o }, R = random(q.seed + 5), list = place({ W, H }, face, !!q.up, !!q.odd); let n = 0;
  for (const p of list) {
    const { s } = p, seed = q.seed + 17 * (n += 1);
    if (p.line) perf(x, W * EDGE, p.line, W * (1 - EDGE * 2), W);
    if (p.pic) await print(x, s.image, p.pic, W, { ...q, seed });
    if (p.big) { const [a, b, w, h] = p.big, t = fit(x, s.name, w * .94, h * .9, H * .58, W * TINY, fat, 900, 1.12); t.L.forEach((v, i) => { const y = b + h / 2 + (i - (t.L.length - 1) / 2) * t.f * 1.12; clock(x, v, a + w / 2, y, t.f, W, R, .5); }); }
    if (p.name) { const [a, b, w, h] = p.name, t = fit(x, s.name, w, h, W * (p.pic ? (p.mid ? .06 : .072) : p.mid ? .075 : .095), W * TINY); write(x, t, a, p.mid && !p.time ? b + (h - t.h) / 2 : b, tone.ink); }
    if (p.time) clock(x, s.time, p.time[0], p.time[1], p.time[2], W, R);
    if (p.seal) await stamp(x, s.name, ...p.seal, q, seed, p.plain);
  }
}

/* ---------- 走过的那条线 ----------
   站名一行行排开，红铅笔从第一站一路连过去，来回拐，线头落在最后一站的图上。只看先后，不看方位 */
function route({ x: a, y: b, w, h }, n, image, W, long) {
  const m = n - 1, pw = m ? Math.min(w * .36, W * .34) : Math.min(w * .62, W * .52), ph = Math.min(h * (m ? .74 : .78), pw * .92), pic = [a + w - pw, b + h * .04, pw, ph], L = w - pw - W * .05; let best = null;
  for (let c = 1; c <= Math.max(1, Math.min(m, 4)); c += 1) { const r = Math.ceil(m / c), cw = L / c, ch = h / Math.max(1, r), f = Math.min(W * .052, cw * .86 / Math.max(2, long), ch * .44); if (!best || f > best.f * .86) best = { c, r, cw, ch, f }; }
  const { c, r, cw, ch } = best, pts = Array.from({ length: m }, (_, i) => { const row = Math.floor(i / c), right = (r - 1 - row) % 2 === 0, col = i % c; return { x: a + (right ? col : c - 1 - col) * cw + W * .014, y: b + row * ch + ch * .28, right }; });
  return { pts, pic, f: best.f, cw, ch, end: [pic[0] + pw * (image ? .16 : .5), pic[1] + ph * (image ? .72 : m ? .5 : .42)] };
}
async function paintLine(x, box, line, o) {
  const q = { k: 2, ...o }, W = q.W || box.w / .91, R = random(q.seed + 91), all = line.names, last = all[all.length - 1] || '', rest = all.slice(0, -1), G = route(box, all.length, line.image, W, Math.max(0, ...rest.map((s) => [...s].length)));
  const [pa, pb, pw, ph] = G.pic; if (line.image) await print(x, line.image, G.pic, W, { ...q, seed: q.seed + 3 });
  // 铅笔：两道叠着，一粗一细，手有点抖
  const P = []; const lead = (a, b, bow = 0) => { const n = Math.max(4, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / (W * .02))), dx = b[0] - a[0], dy = b[1] - a[1]; for (let i = 0; i <= n; i += 1) { const u = i / n, s = Math.sin(u * Math.PI) * bow; P.push([a[0] + dx * u + dy * s + (R() - .5) * W * .003, a[1] + dy * u - dx * s + (R() - .5) * W * .003]); } };
  const pts = G.pts.map((p) => [p.x, p.y]); if (!pts.length) pts.push([box.x + W * .02, box.y + box.h * .72]); pts.forEach((p, i) => { if (i) lead(pts[i - 1], p, p[1] === pts[i - 1][1] ? 0 : (G.pts[i].right ? -.16 : .16)); }); lead(pts[pts.length - 1], G.end, -.10);
  x.save(); x.strokeStyle = tone.red; x.lineCap = x.lineJoin = 'round'; for (const [w, al, d] of [[.0085, .34, .0012], [.0042, .8, 0]]) { x.lineWidth = W * w; x.globalAlpha = al; x.beginPath(); P.forEach((p, i) => x[i ? 'lineTo' : 'moveTo'](p[0] + W * d, p[1] + W * d)); x.stroke(); }
  // 站：圈一下。最后一站打叉
  x.globalAlpha = .92; x.lineWidth = W * .0042; const ring = (a, b, r) => { x.beginPath(); for (let i = 0; i <= 26; i += 1) { const t = i / 24 * TAU + .6, z = r * (1 + (R() - .5) * .10 + i * .006); x[i ? 'lineTo' : 'moveTo'](a + Math.cos(t) * z, b + Math.sin(t) * z); } x.stroke(); };
  G.pts.forEach((p) => { x.fillStyle = tone.red; x.beginPath(); x.arc(p.x, p.y, W * .0058, 0, TAU); x.fill(); ring(p.x, p.y, W * .0125); });
  const [ea, eb] = G.end, z = W * (line.image ? .022 : rest.length ? .040 : .062); x.lineWidth = W * (line.image ? .0075 : .0105); x.beginPath(); x.moveTo(ea - z, eb - z * .9); x.lineTo(ea + z, eb + z); x.moveTo(ea + z * .9, eb - z); x.lineTo(ea - z, eb + z * .9); x.stroke(); if (!line.image) { x.lineWidth = W * .005; ring(ea, eb, z * 1.9); } if (!rest.length) { x.lineWidth = W * .0042; ring(...pts[0], W * .0125); } x.restore();
  await q.rest();
  G.pts.forEach((p, i) => { const t = fit(x, rest[i], G.cw * .94, G.ch * .66, G.f, W * TINY); write(x, t, p.x - W * .012, p.y + W * .017, tone.ink); });
  // 只走过一站：线从这条路线的名字起
  if (!rest.length && q.route && q.route !== last) write(x, fit(x, q.route, box.w - pw - W * .04, box.h * .3, W * .052, W * TINY), box.x, pts[0][1] - W * .078, tone.ink);
  const t = fit(x, last, pw, box.h - ph - box.h * .06, W * (rest.length ? .06 : .085), W * TINY), y = line.image ? pb + ph + W * .008 : eb + z * 1.9 + W * .02; write(x, t, line.image ? pa : ea, y, tone.ink, line.image ? 0 : .5);
}

module.exports = { paintStop, paintLine, place, route, plate, fit, write, clock, TINY };
