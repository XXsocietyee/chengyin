// 纸本：一站印成一面，走过的站连成一条线。图不贴，照钞票的雕线印进纸里：一道道横线随明暗变粗变细，边上淡进纸。不碰 wx
// 画在透明的画布上，只有墨；纸和底线由外面垫。单位是页面像素，一面从 (0, 0) 到 (W, H)
const { SANS, fat, HEX, die, paw, clamp: cl, mix: mx, smooth: sm, random } = require('./kit.js');
const { hit } = require('./paper-seal.js');
const { rose, marks } = require('./paper-paint.js');
const tone = require('./skins/passport-paper.js');

const TAU = Math.PI * 2, INK = [31, 45, 170], LEAST = .0235;   // LEAST：这本书里最小的字，页宽的倍数
const STOP = /[，。！？、；：」』”）…]/, HEAD = /[的了着过们个子里上下边面把吗呢吧]/, TAIL = /[一不这那每第「『“（]/;   // 不放行首、不放行尾的字

/* ---------- 字 ---------- */
// 一段字排进 w 宽、最多 lines 行：先用大的，放不下再小；标点不起头，末行不只剩一个字
function flow(x, s, w, h, { size, least, lines = 3, font = fat, weight = 900, lead = 1.32 }) {
  const all = [...String(s)], cut = (f, most) => {
    x.font = `${weight} ${f}px ${font}`; const L = ['']; let n = 0;
    all.forEach((ch, i) => {
      if (ch === '\n') { L.push(''); n = 0; return; }
      const m = x.measureText(ch).width; let l = L[L.length - 1];
      if (n + m > most && l && !STOP.test(ch)) {
        // 「写着」「一个」这样的不拆开：带着前面一两个字一起下去
        let down = ''; for (let j = 0; j < 2 && [...l].length > 3 && (HEAD.test(down ? down[0] : ch) || TAIL.test(l.slice(-1))); j += 1) { const a = [...l], z = a.pop(); if (STOP.test(z)) break; l = a.join(''); down = z + down; }
        L[L.length - 1] = l; L.push(down); n = down ? x.measureText(down).width : 0;
      }
      L[L.length - 1] += ch; n += m;
    });
    return L.filter(Boolean);
  };
  let f = size, L = cut(f, w);
  while (f > least && (L.length > lines || L.length * f * lead > h || L.some((l) => x.measureText(l).width > w * 1.04))) { f = Math.max(least, f * .95); L = cut(f, w); }
  // 同样几行里挑断得最好的：断在标点后面，几行差不多长
  const score = (M) => M.slice(0, -1).reduce((n, l) => n + (STOP.test(l.slice(-1)) ? .5 : 0), 0) - ([...M[0]].length - [...M[M.length - 1]].length) / [...M[0]].length;
  if (L.length > 1) for (let k = .95; k > .5; k -= .05) { const M = cut(f, w * k); if (M.length !== L.length) break; if (score(M) > score(L)) L = M; }
  return { f, L, h: L.length * f * lead, lead, set: `${weight} ${f}px ${font}` };
}
// 放不下就从后面整句整句地去掉，不断在半句上
function clip(x, s, w, h, o) { let q = flow(x, s, w, h, o), L = String(s).match(/[^。！？\n]+[。！？」』”\n]*/g) || [s]; while (q.h > h + .5 || q.L.length > o.lines) { if (L.length < 2) { const M = L[0].match(/[^，、；]+[，、；]*/g); if (!M || M.length < 2) break; L = M; } L.pop(); q = flow(x, L.join('').replace(/[，、；\n]+$/, ''), w, h, o); } return q; }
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
  const at = (u) => { let s = 0; for (let i = 0; i < 256; i += 1) { s += bin[i]; if (s >= n * u) return i; } return 255; }, lo = at(.02), span = Math.max(48, at(.98) - lo), g = cl(Math.log(.56) / Math.log(cl((at(.5) - lo) / span, .06, .94)), .30, 1.7), bow = Float32Array.from({ length: 256 }, (_, i) => cl((i - lo) / span) ** g);
  const gap = box.gap * k, s0 = seed % 7, a = TAU / (w * .9), b = TAU / (h * 1.1), S = new Float32Array(w), C = new Float32Array(w), S2 = new Float32Array(w), amp = gap * 2.1, F = new Float32Array(w + 1);
  for (let i = 0; i < w; i += 1) { S[i] = Math.sin(i * a + s0); C[i] = Math.cos(i * a + s0); S2[i] = Math.sin(i * a * 2.7 + s0 * 2) * .35; }
  const soft = 1.1 / gap, step = Math.max(8, Math.round(5e4 / w));
  await rest();
  for (let j = 0; j < h; j += 1) {
    if (j && j % step === 0) await rest();
    const sy = Math.sin(j * b), cy = Math.cos(j * b); for (let i = 0; i <= w; i += 8) F[i] = fade(i / w, j / h);
    for (let i = 0, o = j * w * 4; i < w; i += 1, o += 4) {
      const i0 = i & ~7, m = i0 + 8 <= w ? F[i0] + (F[i0 + 8] - F[i0]) * (i - i0) / 8 : F[i0]; if (m < .01) { d[o + 3] = 0; continue; }
      const l = bow[(d[o] * 77 + d[o + 1] * 150 + d[o + 2] * 29) >> 8], dark = 1 - l;
      // 线跟着明暗微微起伏，像刻在浮雕上；越暗线越粗，最暗也留一丝纸
      let v = (j + (S[i] * cy + C[i] * sy + S2[i]) * amp) / gap - dark * .55; v -= Math.floor(v); v = Math.abs(v - .5) * 2;
      const wide = (.06 + .86 * dark) * m, t = cl((wide - v) / (soft * 2) + .5) * Math.min(1, wide * 5), wash = dark * .46 * m, e = t * .80 + (1 - t) * wash, u = .50 * (1 - t * .45);
      d[o] = mx(INK[0], d[o] * .86, u); d[o + 1] = mx(INK[1], d[o + 1] * .86, u); d[o + 2] = mx(INK[2], d[o + 2] * .92 + 14, u); d[o + 3] = 255 * e;
    }
  }
  x.putImageData(I, 0, 0); return c;
}
const scaleOf = (x) => { const m = x.getTransform && x.getTransform(); return m && m.a ? Math.hypot(m.a, m.b) : 1; };
async function print(x, im, box, fade, o) { const c = await engrave(im, box, o.k || scaleOf(x), fade, o); x.drawImage(c, box.x, box.y, box.w, box.h); c.width = c.height = 1; await o.rest(); }
/* 四种图都没有：刻一朵扭索花，瓣数、层数、花心大小拿站名和第几站算，一站一个样；花心里是第几站，用细横线刻的 */
const etch = async (x, s, cx, cy, size, { make, k, rest }, ink = tone.ink, wide = 1e9) => {
  const p = size * k, c = make(1, 1), t = c.getContext('2d'), font = `900 ${p}px ${fat}`; t.font = font; const f = Math.min(1, wide * k / t.measureText(s).width), w = Math.ceil(t.measureText(s).width * f + p * .3), h = Math.ceil(p * f * 1.4); c.width = w; c.height = h;
  t.font = `900 ${p * f}px ${fat}`; t.textAlign = 'center'; t.textBaseline = 'alphabetic'; t.fillStyle = ink; t.fillText(s, w / 2, h / 2 + p * f * .36); t.strokeStyle = ink;
  // 横线留白，再描一圈细边
  t.globalCompositeOperation = 'destination-out'; const gap = Math.max(2.6, k * 2.5); for (let y = 0, i = 0; y < h; y += gap, i += 1) t.fillRect(0, y, w, gap * (.18 + .30 * y / h)); t.globalCompositeOperation = 'source-over'; t.lineWidth = Math.max(1, p * f * .022); t.lineJoin = 'round'; t.strokeText(s, w / 2, h / 2 + p * f * .36);
  x.drawImage(c, cx - w / k / 2, cy - h / k / 2, w / k, h / k); c.width = c.height = 1; await rest();
};
async function bud(x, box, name, no, o) {
  const R = Math.min(box.w * .52, box.h * .48), cx = box.x + box.w / 2, cy = box.y + box.h / 2, r = random([...name].reduce((n, ch) => (n * 31 + ch.codePointAt(0)) | 0, no * 977 + 5)); for (let i = 0; i < 3; i += 1) r();
  const petals = 5 + (no * 5 + Math.floor(r() * 3)) % 14, way = no % 4, layers = 5 + Math.floor(r() * 4), hole = .40 + r() * .06, twist = (r() - .5) * 1.6, hue = Math.floor(r() * tone.rose.length); x.lineJoin = 'round'; x.lineWidth = Math.max(.9 / o.k, .52);
  // 四种走法：波浪圈、套着的环、星芒、贝壳；每一层转一点、收一点
  for (let l = 0; l < layers; l += 1) { const u = l / (layers - 1), n = 300, col = tone.rose[(hue + l) % tone.rose.length][1]; for (const s of [1, -1]) { x.strokeStyle = col(.86 - .24 * u); x.beginPath(); for (let i = 0; i <= n; i += 1) { const t = i / n * TAU, p = t * petals + s * (u * twist * 2 + .6), wave = way === 0 ? Math.sin(p) : way === 1 ? Math.sin(p) * Math.cos(t * petals * 2) : way === 2 ? 1 - 2 * Math.abs(Math.sin(p / 2)) : Math.abs(Math.sin(p / 2)) * 2 - 1, q = R * mx(hole + .14, .90, u) + wave * R * mx(.10, .085, u) * (1 + (l % 2) * .5); x[i ? 'lineTo' : 'moveTo'](cx + Math.cos(t) * q, cy + Math.sin(t) * q); } x.stroke(); } }
  // 贴着花心一圈细辐条
  x.strokeStyle = tone.rose[hue][1](.5); x.beginPath(); const spokes = petals * 8; for (let i = 0; i < spokes; i += 1) { const t = i / spokes * TAU; x.moveTo(cx + Math.cos(t) * R * hole, cy + Math.sin(t) * R * hole); x.lineTo(cx + Math.cos(t + .06 * twist) * R * (hole + .11 + .03 * (i % 2)), cy + Math.sin(t + .06 * twist) * R * (hole + .11 + .03 * (i % 2))); } x.stroke(); await o.rest();
  await etch(x, String(no + 1), cx, cy, R * (no > 8 ? .60 : .74), o);
}

