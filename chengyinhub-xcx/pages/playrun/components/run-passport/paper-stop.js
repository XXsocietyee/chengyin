// 纸本：一站印成一面，走过的站连成一条线。图不贴，照钞票的雕线印进纸里：一道道横线随明暗变粗变细，边上淡进纸。不碰 wx
// 画在透明的画布上，只有墨；纸和底线由外面垫。单位是页面像素，一面从 (0, 0) 到 (W, H)
const { SANS, fat, HEX, die, paw, clamp: cl, mix: mx, smooth: sm, random } = require('./kit.js');
const { draw: seal } = require('./stamp.js');
const { rose, marks } = require('./paper-paint.js');
const tone = require('../../skins/passport-paper.js');

const TAU = Math.PI * 2, INK = [31, 45, 170], LEAST = .0235;   // LEAST：这本书里最小的字，页宽的倍数
const STOP = /[，。！？、；：」』”）…]/;

/* ---------- 字 ---------- */
// 一段字排进 w 宽、最多 lines 行：先用大的，放不下再小；标点不起头，末行不只剩一个字
function flow(x, s, w, h, { size, least, lines = 3, font = fat, weight = 900, lead = 1.32 }) {
  const all = [...String(s)], cut = (f, most) => {
    x.font = `${weight} ${f}px ${font}`; const L = ['']; let n = 0;
    all.forEach((ch) => { if (ch === '\n') { L.push(''); n = 0; return; } const m = x.measureText(ch).width; if (n + m > most && L[L.length - 1] && !STOP.test(ch)) { L.push(''); n = 0; } L[L.length - 1] += ch; n += m; });
    return L.filter(Boolean);
  };
  let f = size, L = cut(f, w);
  while (f > least && (L.length > lines || L.length * f * lead > h || L.some((l) => x.measureText(l).width > w * 1.04))) { f = Math.max(least, f * .95); L = cut(f, w); }
  if (L.length > 1 && [...L[L.length - 1]].length < [...L[0]].length * .6) for (let k = .95; k > .5; k -= .05) { const M = cut(f, w * k); if (M.length !== L.length) break; L = M; }
  return { f, L, h: L.length * f * lead, lead, set: `${weight} ${f}px ${font}` };
}
// 从 y 往下写，at 是左边、正中或右边
function put(x, q, at, y, align, ink = tone.ink) { x.font = q.set; x.fillStyle = ink; x.textAlign = align; x.textBaseline = 'alphabetic'; q.L.forEach((s, i) => x.fillText(s, at, y + (i + .5) * q.f * q.lead + q.f * .37)); return y + q.h; }

