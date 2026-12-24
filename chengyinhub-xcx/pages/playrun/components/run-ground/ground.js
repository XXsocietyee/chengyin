/* 脚下那块地。只收 ctx 和数据，不碰 wx。
   const g = create((w, h) => 离屏画布);
   g.prepare(view, theme, scale)   定下要哪一种地，换了才重做
   g.work(ms)                      做纹理，最多用 ms 毫秒，返回是否做完；慢手机分几帧做，不卡住进场
   g.paintGround(ctx, view, theme, t, camera)   画一帧。camera：{s 走了多远, light 光在哪, alpha}
   g.free()
   掷骰（theme.duel）：镜头不走，整块地按屏幕像素算一次存成一张，每帧只贴图。算法和原型 stage.js 的 FSH 逐条对应。
   实地：一张能循环的俯视纹理，按行贴出透视；镜头往前，纹理往后退。算法对应 play3d.js 的 GFS。 */
const { H, N, step, rng } = require('./noise.js');
const { EYE, focal, dOfY, yOfD, pxAt } = require('./lens.js');
const { rgb, rgba } = require('./themes.js');
const { paper } = require('./paper.js');
const MELT = 170, S0 = 130, CELL = 8, SEE = 46, SLIM = .5;
const SLICE = 3;   // 新的纸本：一次最多做这么多毫秒就让出去
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
/* 上缘融进故事页的底色：离地平线 170 像素以内慢慢没有，看不出边 */
const melt = (v, y) => step(0, 1, (y - v.hor) / MELT);
/* 原型里骰子和宠物脚下那两摊光的中心：骰子在 dist(Y(.93))，宠物在 dist(Y(.40)) */
function homeLight(v) { const Y = r => 200 + (v.h - 350) * r, d = dOfY(v, Y(.40)); return { die: { X: 0, d: dOfY(v, Y(.93)) }, pet: { X: -v.w * d / focal(v.h) * .1, d } }; }
function glowAt(L, X, d) {
  const a = (X - L.die.X) / 3.3, b = (-d + L.die.d + 1.6) / 5.4, e = (X - L.pet.X) / 9, f = (-d + L.pet.d + 3) / 11;
  return Math.max(Math.exp(-a * a - b * b), Math.exp(-e * e - f * f) * .9);
}
function create(make) {
  let job = null, want = '';
  const cv = (w, h) => { const c = make(Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); return { c, x: c.getContext('2d') }; };
  const drop = o => { if (o) { if (o.torn) o.torn.free(); [o.comp, o.layer, o.field, o.shade, o.sun, o.spot, o.past && o.past.layer, o.next && o.next.layer, ...(o.levels || [])].forEach(q => { if (q) q.c.width = q.c.height = 1; }); } };
  /* 按行填一张小图：每次算几行，时间到了就让出去 */
  const pixels = (w, h, f, done) => {
    const o = cv(w, h); let im = null, y = 0;
    return until => { if (!im) im = o.x.createImageData(w, h); const D = im.data, q = [0, 0, 0, 0]; while (y < h) { for (let x = 0; x < w; x++) { q[0] = q[1] = q[2] = q[3] = 0; f(x, y, q); const i = (y * w + x) * 4, a = q[3]; if (a > .001) { D[i] = q[0] / a; D[i + 1] = q[1] / a; D[i + 2] = q[2] / a; D[i + 3] = a * 255; } } y++; if (Date.now() >= until) break; } if (y < h) return false; o.x.putImageData(im, 0, 0); im = null; done(o); return true; };
  };
  const over = (q, c, a) => { a = clamp(a, 0, 1); if (!a) return; const k = 1 - a; q[0] = q[0] * k + c[0] * a; q[1] = q[1] * k + c[1] * a; q[2] = q[2] * k + c[2] * a; q[3] = q[3] * k + a; };
  const BLACK = [0, 0, 0], WHITE = [255, 255, 255];

  /* ---------- 掷骰 ---------- */
  /* 一颗一颗的亮点（星尘、雪上的反光）。和着色器 grain() 同一批格子 */
  function grains(v, s, off, r, den, each) {
    const f = focal(v.h), d0 = dOfY(v, v.h) - 1, i0 = Math.floor((off - S0 - SEE) * s), i1 = Math.ceil((off - S0 - d0) * s);
    for (let iy = i0; iy <= i1; iy++) { const dm = -((iy + .5) / s - off) - S0; if (dm < d0 || dm > SEE) continue; const half = v.w / 2 * dm / f + 1;
      for (let ix = Math.floor((off - half) * s); ix <= (off + half) * s; ix++) { const b = H(ix + 4.4, iy + 4.4); if (b > .9) continue; const X = (ix + .5 + (H(ix + 1.7, iy + 1.7) - .5) * .7) / s - off, d = -((iy + .5 + (H(ix + 9.2, iy + 9.2) - .5) * .7) / s - off) - S0; if (d < d0 || b > den(X, d)) continue;
        const px = pxAt(v, d), ax = Math.max(r, .8 * s / px), ay = Math.max(r, .8 * s * d / EYE / px); each(v.w / 2 + X * px, yOfD(v, d), Math.max(.5, ax / s * px * .8), Math.max(.5, ay / s * px * EYE / d * .8), clamp(r * r / (ax * ay) * 3, 0, 1), b, X, d); } }
  }
  const dot = (x, X, y, rx, ry) => { if (rx < 1.1) x.fillRect(X - rx, y - ry, rx * 2, ry * 2); else { x.beginPath(); x.ellipse(X, y, rx, Math.max(.4, ry), 0, 0, 6.2832); x.fill(); } };
  /* 地上的一个长方形，四个角按透视落到屏幕 */
  const slab = (x, v, X0, X1, d0, d1) => { const a = pxAt(v, d0), b = pxAt(v, d1), c = v.w / 2, y0 = yOfD(v, d0), y1 = yOfD(v, d1); x.beginPath(); x.moveTo(c + X0 * a, y0); x.lineTo(c + X1 * a, y0); x.lineTo(c + X1 * b, y1); x.lineTo(c + X0 * b, y1); x.fill(); };

  function streetField(v, T, st) { // 石板的深浅、灯牌在湿地上的倒影
    const cols = {}, near = dOfY(v, v.h);
    return (cx, cy, q) => { const y = v.hor + (cy + .5) * st, m = melt(v, y); if (m < .004) return; const d = dOfY(v, y), sx = ((cx + .5) * st - v.w / 2) / focal(v.h), X = sx * d, z = -S0 - d;
      const r = Math.floor(z / 3.1), bx = X / 4.6 + (r % 2 ? .5 : 0), h = H(Math.floor(bx), r); over(q, BLACK, (.06 + .2 * h) * .7); over(q, T.ink, .018 * h);
      const fa = step(16, 60, d) * T.neon * 1.7 * (.25 + .75 * T.wet); if (fa > .002) { const w = N(X * 1.7, z * 1.7) * .05 + h * .02, a = Math.pow(N((sx + w) * 15 + 3, 1), 5), b = Math.pow(N((sx + w) * 11 + 31, 4), 5); if (a + b > .01) { const br = .35 + .65 * N(X * .7, z * .9); over(q, T.ac, a * br * fa); over(q, T.ac2, b * br * fa); } }
      for (let i = 0; i < 4; i++) q[i] *= m; };
  }
  function weatherField(v, T, st) { // 水洼、积雪
    return (cx, cy, q) => { const y = v.hor + (cy + .5) * st, m = melt(v, y); if (m < .004) return; const d = dOfY(v, y), sx = ((cx + .5) * st - v.w / 2) / focal(v.h), X = sx * d, z = -S0 - d;
      const pd = step(.42, .62, N(X * .22, z * .22) * .6 + N(X * .55 + 4, z * .55 + 4) * .4) * T.wet; over(q, [5, 8, 13], (1 - pd) * (.2 * T.wet + .05));
      if (pd > .01) over(q, T.ink, pd * (.01 + .2 * N(sx * 26 + N(X * .9, z * .9) * 1.3, d * .1) * N(sx * 9, d * .5)));
      if (T.snow) { const M = (a, b) => N(a * .17, b * .17) * .65 + N(a * .42, b * .42) * .35, n = M(X, z), L = clamp(.5 + (M(X + .35, z) - n) * -7 + (M(X, z + .35) - n) * 6, 0, 1); over(q, [237, 245, 255], .01 + .19 * L); over(q, [26, 43, 71], (1 - L) * .26); }
      for (let i = 0; i < 4; i++) q[i] *= m; };
  }
  function sunField(v, T, st) { // 云影慢慢挪，隔一会儿重算这一小张
    return t => (cx, cy, q) => { const y = v.hor + (cy + .5) * st, m = melt(v, y); if (m < .004) return; const d = dOfY(v, y), sx = ((cx + .5) * st - v.w / 2) / focal(v.h), X = sx * d, z = -S0 - d, k = step(.4, .6, N(X * .13 + t * .02, z * .13) * .6 + N(X * .31 + 7, z * .31 + 7) * .4); over(q, [8, 18, 41], T.sun * k * .2); over(q, [255, 242, 214], T.sun * ((1 - k) * .09 + .025) + T.sun * .15 * step(-.35, .5, sx) * step(14, 60, d)); for (let i = 0; i < 4; i++) q[i] *= m; };
  }
  function joints(x, v, T) { // 石板缝：缝是黑的，迎光一侧有一道细亮边
    const f = focal(v.h), d0 = dOfY(v, v.h) - .5, far = 120; for (let r = Math.floor((-S0 - far) / 3.1); r <= (-S0 - d0) / 3.1; r++) { const a = Math.max(d0, -S0 - (r + 1) * 3.1), b = -S0 - r * 3.1; if (b < d0) continue; const m = melt(v, yOfD(v, (a + b) / 2)), half = v.w / 2 * b / f, off = r % 2 ? .5 : 0;
      for (let n = Math.floor(-half / 4.6 + off); n <= half / 4.6 + off + 1; n++) { const X = (n - off) * 4.6, thin = clamp(.1012 * pxAt(v, b) * 1.3, 0, 1); x.fillStyle = 'rgba(0,0,0,' + (.55 * m * thin).toFixed(3) + ')'; slab(x, v, X - .052, X + .052, a, b); x.fillStyle = rgba(T.ink, .09 * m * thin); slab(x, v, X - .125, X - .05, a, b); }
      if (b < far) { const mm = melt(v, yOfD(v, b)), X = half + 6; x.fillStyle = 'rgba(0,0,0,' + (.55 * mm).toFixed(3) + ')'; slab(x, v, -X, X, Math.max(d0, b - .052), b + .052); x.fillStyle = rgba(T.ink, .09 * mm); slab(x, v, -X, X, b + .062, b + .124); } }
  }
  /* 故事那张纸：底色、絮、纤维、金箔、红格 */
  function sheet(T) {
    const P = T.sheet, W = 410, Hh = 864, o = cv(W, Hh), x = o.x, r = rng(T.pal.length * 31 + 7), k = W * Hh / (390 * 844), n = cv(48, 96), nd = dark => { const im = n.x.createImageData(48, 96); for (let i = 0; i < im.data.length; i += 4) { im.data[i] = im.data[i + 1] = im.data[i + 2] = dark ? 0 : 255; im.data[i + 3] = r() * 255; } n.x.putImageData(im, 0, 0); };
    x.fillStyle = rgba(P.base, 1); x.fillRect(0, 0, W, Hh); x.imageSmoothingEnabled = true;
    [[150, 1], [52, .6], [18, .35]].forEach(([c, a]) => [0, 1].forEach(dk => { nd(dk); x.globalAlpha = P.cloud * a * (dk ? (P.light ? .8 : 1.2) : 1); x.drawImage(n.c, 0, 0, Math.min(48, Math.ceil(W / c)), Math.min(96, Math.ceil(Hh / c)), 0, 0, W, Hh); })); x.globalAlpha = 1;
    /* 纤维按深浅各分四档一起描，三千根只描八次 */
    const bin = Array.from({ length: 8 }, () => []); for (let i = 0; i < P.n * k; i++) { const L = P.len[0] + Math.pow(r(), 1.6) * (P.len[1] - P.len[0]); bin[(r() < .55 ? 0 : 4) + Math.floor(r() * 4)].push([r() * W, r() * Hh, L, r() * 6.28, (r() - .5) * (P.thin ? .5 : .7)]); }
    bin.forEach((b, i) => { x.strokeStyle = rgba(i < 4 ? P.dark : P.pale, P.a[0] + (i % 4 + .5) / 4 * (P.a[1] - P.a[0])); x.lineWidth = .8; x.beginPath(); b.forEach(([a, c, L, g, e]) => { x.moveTo(a, c); x.quadraticCurveTo(a + Math.cos(g + e) * L * .5, c + Math.sin(g + e) * L * .5, a + Math.cos(g) * L, c + Math.sin(g) * L); }); x.stroke(); });
    if (P.speck) { x.fillStyle = 'rgba(78,52,26,.22)'; for (let i = 0; i < P.speck * k; i++) x.fillRect(r() * W, r() * Hh, .4 + r() * .9, .4 + r() * .9); }
    if (P.fox) [[0, 1], [W, -1]].forEach(([a, s]) => { const g = x.createLinearGradient(a, 0, a + s * 34, 0); g.addColorStop(0, 'rgba(150,104,48,.20)'); g.addColorStop(.45, 'rgba(160,114,56,.07)'); g.addColorStop(1, 'rgba(160,114,56,0)'); x.fillStyle = g; x.fillRect(Math.min(a, a + s * 34), 0, 34, Hh); });
    if (P.gold) for (let i = 0; i < P.gold * k; i++) { const a = r() * W, b = r() * Hh, s = .5 + Math.pow(r(), 5) * 4.5; x.fillStyle = 'rgba(' + (206 + r() * 30 | 0) + ',' + (164 + r() * 30 | 0) + ',' + (80 + r() * 30 | 0) + ',' + (.35 + r() * .45).toFixed(2) + ')'; x.beginPath(); for (let j = 0; j < 4; j++) { const g = j / 4 * 6.28 + r(), q = s * (.4 + r() * .8); x.lineTo(a + Math.cos(g) * q, b + Math.sin(g) * q); } x.fill(); }
    if (T.ruled) { [[24, 1.3, .5], [W - 24, 1.3, .5], [28, .6, .38], [W - 28, .6, .38]].forEach(([a, w, q]) => { x.fillStyle = 'rgba(178,46,36,' + q + ')'; x.fillRect(a - w / 2, 0, w, Hh); }); }
    const m = cv(W * 2, Hh); m.x.drawImage(o.c, 0, 0); m.x.save(); m.x.translate(W * 2, 0); m.x.scale(-1, 1); m.x.drawImage(o.c, 0, 0); m.x.restore(); o.c.width = o.c.height = n.c.width = 1;
    return m;
  }
  function creases(x, v, T) { // 折痕：一侧亮一侧暗
    const a0 = T.light ? .10 : .13, U = 410 / 62.2, d0 = dOfY(v, v.h) - 1; const rows = (f) => { for (let y = v.hor + 4; y < v.h; y += 6) { const m = melt(v, y + 3); f(dOfY(v, y + 6.4), dOfY(v, y), m); } };
    if (!T.ruled) for (let i = -3; i <= 4; i++) { const X = (i - .5) * U; rows((a, b, m) => { for (let j = 0; j < 5; j++) { const w = .06 * U / 5, k = .6 * a0 * m * (1 - (j + .5) / 5); x.fillStyle = 'rgba(255,255,255,' + k.toFixed(3) + ')'; slab(x, v, X + j * w, X + (j + 1) * w, a, b); x.fillStyle = 'rgba(0,0,0,' + k.toFixed(3) + ')'; slab(x, v, X - (j + 1) * w, X - j * w, a, b); } }); }
    for (let i = 1; i < 5; i++) { const d = 9.7 + i * 21; for (let j = 0; j < 5; j++) { const w = .07 * 21 / 5, m = .22 * a0 * melt(v, yOfD(v, d)) * (1 - (j + .5) / 5), X = v.w * d / focal(v.h); if (d - 2 < d0) continue; x.fillStyle = 'rgba(255,255,255,' + m.toFixed(3) + ')'; slab(x, v, -X, X, d - (j + 1) * w, d - j * w); x.fillStyle = 'rgba(0,0,0,' + m.toFixed(3) + ')'; slab(x, v, -X, X, d + j * w, d + (j + 1) * w); } }
  }
  /* 地上的星点：越靠近那两摊光越密越亮。分三遍画，一遍一种大小 */
  const stars = ({ v, T }, L, x, tw) => [[1.1, 0, .075, .55, .9, 1.1], [2.3, 3.3, .10, .75, .62, .7], [4.7, 7.1, .13, .9, .38, .4]].map(([s, off, r, den, w, sp], i) => () => { const G = (X, d) => glowAt(L, X, d); grains(v, s, off, r, (X, d) => den * clamp(G(X, d) * 1.25 + .16, 0, 1), (X, y, rx, ry, k, b, wx, d) => { const a = Math.min(.95, w * k * (.5 + G(wx, d) * .75)) * melt(v, y) * (rx < 1.1 ? .77 : 1);   /* 小的按方块填，面积比圆点大三成，淡一点补回来 */ if (a < .015) return; if (!i && a > .3 && tw.length < 90) return void tw.push([X, y, rx, ry, a, b, sp, wx, d]); x.fillStyle = rgba(T.ink, a * (.55 + .45 * Math.sin(b * 90))); dot(x, X, y, rx, ry); }); });
  /* 灯挪走又停稳了：星点照新地方在另一张上重画，一帧画一遍，三帧画完，再用三百毫秒换过去。灯还在动就不画 */
  const REST = .12, SWAP = .3, away = (a, b) => Math.max(Math.hypot(a.die.X - b.die.X, a.die.d - b.die.d), Math.hypot(a.pet.X - b.pet.X, a.pet.d - b.pet.d)) > 1.2;
  function restar(o, L, t, still) {
    if (o.past && (still || t - o.past.t > SWAP || t < o.past.t)) { o.past.layer.c.width = o.past.layer.c.height = 1; o.past = null; }
    if (!o.seen || o.seen.k !== lightKey(L)) { o.seen = { k: lightKey(L), t }; if (o.next) { o.next.layer.c.width = o.next.layer.c.height = 1; o.next = null; } if (!still) return; }
    if (!o.next) { if (o.past || !away(L, o.lit) || !still && t - o.seen.t < REST) return; const layer = cv(o.layer.c.width, o.layer.c.height), tw = []; layer.x.setTransform(o.sc, 0, 0, o.sc, 0, -o.v.hor * o.sc); o.next = { layer, tw, lit: { die: { ...L.die }, pet: { ...L.pet } }, todo: stars(o, L, layer.x, tw) }; }
    do o.next.todo.shift()(); while (still && o.next.todo.length); if (o.next.todo.length) return;
    o.past = { layer: o.layer, tw: o.tw, t }; Object.assign(o, { layer: o.next.layer, tw: o.next.tw, lit: o.next.lit, next: null }); if (o.comp) { o.comp.c.width = 1; o.comp = null; } if (still) restar(o, L, t, still);
  }
  /* 手撕纸和折纸城，画法在 paper.js */
  function tornJob(v, T, sc) { const torn = paper(v, T, sc, cv, strips); return { kind: 'duel', v, T, sc, torn, tasks: torn.tasks, tw: [], rest: homeLight(v) }; }
  /* 宠物踩在纸上：脚底一块实影，顺着光往右下拖一条薄的 */
  function tread(x, o, L) {
    const { v, T } = o, k = T.light ? .62 : .9; if (!o.spot) { const s = o.spot = cv(48, 48), im = s.x.createImageData(48, 48); for (let i = 0; i < 2304; i++) { const a = (i % 48 - 23.5) / 12, b = (Math.floor(i / 48) - 23.5) / 12; im.data[i * 4] = 13; im.data[i * 4 + 1] = 6; im.data[i * 4 + 3] = 255 * Math.exp(-(a * a + b * b) * 1.25) * step(2, 1.6, Math.hypot(a, b)); } s.x.putImageData(im, 0, 0); }
    const a0 = x.globalAlpha; [[2.6, 1.7, 4.6, 2.3, .34], [.2, .35, 3.6, 1.3, .62]].forEach(([X, z, rx, rz, a]) => { const d = Math.max(6, L.pet.d - z), p = pxAt(v, d), y = yOfD(v, d), t = yOfD(v, d + rz * 2), b = yOfD(v, Math.max(5, d - rz * 2)); x.globalAlpha = a0 * a * k; x.drawImage(o.spot.c, 0, 0, 48, 24, v.w / 2 + (L.pet.X + X - rx * 2) * p, t, rx * 4 * p, y - t); x.drawImage(o.spot.c, 0, 24, 48, 24, v.w / 2 + (L.pet.X + X - rx * 2) * p, y, rx * 4 * p, b - y); }); x.globalAlpha = a0;
  }
  function duelJob(v, T, sc) {
    if (T.kind === 'pic') return { kind: 'pic', v, T, sc, tasks: [], tw: [], rest: homeLight(v) };
    const o = { kind: 'duel', v, T, sc, layer: cv(v.w * sc, (v.h - v.hor) * sc), tasks: [], tw: [], rest: homeLight(v) }, x = o.layer.x, L = o.rest, st = 2; x.setTransform(sc, 0, 0, sc, 0, -v.hor * sc); x.imageSmoothingEnabled = true;
    const once = f => o.tasks.push(() => { f(); return true; }), field = f => o.tasks.push(pixels(Math.ceil(v.w / st), Math.ceil((v.h - v.hor) / st), f, c => { x.drawImage(c.c, 0, v.hor, Math.ceil(v.w / st) * st, Math.ceil((v.h - v.hor) / st) * st); c.c.width = 1; }));
    if (T.kind === 'star') { o.lit = L; stars(o, L, x, o.tw).forEach(once); }
    if (T.kind === 'sheet') { let s = null; once(() => { s = sheet(T); }); once(() => { const U = 410 / 62.2; strips(x, v, { levels: [s], w: U * 2, h: 864 / 62.2, flip: 1, x0: -U / 2 }, d => (d - 9.7) / (864 / 62.2), y => melt(v, y), sc); creases(x, v, T); s.c.width = 1; }); }
    if (T.kind === 'street') { field(streetField(v, T, st)); once(() => joints(x, v, T)); }
    if (T.kind === 'weather') { field(weatherField(v, T, st)); if (T.snow) once(() => grains(v, 3.1, 0, .07, () => .18, (X, y, rx, ry, k, b) => { x.fillStyle = rgba(WHITE, k * T.snow * (.55 + .45 * Math.sin(b * 90)) * melt(v, y)); dot(x, X, y, rx, ry); })); if (T.rain) once(() => { const f = focal(v.h), q = rng(9); x.strokeStyle = rgba(T.ink, .34 * T.rain); x.lineWidth = .8; x.beginPath(); for (let d = 62; d > 26; d -= 1 / .95) { const h = v.w / 2 * d / f; for (let X = -h; X < h; X += 1 / .95) { const g = q(), e = d + q() * 1.6 - .8, Y = yOfD(v, e); if (g > .75 || melt(v, Y) * 1.6 < q()) continue; const k = f / e, r = (.06 + g * .3) * k, Z = v.w / 2 + (X + q()) * k; x.moveTo(Z + r, Y); x.ellipse(Z, Y, r, Math.max(.35, r * EYE / d), 0, 0, 6.2832); } } x.stroke(); }); if (T.sun) { o.sunAt = -9; o.sunF = sunField(v, T, CELL); } }
    return o;
  }
  const lightKey = L => [L.die.X, L.die.d, L.pet.X, L.pet.d].map(n => n.toFixed(1)).concat(L.dc || '', L.da || 0).join();
  /* 骰子脚下调过的那一摊盖住底下几成 */
  const cover = (L, X, d) => { const a = (X - L.die.X) / 3.3, b = (L.die.d - d + 1.6) / 5.4; return Math.min(1, Math.exp(-a * a - b * b) * 1.25) * (L.da || 0); };
  /* 那一摊光：很软，用很小的一张图放大。光挪了才重算。星尘分两张：光在星点下面，骰子脚下调过的那一摊盖在星点上面，和网页的先后一样 */
  function light(o, L) {
    const { v, T } = o, star = T.kind === 'star', w = Math.ceil(v.w / CELL) + 1, h = Math.ceil((v.h - v.hor) / CELL) + 1, key = lightKey(L); if (o.lk === key) return; o.lk = key; if (!o.field) o.field = cv(w, h); if (star && !o.shade) o.shade = cv(w, h);
    const put = (f, dot) => { const im = f.x.createImageData(w, h), q = [0, 0, 0, 0]; for (let y = 0; y < h; y++) { const sy = v.hor + y * CELL, m = melt(v, sy), d = dOfY(v, sy), k = d / focal(v.h); if (m > .003) for (let x = 0; x < w; x++) { q[0] = q[1] = q[2] = q[3] = 0; dot(q, (x * CELL - v.w / 2) * k, d);
      const i = (y * w + x) * 4, a = q[3]; if (a > .001) { im.data[i] = q[0] / a; im.data[i + 1] = q[1] / a; im.data[i + 2] = q[2] / a; im.data[i + 3] = a * m * 255; } } } f.x.putImageData(im, 0, 0); };
    const tone = (q, X, d) => { if (L.da) over(q, L.dc, cover(L, X, d) * (T.kind === 'pic' ? .5 : 1)); };
    if (T.kind === 'pic') { put(o.field, tone); return; }
    put(o.field, (q, X, d) => { const g = glowAt(L, X, d); over(q, T.lit, g * T.pool * (o.torn ? (T.light ? .9 : .7) : T.kind === 'sheet' ? 1 + .25 * N(X * 3, (-S0 - d) * 3) : 1)); if (T.kind === 'sheet' && !o.torn) over(q, BLACK, (1 - g) * (T.light ? .035 : .10)); if (!star) tone(q, X, d); }); if (star) put(o.shade, tone);
  }

  /* ---------- 实地 ---------- */
  /* 按行贴透视。tile：{levels 越远越缩的几张, w、h 一张顶多少长度, x0}；at(d) 这一行对着纹理的第几遍；al(y) 这一行多实 */
  function strips(x, v, tile, at, al, sc, fast, to) {
    const f = focal(v.h), c = v.w / 2, y1 = to || v.h, lap = tile.thin ? 0 : .5 / sc; /* thin：透明的，行和行不能叠，叠了有横纹 */ let y = v.hor + (tile.thin ? Math.round(sc) / sc : 1); while (y < y1) { const dy = tile.thin ? Math.max(1, Math.round(Math.min(2, (y - v.hor) * .006) * sc)) / sc : fast ? Math.max(1.3, Math.min(4, (y - v.hor) * .016)) : Math.max(1 / sc, Math.min(2, (y - v.hor) * .006)), d = dOfY(v, y + dy / 2), a = al(y, d); if (a < .004) { y += dy; continue; }
      const k = f / d, n = Math.min(tile.levels.length - 1, Math.max(0, Math.round(Math.log2(tile.levels[0].c.width / tile.w / (k * sc) * Math.sqrt(d / EYE) * .5)))), im = tile.levels[n].c, wu = tile.w * Math.pow(2, n), dens = im.width / wu, hp = tile.h * dens, sh = Math.max(1, Math.min(hp, d * d / (EYE * f) * dy * dens)); let u = at(d), i = Math.floor(u); u -= i; if (tile.flip && i & 1) u = 1 - u; const sy = clamp(u * hp - sh / 2, 0, hp - sh); x.globalAlpha = a;
      const half = c / k, x0 = tile.x0 || 0; for (let X = Math.floor((-half - x0) / wu) * wu + x0; X < half; X += wu) { const l = Math.max(X, -half), r = Math.min(X + wu, half); if (r - l > .001) x.drawImage(im, (l - X) * dens, sy, (r - l) * dens, sh, c + l * k, y, (r - l) * k, dy + lap); } y += dy; } x.globalAlpha = 1;
  }
  const mips = (o, base, n) => { o.levels = [base]; for (let i = 1; i < n; i++) { const p = o.levels[i - 1].c, m = cv(p.width, Math.max(2, p.height / 2)); m.x.imageSmoothingEnabled = true; [0, 1].forEach(j => m.x.drawImage(p, 0, 0, p.width, p.height, j * p.width / 2, 0, p.width / 2, m.c.height)); o.levels.push(m); } };
  function landJob(v, T, sc) {
    const o = { kind: 'land', v, T, sc, tasks: [], levels: [] }, once = f => o.tasks.push(() => { f(); return true; }), g1 = rgb(T.g1), g2 = rgb(T.g2), mix = (q, k, add) => { for (let i = 0; i < 3; i++) q[i] = clamp(g1[i] + (g2[i] - g1[i]) * k + (add || 0) * 255, 0, 255); q[3] = 1; }; let base = null;
    const noise = (U, f, m = 4) => { const w = U * m; /* 四边多算两格，放大以后接缝处也是连着的 */ o.tasks.push(pixels(w + 4, w + 4, (cx, cy, q) => f(q, (cx - 1.5) / m, (cy - 1.5) / m), c => { base = cv(792, 792); base.x.imageSmoothingEnabled = true; const z = 792 / w; base.x.drawImage(c.c, -2 * z, -2 * z, (w + 4) * z, (w + 4) * z); c.c.width = 1; })); };
    if (T.kind === 'paper') { o.w = o.h = 36; const n1 = (x, y) => N(x, y, 12, 12) * .5 + N(x * 25 / 12, y * 25 / 12, 25, 25) * .3 + N(x * 52 / 12, y * 52 / 12, 52, 52) * .2; noise(36, (q, x, y) => mix(q, .13 + .18 * n1(x / 3, y / 3)));
      o.tasks.push(pixels(264, 264, (cx, cy, q) => { const X = cx / 22, z = cy / 22, w = N(X * 9 + N(X, z, 12, 12) * 3, z * 19 / 12, 108, 19) * N(X * 2, z * 11, 24, 132); over(q, BLACK, w * .062); }, c => { for (let i = 0; i < 9; i++) base.x.drawImage(c.c, i % 3 * 264, Math.floor(i / 3) * 264); c.c.width = 1; })); }
    if (T.kind === 'snow') { o.w = o.h = 36; const n1 = (x, y) => N(x, y, 6, 6) * .5 + N(x * 13 / 6, y * 13 / 6, 13, 13) * .3 + N(x * 26 / 6, y * 26 / 6, 26, 26) * .2; noise(36, (q, x, y) => { const a = x / 6, b = y / 6, n = n1(a, b); mix(q, 1 - clamp(.62 + (n1(a + .056, b) - n) * -9 + (n1(a, b + .056) - n) * 7, 0, 1)); }, 6); }
    if (T.kind === 'city') { o.w = o.h = 18; once(() => { base = cv(792, 792); const x = base.x, k = 44, q = [0, 0, 0, 1]; for (let j = 0; j < 6; j++) for (let i = -1; i < 4; i++) { mix(q, .12 + .34 * H((i + 4) % 4 + (j % 2 ? 40 : 0), j)); x.fillStyle = rgba(q.map(Math.round), 1); x.fillRect((i + (j % 2 ? .5 : 0)) * 4.5 * k, j * 3 * k, 4.5 * k + 1, 3 * k); }
      const line = rgba(g2.map(n => Math.round(n * .75)), .85);
      const put = (c, f) => { x.fillStyle = c; for (let j = 0; j < 6; j++) { for (let i = 0; i <= 4; i++) f((i - (j % 2 ? .5 : 0)) * 4.5, j * 3, .5); } }; put('rgba(255,255,255,.05)', (X, z) => { x.fillRect((X - .129) * k, z * k, .06 * k, 3 * k); if (X <= 0) x.fillRect(0, ((z - .12 + 18) % 18) * k, 792, .06 * k); }); put(line, (X, z) => x.fillRect((X - .08) * k, z * k, .16 * k, 3 * k)); x.fillStyle = line; for (let j = 0; j <= 6; j++) x.fillRect(0, (j * 3 - .08) * k, 792, .16 * k); });
      o.tasks.push(pixels(198, 198, (cx, cy, q) => { const n = (N(cx / 2.2, cy / 2.2, 90, 90) - .5) * .022; if (n > 0) over(q, WHITE, n / .85); else over(q, BLACK, -n / .14); }, c => { base.x.imageSmoothingEnabled = true; base.x.drawImage(c.c, 0, 0, 792, 792); c.c.width = 1; })); }
    if (T.kind !== 'space') once(() => mips(o, base, 4)); return o;
  }
  const FAR = { paper: .54, city: .775, snow: .35 }, MARK = [250, 225, 200, 175, 150, 130, 110, 90, 70, 55, 42, 32, 24, 18, 14, 10], FOLD = [255, 239, 202];
  const eye = d => Math.hypot(d * 1.017, EYE), gone = d => step(70, 250, eye(d));   // 原型按离眼睛的直线距离算远近；1.017 是一行里左右两边平均远出来的
  /* 折痕一道，两边各八条由浓到淡：k 离折痕多远，0～1 */
  const PLEAT = Array.from({ length: 8 }, (_, i) => [i / 8, (i + 1) / 8, (1 - step(0, 1, (i + .5) / 8)) * (i ? 1 : .7)]);
  function land(x, o, v, s, a, fast) {
    const { T, sc } = o; if (!o.levels.length) return; strips(x, v, o, d => -(s + d) / o.h, (y, d) => d < 262 ? a : 0, sc, fast);
    if (T.kind === 'paper') { /* 竖的每 34 一道，横的每 46 一道，横的跟着往后退 */
      const f = focal(v.h), d0 = dOfY(v, v.h), fold = (k, pale, dark) => { x.fillStyle = rgba(FOLD, a * .34 * k); pale(); x.fillStyle = 'rgba(0,0,0,' + (a * .055 * k).toFixed(3) + ')'; dark(); };
      PLEAT.forEach(([p, q, k]) => [-34, 0, 34].forEach(X => { fold(k, () => slab(x, v, X + p * 3.4, X + q * 3.4, d0, 250), () => slab(x, v, X - q * 3.4, X - p * 3.4, d0, 250)); }));
      for (let j = Math.ceil(s / 46); j * 46 - s < 190; j++) { const d = j * 46 - s, X = v.w * d / f; if (d < 6) continue; PLEAT.forEach(([p, q, k]) => fold(k, () => d - q * 3.68 > 4 && slab(x, v, -X, X, d - q * 3.68, d - p * 3.68), () => slab(x, v, -X, X, d + p * 3.68, d + q * 3.68))); } }
    /* 远处先往第二种地色里掺，再化进天的颜色。近地平线的地方挤在几像素里，所以按远近取点，不按高低 */
    const D = MARK[MARK.length - 1], end = yOfD(v, D), wash = (c, f) => { const g = x.createLinearGradient(0, v.hor, 0, end); g.addColorStop(0, rgba(c, a * f(1e4))); MARK.forEach(d => g.addColorStop(D / d, rgba(c, a * f(d)))); x.fillStyle = g; x.fillRect(0, v.hor, v.w, end - v.hor); };
    wash(T.g2, d => FAR[T.kind] * step(14, 150, eye(d))); wash(T.sky, gone);
  }

  const keyOf = (v, T, sc) => T.key + '|' + (T.duel ? [v.w, v.h, Math.round(v.hor)].join() : [v.w, v.h, 'land'].join()) + '|' + sc.toFixed(3);
  /* 纸本：plain 为真（减弱动态、内存紧）、或者新的画到一半出错（画布拿不到），就用原来那块纸；原来那块也画不出来就只剩故事页自己的纸 */
  let broke = false; const torn = T => T.kind === 'sheet' && !(broke || me.plain && me.plain());
  const start = (v, T, sc) => { if (torn(T)) try { return tornJob(v, T, sc); } catch (e) { broke = true; } return (T.duel ? duelJob : landJob)(v, T, sc); };
  const bare = (v, T, sc) => ({ kind: 'bare', v, T, sc, tasks: [], tw: [] });
  function prepare(v, T, sc) { const k = keyOf(v, T, sc || 1) + (torn(T) ? '|torn' : ''); if (k === want) return !job.tasks.length; drop(job); want = k; job = T.kind === 'sheet' ? tried(() => start({ ...v }, T, sc || 1), () => bare({ ...v }, T, sc || 1)) : start({ ...v }, T, sc || 1); return false; }
  function tried(f, g) { try { return f(); } catch (e) { return g(); } }
  function work(ms) {
    if (!job) return true; const end = Date.now() + (job.torn ? Math.min(ms, SLICE) : ms);
    while (job.tasks.length) { if (job.T.kind !== 'sheet') { if (job.tasks[0](end)) job.tasks.shift(); } else { const j = job; try { if (j.tasks[0](end)) j.tasks.shift(); } catch (e) { drop(j); if (j.torn) { broke = true; job = tried(() => duelJob(j.v, j.T, j.sc), () => bare(j.v, j.T, j.sc)); } else job = bare(j.v, j.T, j.sc); } } if (Date.now() >= end) break; } return !job.tasks.length;
  }
  /* 现在这块还合不合适：打开减弱动态、内存紧了以后，要换成原来那块 */
  const stale = () => !!job && !!job.torn && !torn(job.T);
  function paintGround(x, v, T, t, cam) {
    cam = cam || {}; if (!job || job.T !== T || job.tasks.length) return false; const a = cam.alpha == null ? 1 : cam.alpha; if (a <= 0) return true; x.save();
    if (job.kind === 'bare') { x.restore(); return true; }
    if (job.kind === 'pic') { const o = job, L = cam.light || o.rest; if (L.da) { light(o, L); x.globalAlpha = a; x.imageSmoothingEnabled = true; x.drawImage(o.field.c, -CELL / 2, v.hor - CELL / 2, (Math.ceil(v.w / CELL) + 1) * CELL, (Math.ceil((v.h - o.v.hor) / CELL) + 1) * CELL); } x.restore(); return true; }
    if (job.torn) { /* 光、镜头、宠物都没动就合成一张，每帧只贴一次；在动就一层层贴 */
      const o = job, L = cam.light || o.rest, top = cam.top || 0, Y = top + Math.round((v.hor - top) * o.sc) / o.sc, w = (Math.ceil(v.w / CELL) + 1) * CELL, h = (Math.ceil((v.h - o.v.hor) / CELL) + 1) * CELL, eye = cam.eye, k = lightKey(L) + '|' + (eye ? eye.dz.toFixed(3) + ',' + eye.dx.toFixed(3) : '') + '|' + !!cam.gone + '|' + (cam.far || 0), up = o.torn.up;
      const all = c => { c.imageSmoothingEnabled = true; o.torn.put(c, Y, eye, cam.far); light(o, L); c.drawImage(o.field.c, -CELL / 2, Y - CELL / 2, w, h); if (!cam.gone) tread(c, o, L); };
      x.globalAlpha = a; if (o.ck === k && a === 1) { if (o.ok !== k) { const q = o.comp || (o.comp = cv(v.w * o.sc, (v.h - v.hor + up) * o.sc)); q.x.setTransform(1, 0, 0, 1, 0, 0); q.x.clearRect(0, 0, q.c.width, q.c.height); q.x.setTransform(o.sc, 0, 0, o.sc, 0, (up - Y) * o.sc); all(q.x); o.ok = k; } x.drawImage(o.comp.c, 0, Y - up, o.comp.c.width / o.sc, o.comp.c.height / o.sc); } else all(x); o.ck = k; x.restore(); return true; }
    if (job.kind === 'land') { const o = job, s = cam.s == null ? S0 : cam.s, k = s.toFixed(3) + '|' + v.hor.toFixed(2); if (!o.levels.length) { x.restore(); return true; }
      /* 镜头停住以后存成一张，之后每帧只贴图；走动时先画在一张小的上再放大，动着看不出 */
      if (k !== o.at) { o.at = k; o.kept = 0; const z = o.sc * SLIM, w = Math.ceil(v.w * z), hh = Math.ceil((v.h - v.hor) * z); if (!o.comp || o.comp.c.width !== w || o.comp.c.height !== hh) { if (o.comp) { o.comp.c.width = w; o.comp.c.height = hh; } else o.comp = cv(w, hh); } const q = o.comp; q.x.setTransform(1, 0, 0, 1, 0, 0); q.x.clearRect(0, 0, w, hh); q.x.setTransform(z, 0, 0, z, 0, -v.hor * z); q.x.imageSmoothingEnabled = true; land(q.x, { ...o, sc: z }, v, s, 1, 1); x.globalAlpha = a; x.drawImage(q.c, 0, v.hor, w / z, hh / z); } else { if (!o.kept) { const lh = Math.ceil((v.h - v.hor) * o.sc + 2); if (!o.layer || o.layer.c.height < lh) { if (o.layer) o.layer.c.width = 1; o.layer = cv(v.w * o.sc, lh); }   /* 地平线抬高了，地就长一截 */
        const q = o.layer; q.x.setTransform(1, 0, 0, 1, 0, 0); q.x.clearRect(0, 0, q.c.width, q.c.height); q.x.setTransform(o.sc, 0, 0, o.sc, 0, -v.hor * o.sc); q.x.imageSmoothingEnabled = true; land(q.x, o, v, s, 1); o.kept = 1; } x.globalAlpha = a; const top = cam.top || 0; x.drawImage(o.layer.c, 0, top + Math.round((v.hor - top) * o.sc) / o.sc, o.layer.c.width / o.sc, o.layer.c.height / o.sc); } }
    else { const o = job, y0 = v.hor, L = cam.light || o.rest, w = (Math.ceil(v.w / CELL) + 1) * CELL, h = (Math.ceil((v.h - o.v.hor) / CELL) + 1) * CELL, glow = () => { light(o, L); x.imageSmoothingEnabled = true; x.drawImage(o.field.c, -CELL / 2, y0 - CELL / 2, w, h); }; x.globalAlpha = a;
      /* 光没挪的时候，光和地合成一张，每帧只贴一次；对齐到整像素，贴得快也不糊 */
      const top = cam.top || 0, Y = top + Math.round((y0 - top) * o.sc) / o.sc, put = c => x.drawImage(c, 0, Y, c.width / o.sc, c.height / o.sc), k = lightKey(L); if (T.kind === 'star') restar(o, L, t, cam.still); const one = !o.sunF && !o.past && o.ck === k;
      if (one) { if (!o.comp) { const q = o.comp = cv(o.layer.c.width, o.layer.c.height); q.x.imageSmoothingEnabled = true; const g = f => { light(o, L); q.x.drawImage(o[f].c, -CELL / 2 * o.sc, -CELL / 2 * o.sc, w * o.sc, h * o.sc); }; if (T.kind === 'star') g('field'); q.x.drawImage(o.layer.c, 0, 0); if (T.kind !== 'star') g('field'); else if (L.da) g('shade'); } put(o.comp.c); }
      else { if (o.comp) { o.comp.c.width = 1; o.comp = null; } o.ck = k; if (T.kind === 'star') glow(); if (o.past) { const u = clamp((t - o.past.t) / SWAP, 0, 1); x.globalAlpha = a * (1 - u); put(o.past.layer.c); x.globalAlpha = a * u; } put(o.layer.c); x.globalAlpha = a; if (T.kind === 'star' && L.da) x.drawImage(o.shade.c, -CELL / 2, y0 - CELL / 2, w, h); }
      if (o.sunF) { if (Math.abs(t - o.sunAt) > .2 && !(cam.still && o.sun)) { o.sunAt = t; const q = pixels(w / CELL, h / CELL, o.sunF(t), c => { if (o.sun) o.sun.c.width = 1; o.sun = c; }); q(Infinity); } x.drawImage(o.sun.c, 0, y0, w, h); }
      if (!one && T.kind !== 'star') glow(); const u = o.past ? clamp((t - o.past.t) / SWAP, 0, 1) : 1, all = o.past ? o.past.tw.map(q => [q, 1 - u]).concat(o.tw.map(q => [q, u])) : null; (all || o.tw).forEach(z => { const q = all ? z[0] : z; x.fillStyle = rgba(T.ink, a * (all ? z[1] : 1) * (1 - (L.da ? cover(L, q[7], q[8]) : 0)) * q[4] * (.55 + .45 * Math.sin((cam.still ? 0 : t) * q[6] + q[5] * 90))); dot(x, q[0], q[1] - o.v.hor + y0, q[2], q[3]); }); }
    x.restore(); return true;
  }
  const me = { plain: null, prepare, work, paintGround, stale, get torn() { return !!job && !!job.torn; }, get ready() { return !!job && !job.tasks.length; }, free() { drop(job); job = null; want = ''; } };
  return me;
}
module.exports = { create, homeLight, melt, MELT, S0 };