// 站名：正中落在 y。旁边写了站名，章里就不再写，换成到站的时间
function title(x, W, name, at, y, w, h, align, big) { const q = flow(x, name, w, h, { size: W * big, least: W * LEAST, lines: [...name].length > 6 ? 3 : 1, lead: 1.2 }); put(x, q, at, y - q.h / 2, align); }
const visa = (x, a, b, r, s, i, o) => { const go = (y, q) => hit(y, a, b, r, { i, top: s.time, date: o.date, route: o.route, seed: o.seed }, q); if (o.note) o.note({ kind: 'seal', x: a - r * 1.24, y: b - r * 1.24, w: r * 2.48, h: r * 2.48, paint: go }); return go(x, o); };

/* ---------- 一面 ---------- */
// 哪儿不放小图标：图、字、章底下
const clear = (W, boxes) => (a, y) => boxes.some((b) => a > b[0] - W * .02 && a < b[2] + W * .02 && y > b[1] - W * .02 && y < b[3] + W * .02);
const dots = (x, W, H, boxes) => { x.save(); x.beginPath(); x.rect(0, 0, W, H); x.clip(); marks(x, W, H, (a, y) => y < 0 || clear(W, boxes)(a, y)); x.restore(); };

/* 面 { stops, wide }；o 比任务书多三样：up 是上半页还是下半页（图的左右轮着来），no 是这一面头一站是第几站（从 0 数），k 一像素画几点 */
async function paintStop(x, { W, H }, face, o) {
  const L = face.stops, k = o.k || scaleOf(x), no = o.no || 0, up = o.up ? 1 : 0, all = { ...o, k }, gap = W * .0070, picture = (s, box, fade, i) => (s.image ? print(x, s.image, box, fade, all) : bud(x, box, s.name, i, all));
  if (face.wide && up) {                                       // 占一整跨页：上面整面是图，往下化进纸里
    if (!L[0].image) dots(x, W, H, [[W * .16, 0, W * .84, H]]);
    await picture(L[0], { x: 0, y: 0, w: W, h: H, gap: W * .0060 }, (u, v) => 1 - sm(.62, .98, v + .05 * Math.sin(u * 9)), no); return;
  }
  if (face.wide) {                                             // 下面是字和章，和盖章那一页一个摆法
    const [s] = L; dots(x, W, H, [[0, H * .1, W, H * .9]]); rose(x, { x: W * .138, y: H * .46, r0: W * .078, R: W * .2875 }, k); await o.rest();
    title(x, W, s.name, W * .045, H * .47, W * .40, H * .7, 'left', .080); await visa(x, W * .705, H * .49, W * .225, s, no, all); return;
  }
  dots(x, W, H, [[0, 0, W, H]]);
  if (L.length > 1) {                                          // 一面两站：上下两行，图一左一右；两站同一张图，第二站刻花
    const h = H / 2, r = W * .124;
    for (let i = 0; i < 2; i += 1) {
      const s = L[i], left = !!(i ^ up), y = h * i, box = { x: left ? 0 : W * .56, y, w: W * .44, h, gap: W * .0060 };
      await picture(i && s.image === L[0].image ? { ...s, image: null } : s, box, (u, v) => (left ? 1 - sm(.76, 1, u) : sm(0, .24, u)) * (i ? sm(0, .12, v) : 1 - sm(.88, 1, v)), no + i);
      await visa(x, left ? W * .835 : W * .165, y + h * (i ? .485 : .515), r, s, no + i, { ...all, seed: o.seed + i * 7 });
      title(x, W, s.name, left ? W * .565 : W * .435, y + h / 2, W * .225, h * .8, 'center', .052); await o.rest();
    }
    return;
  }
  const [s] = L, left = !!up, mid = left ? W * .785 : W * .215;
  await picture(s, { x: left ? 0 : W * .42, y: 0, w: W * .58, h: H, gap }, (u) => (left ? 1 - sm(.76, 1, u) : sm(0, .24, u)), no);
  await visa(x, mid, H * .375, W * .172, s, no, all);
  title(x, W, s.name, mid, H * .815, W * .37, H * .26, 'center', .064);
}