/* ---------- 雕线 ---------- */
// 一张图印成雕线。box 是页面像素，k 一像素画几点；fade(u, v) 那一处印几成（0～1）
async function engrave(im, box, k, fade, { make, rest, seed }) {
  const w = Math.max(1, Math.round(box.w * k)), h = Math.max(1, Math.round(box.h * k)), c = make(w, h), x = c.getContext('2d'), z = Math.max(w / im.width, h / im.height), p = w / z, q = h / z;
  x.imageSmoothingQuality = 'high'; x.drawImage(im, (im.width - p) / 2, (im.height - q) * .42, p, q, 0, 0, w, h); await rest();
  const I = x.getImageData(0, 0, w, h), d = I.data, bin = new Uint32Array(256); let n = 0;
  for (let i = 0; i < d.length; i += 4 * 13) { bin[(d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8] += 1; n += 1; }
  // 太暗、太灰的先拉开，再把中间那一档调到不深不浅
  const at = (u) => { let s = 0; for (let i = 0; i < 256; i += 1) { s += bin[i]; if (s >= n * u) return i; } return 255; }, lo = at(.02), span = Math.max(48, at(.98) - lo), g = cl(Math.log(.56) / Math.log(cl((at(.5) - lo) / span, .06, .94)), .42, 1.7), bow = Float32Array.from({ length: 256 }, (_, i) => cl((i - lo) / span) ** g);
  const gap = box.gap * k, s0 = seed % 7, a = TAU / (w * .9), b = TAU / (h * 1.1), S = new Float32Array(w), C = new Float32Array(w), S2 = new Float32Array(w), amp = gap * 2.1, F = new Float32Array(w + 1);
  for (let i = 0; i < w; i += 1) { S[i] = Math.sin(i * a + s0); C[i] = Math.cos(i * a + s0); S2[i] = Math.sin(i * a * 2.7 + s0 * 2) * .35; }
  const soft = 1.1 / gap, step = Math.max(8, Math.round(9e4 / w));
  await rest();
  for (let j = 0; j < h; j += 1) {
    if (j && j % step === 0) await rest();
    const sy = Math.sin(j * b), cy = Math.cos(j * b); for (let i = 0; i <= w; i += 8) F[i] = fade(i / w, j / h);
    for (let i = 0, o = j * w * 4; i < w; i += 1, o += 4) {
      const i0 = i & ~7, m = i0 + 8 <= w ? F[i0] + (F[i0 + 8] - F[i0]) * (i - i0) / 8 : F[i0]; if (m < .01) { d[o + 3] = 0; continue; }
      const l = bow[(d[o] * 77 + d[o + 1] * 150 + d[o + 2] * 29) >> 8], dark = 1 - l;
      // 线跟着明暗微微起伏，像刻在浮雕上；越暗线越粗，最暗也留一丝纸
      let v = (j + (S[i] * cy + C[i] * sy + S2[i]) * amp) / gap - dark * .55; v -= Math.floor(v); v = Math.abs(v - .5) * 2;
      const wide = (.06 + .86 * dark) * m, t = cl((wide - v) / (soft * 2) + .5) * Math.min(1, wide * 5), wash = dark * .40 * m, e = t * .80 + (1 - t) * wash, u = .50 * (1 - t * .45);
      d[o] = mx(INK[0], d[o] * .86, u); d[o + 1] = mx(INK[1], d[o + 1] * .86, u); d[o + 2] = mx(INK[2], d[o + 2] * .92 + 14, u); d[o + 3] = 255 * e;
    }
  }
  x.putImageData(I, 0, 0); return c;
}
const scaleOf = (x) => { const m = x.getTransform && x.getTransform(); return m && m.a ? Math.hypot(m.a, m.b) : 1; };
async function print(x, im, box, fade, o) { const c = await engrave(im, box, o.k || scaleOf(x), fade, o); x.drawImage(c, box.x, box.y, box.w, box.h); c.width = c.height = 1; await o.rest(); }
// 四种图都没有：那一块刻一朵扭索花
function flower(x, box, W, k) { const R = Math.min(box.w * .56, box.h * .47); rose(x, { x: box.x + box.w / 2, y: box.y + box.h / 2, r0: R * .27, R }, k); x.fillStyle = tone.ink; x.globalAlpha = .55; paw(x, box.x + box.w / 2, box.y + box.h / 2, R * .13); x.globalAlpha = 1; }

/* ---------- 章 ---------- */
async function visa(x, W, a, b, r, name, seed, o) {
  const k = o.k || scaleOf(x), R = random(seed + 63), z = r * 2 / .96, c = o.make(Math.round(z * k), Math.round(z * k)); await seal(c, { stop: name, date: o.date, route: o.route, ink: tone.ink, seed }, o.rest);
  x.save(); x.translate(a, b); x.rotate((R() - .5) * .30); x.globalAlpha = .80 + .16 * R(); x.drawImage(c, -z / 2, -z / 2, z, z); x.restore(); c.width = c.height = 1; await o.rest();
}
// 站名和几点到的，竖着摞在 (at, y) 起，正中落在 y
function title(x, W, s, at, y, w, h, align, big) {
  const q = flow(x, s.name, w, h * (s.time ? .76 : 1), { size: W * big, least: W * LEAST, lines: 3, lead: 1.2 }), t = s.time ? flow(x, s.time, w, h * .3, { size: W * Math.max(LEAST, big * .52), least: W * LEAST, lines: 1, font: SANS, weight: 600, lead: 1.5 }) : { h: 0 }, y0 = y - (q.h + t.h) / 2;
  put(x, q, at, y0, align); if (s.time) { x.globalAlpha = .82; put(x, t, at, y0 + q.h, align); x.globalAlpha = 1; }
}

/* ---------- 一面 ---------- */
// 哪儿不放小图标：图、字、章底下
const clear = (W, boxes) => (a, y) => boxes.some((b) => a > b[0] - W * .02 && a < b[2] + W * .02 && y > b[1] - W * .02 && y < b[3] + W * .02);
const dots = (x, W, H, boxes) => { x.save(); x.beginPath(); x.rect(0, 0, W, H); x.clip(); marks(x, W, H, (a, y) => y < 0 || clear(W, boxes)(a, y)); x.restore(); };

/* 面 { stops, wide }；o 比任务书多两样：up 是上半页还是下半页（图的左右轮着来），k 一像素画几点 */
async function paintStop(x, { W, H }, face, o) {
  const L = face.stops, k = o.k || scaleOf(x), gap = W * .0086, up = o.up !== undefined ? o.up : 0, all = { ...o, k };
  if (face.wide && up) {                                       // 占一整跨页：上面整面是图，到中缝前淡掉
    const [s] = L, box = { x: 0, y: 0, w: W, h: H, gap };
    if (s.image) { await print(x, s.image, box, (u, v) => 1 - .9 * sm(.86, 1, v), all); return; }
    dots(x, W, H, [[W * .16, 0, W * .84, H]]); flower(x, box, W, k); return;
  }
  if (face.wide) {                                             // 下面是字和章，和盖章那一页一个摆法
    const [s] = L; dots(x, W, H, [[0, H * .1, W, H * .9]]); rose(x, { x: W * .138, y: H * .46, r0: W * .078, R: W * .2875 }, k); await o.rest();
    title(x, W, s, W * .045, H * .47, W * .40, H * .7, 'left', .071); await visa(x, W, W * .705, H * .49, W * .225, s.name, o.seed, all); return;
  }
  if (L.length > 1) {                                          // 一面两站：上下两行，图一左一右
    const h = H / 2, r = W * .142;
    dots(x, W, H, [[0, 0, W, H]]);
    for (let i = 0; i < 2; i += 1) {
      const s = L[i], left = !!(i ^ up), y = h * i, box = { x: left ? 0 : W * .56, y, w: W * .44, h, gap }, edge = (u, v) => (left ? 1 - sm(.80, 1, u) : sm(0, .20, u)) * (i ? sm(0, .10, v) : 1 - sm(.90, 1, v));
      if (s.image) await print(x, s.image, box, edge, all); else flower(x, box, W, k);
      await visa(x, W, left ? W * .835 : W * .165, y + h * (i ? .485 : .515), r, s.name, o.seed + i * 7, all);
      title(x, W, s, left ? W * .565 : W * .435, y + h / 2, W * .225, h * .8, 'center', .046); await o.rest();
    }
    return;
  }
  const [s] = L, left = !!up, box = { x: left ? 0 : W * .42, y: 0, w: W * .58, h: H, gap }, mid = left ? W * .785 : W * .215;
  dots(x, W, H, [[0, 0, W, H]]);
  if (s.image) await print(x, s.image, box, (u) => (left ? 1 - sm(.80, 1, u) : sm(0, .20, u)), all); else flower(x, box, W, k);
  await visa(x, W, mid, H * .375, W * .178, s.name, o.seed, all);
  title(x, W, s, mid, H * .82, W * .37, H * .25, 'center', .056);
}

/* ---------- 走过的那条线 ----------
   站名一行行来回走，两股细线绞成一条，每一站一颗骰子；线头落在最后一站的图上。不看真的方位 */
function trail(names, box, W, x) {
  const n = names.length - 1, pw = Math.min(box.w * .38, box.h * .80), room = box.w - pw - W * .07, long = Math.max(1, ...names.slice(0, n).map((s) => { x.font = `900 100px ${fat}`; return x.measureText(s).width / 100; })); let best = null;
  for (let c = 1; c <= 3; c += 1) { const rows = Math.ceil(n / c), f = Math.min(W * .040, room / c * .94 / long, box.h / rows * .42); if (!best || f > best.f * 1.02) best = { c, rows, f }; }
  const f = Math.max(W * LEAST, best.f), h = Math.min(box.h / best.rows, f * 4.6), y0 = box.y + (box.h - h * best.rows) / 2, cell = room / best.c;
  const at = Array.from({ length: n }, (_, i) => { const r = Math.floor(i / best.c), k = i % best.c, back = r % 2 !== (best.rows - 1) % 2; return { x: box.x + W * .012 + (back ? best.c - 1 - k : k) * cell + cell / 2, y: y0 + r * h + h * .32, r, name: names[i] }; });
  return { at, f, h, cell, end: { x: box.x + box.w - pw / 2, y: box.y + box.h * .44, r: pw / 2 } };
}
async function paintLine(x, box, line, o) {
  const W = o.W || box.w / .91, k = o.k || scaleOf(x), names = line.names.length ? line.names : [''], T = trail(names, box, W, x), { at, f, h, end } = T, P = [], last = names[names.length - 1], turn = Math.min(h * .5, W * .06);
  // 路：每一行一直走到头，拐个弯下到下一行
  at.forEach((p, i) => { const q = at[i - 1]; if (q && q.r !== p.r) { const s = q.x > box.x + (end.x - end.r - box.x) / 2 || T.at.length === new Set(at.map((v) => v.r)).size ? 1 : -1; for (let j = 0; j <= 14; j += 1) { const u = j / 14 * Math.PI; P.push([q.x + (p.x - q.x) * j / 14 + s * (T.cell * .5 - W * .012) * Math.sin(u) ** .6, q.y + (p.y - q.y) * (1 - Math.cos(u)) / 2]); } } P.push([p.x, p.y]); });
  if (at.length) { const p = at[at.length - 1], z = [end.x - end.r * .9, end.y]; for (let j = 1; j <= 14; j += 1) { const u = j / 14; P.push([mx(p.x, z[0], u), mx(p.y, z[1], sm(.35, 1, u))]); } }
  if (P.length) {
    const Q = [], D = W * .004; let far = 0; for (let i = 1; i < P.length; i += 1) { const [a, b] = P[i - 1], [c, d] = P[i], l = Math.hypot(c - a, d - b), n = Math.max(1, Math.ceil(l / D)); for (let j = 0; j < n; j += 1) Q.push([mx(a, c, j / n), mx(b, d, j / n), -(d - b) / l, (c - a) / l, far + l * j / n]); far += l; }
    x.save(); x.strokeStyle = tone.ink; x.lineJoin = 'round'; [[1, .85, .9], [-1, .85, .9], [.45, .5, .6], [-.45, .5, .6]].forEach(([s, al, wd]) => { x.globalAlpha = al * .8; x.lineWidth = Math.max(.8 / k, W * .0018 * wd); x.beginPath(); Q.forEach(([a, b, c, d, l], i) => { const v = s * W * .0062 * Math.sin(l / (W * .021) * Math.PI); x[i ? 'lineTo' : 'moveTo'](a + c * v, b + d * v); }); x.stroke(); }); x.restore();
  }
  await o.rest();
  at.forEach((p, i) => { const z = Math.max(W * .0135, f * .52); x.save(); x.globalCompositeOperation = 'destination-out'; x.beginPath(); HEX.forEach((q, j) => x[j ? 'lineTo' : 'moveTo'](p.x + q[0] * z * 1.35, p.y + q[1] * z * 1.35)); x.closePath(); x.fill(); x.restore(); x.fillStyle = tone.ink; (i % 2 ? paw : die)(x, p.x, p.y, z); x.font = `900 ${f}px ${fat}`; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillText(p.name, p.x, p.y + z + f * 1.2, T.cell * .97); });
  // 线头：一枚圆的图，外面绕一圈扭索
  const { r } = end, solo = !at.length, cx = solo ? box.x + box.w / 2 : end.x, R = solo ? Math.min(box.h * .40, box.w * .3) : r, cy = solo ? box.y + R * 1.05 : end.y;
  x.save(); x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(cx, cy, R, 0, TAU); x.fill(); x.restore();
  if (line.image) await print(x, line.image, { x: cx - R, y: cy - R, w: R * 2, h: R * 2, gap: W * .0086 }, (u, v) => 1 - sm(.84, .88, Math.hypot(u - .5, v - .5) * 2), { ...o, k });
  rose(x, { x: cx, y: cy, r0: line.image ? R * .87 : R * .27, R }, k, line.image ? tone.ink : undefined); if (!line.image) { x.fillStyle = tone.ink; die(x, cx, cy, R * .17); }
  put(x, flow(x, last, R * 2.2, box.y + box.h - cy - R, { size: W * .050, least: W * LEAST, lines: 2, lead: 1.2 }), cx, cy + R + W * .008, 'center');
}

module.exports = { paintStop, paintLine, engrave, flow, put, flower, visa, dots, LEAST };