/* ---------- 走过的那条线 ----------
   只有一站就不画线，放这一站的大图；没有图放大数字和大站名。两站以上：站名一行行来回走，两股细线绞成一条，每一站一颗骰子；线头落在最后一站的图上。不看真的方位 */
// 第一站在左上，先往右走再拐下来；行数取单数，末一行才朝着图。六个字以内的站名不断行
function trail(names, box, W, x) {
  x.font = `900 100px ${fat}`; const n = names.length - 1, pw = Math.min(box.w * (n > 6 ? .28 : .38), box.h * .80), room = box.w - pw - W * .06, long = Math.max(1, ...names.slice(0, n).map((s) => x.measureText(s).width / 100)); let best = null;
  for (let c = 1; c <= 6; c += 1) for (let l = 1; l <= (long > 6 ? 3 : 1); l += 1) { const rows = Math.ceil(n / c) | 1; if (rows > n) continue; const f = Math.min(W * .040, room / c * .86 / Math.ceil(long / l), box.h / rows / (1.95 + 1.15 * l)); if (!best || f > best.f * (l > best.l ? 1.1 : c > best.c ? .94 : 1)) best = { c, l, rows, f }; }
  const { c, l, rows, f } = best, h = Math.min(box.h / rows, f * (3.4 + 1.15 * l)), y0 = box.y + (box.h - h * rows) / 2, cell = room / c;
  const at = Array.from({ length: n }, (_, i) => { const q = Math.floor(n / rows), ex = n % rows, big = ex * (q + 1), r = i < big ? Math.floor(i / (q + 1)) : ex + Math.floor((i - big) / q), k = i < big ? i % (q + 1) : (i - big) % q, back = r % 2 === 1; return { x: box.x + (back ? c - 1 - k : k) * cell + cell / 2, y: y0 + r * h + (h - f * (1.3 + 1.15 * l)) / 2 + f * .5, r, back, name: names[i] }; });
  return { at, f, l, h, cell, left: box.x + cell / 2, right: box.x + room - cell / 2, edge: box.x + room, end: { x: box.x + box.w - pw / 2, y: box.y + box.h * .44, r: pw / 2 } };
}
async function paintLine(x, box, line, o) {
  const W = o.W || box.w / .91, k = o.k || scaleOf(x), names = line.names.length ? line.names : [''];
  if (names.length < 2) {
    const a = line.rim || .10, b = line.rim || .14; // 四边淡出多宽：路线卡只许窄窄一圈，站都在里头
    if (line.image) { await print(x, line.image, { ...box, gap: W * .0062 }, (u, v) => sm(0, a, u) * sm(0, a, 1 - u) * sm(0, b, v) * sm(0, b, 1 - v), { ...o, k }); return; }
    await bud(x, { ...box, w: box.w * .56 }, names[0], 0, { ...o, k }); title(x, W, names[0], box.x + box.w * .78, box.y + box.h / 2, box.w * .42, box.h * .8, 'center', .096); return;
  }
  const T = trail(names, box, W, x), { at, f, h, end } = T, P = [], last = names[names.length - 1];
  // 路：每一行一直走到边上，拐个弯下到下一行
  at.forEach((p, i) => { const q = at[i - 1]; if (q && q.r !== p.r) { const s = q.back ? -1 : 1, e = q.back ? T.left : T.right; for (let j = 0; j <= 14; j += 1) { const u = j / 14 * Math.PI; P.push([e + s * T.cell * .57 * Math.sin(u) ** .6, q.y + (p.y - q.y) * (1 - Math.cos(u)) / 2]); } } P.push([p.x, p.y]); });
  // 末一行平着走出站名那一片，再接到图的边上
  { const p = at[at.length - 1], dy = cl(p.y - end.y, -.6 * end.r, .6 * end.r), z = [end.x - Math.sqrt(end.r ** 2 - dy * dy) * .97, end.y + dy]; P.push([T.edge, p.y]); for (let j = 1; j <= 10; j += 1) P.push([mx(T.edge, z[0], j / 10), mx(p.y, z[1], sm(0, 1, j / 10))]); }
  {
    const Q = [], D = W * .004; let far = 0; for (let i = 1; i < P.length; i += 1) { const [a, b] = P[i - 1], [c, d] = P[i], l = Math.hypot(c - a, d - b), n = Math.max(1, Math.ceil(l / D)); for (let j = 0; j < n; j += 1) Q.push([mx(a, c, j / n), mx(b, d, j / n), -(d - b) / l, (c - a) / l, far + l * j / n]); far += l; }
    x.save(); x.strokeStyle = tone.ink; x.lineJoin = 'round'; [[1, .85, .9], [-1, .85, .9], [.45, .5, .6], [-.45, .5, .6]].forEach(([s, al, wd]) => { x.globalAlpha = al * .8; x.lineWidth = Math.max(.8 / k, W * .0018 * wd); x.beginPath(); Q.forEach(([a, b, c, d, l], i) => { const v = s * W * .0062 * Math.sin(l / (W * .021) * Math.PI); x[i ? 'lineTo' : 'moveTo'](a + c * v, b + d * v); }); x.stroke(); }); x.restore();
  }
  await o.rest();
  at.forEach((p, i) => { const z = f * .5; x.save(); x.globalCompositeOperation = 'destination-out'; x.beginPath(); HEX.forEach((q, j) => x[j ? 'lineTo' : 'moveTo'](p.x + q[0] * z * 1.35, p.y + q[1] * z * 1.35)); x.closePath(); x.fill(); x.restore(); x.fillStyle = tone.ink; (i % 2 ? paw : die)(x, p.x, p.y, z); put(x, flow(x, p.name, T.cell * .88, 1e4, { size: f, least: f * .78, lines: T.l, lead: 1.15 }), p.x, p.y + z + f * .10, 'center'); });
  // 线头：一枚圆的图，外面绕一圈扭索
  const { r: R, x: cx, y: cy } = end;
  x.save(); x.globalCompositeOperation = 'destination-out'; x.beginPath(); x.arc(cx, cy, R, 0, TAU); x.fill(); x.restore();
  if (line.image) await print(x, line.image, { x: cx - R, y: cy - R, w: R * 2, h: R * 2, gap: W * .0066 }, (u, v) => 1 - sm(.84, .88, Math.hypot(u - .5, v - .5) * 2), { ...o, k });
  rose(x, { x: cx, y: cy, r0: line.image ? R * .87 : R * .27, R }, k, line.image ? tone.ink : undefined); if (!line.image) { x.fillStyle = tone.ink; die(x, cx, cy, R * .17); }
  put(x, flow(x, last, R * 2.2, box.y + box.h - cy - R, { size: W * .050, least: W * LEAST, lines: 2, lead: 1.2 }), cx, cy + R + W * .008, 'center');
}

module.exports = { paintStop, paintLine, etch, flow, clip, put, bud, LEAST };
