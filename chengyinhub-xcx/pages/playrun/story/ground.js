// 开了掷骰的故事页，后面那一层照网页原型 proto/run/src/base.html 画：纸（paperTexture、drawRules）、天（World.d_survival）、星云。
// 参数表用故事页 proto-world.js 的 PAPER、WX，不另抄；没开掷骰的主题不走这里。
//   open(world, look, W, H, { weather }) → { w, h, x, y, ink, paint(ctx), free() }
//     w、h 这张图多大；x、y 屏幕左上角在图上的哪里。页面上铺多大就烘多大，不拉伸，纸纹才不糊
const TILE = 256;                      // 纸齿那一块：四边接得上，平铺，不整屏逐像素算
const PAD = 32, SIDE = 8;              // index.wxss：.pw-bg 四边多出 32，.pw-sheet.pw-tilt 左右多出 8
const SHEET = 10;                      // 网页的纸比屏幕四边大 10
const T = 9;                           // 云飘了、星云转了几秒的那一帧

/* 和原型同一个随机数，同样的种子出同一张纸 */
function rng(seed) { let a = seed >>> 0 || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rgba = (c, a) => `rgba(${c.join(',')},${a})`;
const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
const canvasOf = (w, h) => wx.createOffscreenCanvas({ type: '2d', width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
const drop = (c) => { c.width = c.height = 0; };
/** 画一块离屏的，用完马上缩到 0 */
function via(w, h, draw, use) { const c = canvasOf(w, h); try { draw(c.getContext('2d'), c); use(c); } finally { drop(c); } }
function glow(x, cx, cy, r0, r1, stops, box) {
  const g = x.createRadialGradient(cx, cy, r0, cx, cy, r1);
  stops.forEach(([at, color]) => g.addColorStop(at, color));
  x.fillStyle = g; x.fillRect(...(box || [cx - r1, cy - r1, r1 * 2, r1 * 2]));
}
function fall(x, W, y0, y1, h, stops) { const g = x.createLinearGradient(0, y0, 0, y1); stops.forEach(([at, color]) => g.addColorStop(at, color)); x.fillStyle = g; x.fillRect(-PAD, y0 ? y0 : -PAD, W + PAD * 2, h); }

/* ---------- 纸本 ---------- */
/** 纸齿：随机高度和上下左右平均一次，左上减右下当明暗。纸色加上明暗写进 d（RGBA，n×n），不透明：半透明的叠上去，每个像素舍掉的零头会让整张纸暗一级 */
function tooth(d, n, P, r) {
  const N = n * n, raw = new Float32Array(N), hgt = new Float32Array(N), k = P.grain * 4;
  for (let i = 0; i < N; i += 1) hgt[i] = raw[i] = r();
  // 网页是就地平均：左边和上面用的是已经平均过的。先从接缝外面跑 8 格热身，四边才接得上
  for (let y = -8; y < n; y += 1) {
    const row = ((y + n) % n) * n, above = ((y + n - 1) % n) * n, below = ((y + n + 1) % n) * n;
    for (let x = -8; x < n; x += 1) { const q = (x + n) % n; hgt[row + q] = (raw[row + q] * 2 + hgt[row + (q + n - 1) % n] + raw[row + (q + 1) % n] + hgt[above + q] + raw[below + q]) / 6; }
  }
  for (let y = 0; y < n; y += 1) {
    const row = y * n, above = ((y + n - 1) % n) * n, below = ((y + 1) % n) * n;
    for (let x = 0; x < n; x += 1) {
      const s = (hgt[above + (x + n - 1) % n] - hgt[below + (x + 1) % n]) * k + (r() - 0.5) * P.grain, j = (row + x) * 4;
      d[j] = P.base[0] + s; d[j + 1] = P.base[1] + s; d[j + 2] = P.base[2] + s; d[j + 3] = 255;
    }
  }
}
/** 深浅不匀：几个像素的随机小图放大 */
function noise(x, W, H, cell, alpha, r, dark) {
  const w = Math.max(2, Math.ceil(W / cell)), h = Math.max(2, Math.ceil(H / cell));
  via(w, h, (n) => {
    const id = n.createImageData(w, h), d = id.data;
    for (let i = 0; i < d.length; i += 4) { d[i] = d[i + 1] = d[i + 2] = dark ? 0 : 255; d[i + 3] = r() * 255; }
    n.putImageData(id, 0, 0);
  }, (c) => { x.save(); x.globalAlpha = alpha; x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, W, H); x.restore(); });
}
function paper(x, W, H, P, kind) {
  const r = rng(kind.length * 31 + 7), area = W * H / (390 * 844);
  x.fillStyle = `rgb(${P.base.join(',')})`; x.fillRect(0, 0, W, H);
  try {   // 网页最后才加纸齿；先铺它再画纤维，看着一样，不用再读一遍整屏
    via(TILE, TILE, (t) => { const id = t.createImageData(TILE, TILE); tooth(id.data, TILE, P, rng(5)); t.putImageData(id, 0, 0); },
      (t) => { for (let y = 0; y < H; y += TILE) for (let q = 0; q < W; q += TILE) x.drawImage(t, q, y); });
  } catch (e) { /* 旧基础库写不了像素：少一层纸齿 */ }
  try { [[150, 1], [52, 0.6], [18, 0.35]].forEach(([cell, a]) => { noise(x, W, H, cell, P.cloud * a, r, false); noise(x, W, H, cell, P.cloud * a * (P.light ? 0.8 : 1.2), r, true); }); } catch (e) { /* 旧基础库写不了像素：少一层深浅 */ }
  const n = kind === 'blue' ? 3000 : P.fibN;   // 牛皮纸：参数表为整屏逐根画压到了 1600，网页是 3000
  for (let i = 0; i < n * area; i += 1) {
    const px = r() * W, py = r() * H, L = P.fibL[0] + Math.pow(r(), 1.6) * (P.fibL[1] - P.fibL[0]), a = r() * 6.28, bend = (r() - 0.5) * (P.xuan ? 0.5 : 0.7), al = P.fibA[0] + r() * (P.fibA[1] - P.fibA[0]);
    x.strokeStyle = rgba(r() < 0.55 ? P.fibC : P.fibW, al.toFixed(3)); x.lineWidth = 0.5 + r() * (P.xuan ? 0.5 : 0.6);
    x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + Math.cos(a + bend) * L * 0.5, py + Math.sin(a + bend) * L * 0.5, px + Math.cos(a) * L, py + Math.sin(a) * L); x.stroke();
  }
  if (P.speck) for (let i = 0; i < P.speck * area; i += 1) { x.fillStyle = `rgba(78,52,26,${(0.12 + r() * 0.2).toFixed(3)})`; const s = 0.4 + r() * 0.9; x.fillRect(r() * W, r() * H, s, s * (0.5 + r())); }
  if (P.fox) {
    [[0, 1], [W, -1]].forEach(([x0, s]) => { const g = x.createLinearGradient(x0, 0, x0 + s * 34, 0); g.addColorStop(0, 'rgba(150,104,48,.20)'); g.addColorStop(0.45, 'rgba(160,114,56,.07)'); g.addColorStop(1, 'rgba(160,114,56,0)'); x.fillStyle = g; x.fillRect(Math.min(x0, x0 + s * 34), 0, 34, H); });
    for (let i = 0; i < 46 * area; i += 1) { const left = r() < 0.5, d = Math.pow(r(), 1.8) * 26, px = left ? d : W - d, py = r() * H, rad = 1.2 + Math.pow(r(), 3) * 10; glow(x, px, py, 0, rad, [[0, `rgba(146,92,40,${(0.10 + r() * 0.14).toFixed(3)})`], [0.55, 'rgba(156,104,48,.05)'], [1, 'rgba(156,104,48,0)']]); }
  }
  if (P.gold) for (let i = 0; i < P.gold * area; i += 1) {
    const px = r() * W, py = r() * H, s = 0.5 + Math.pow(r(), 5) * 4.5;
    x.fillStyle = `rgba(${206 + r() * 30 | 0},${164 + r() * 30 | 0},${80 + r() * 30 | 0},${(0.35 + r() * 0.45).toFixed(2)})`;
    x.beginPath();
    const k = 3 + (r() * 3 | 0);
    for (let j = 0; j < k; j += 1) { const a = j / k * 6.28 + r(), q = s * (0.4 + r() * 0.8); x.lineTo(px + Math.cos(a) * q, py + Math.sin(a) * q); }
    x.fill();
  }
  if (kind === 'red') [[24, 1.3, 0.5], [28, 0.6, 0.38]].forEach(([at, w, a]) => { x.lineWidth = w; x.strokeStyle = `rgba(178,46,36,${a})`; [at, W - at].forEach((q) => { x.beginPath(); x.moveTo(q, 0); x.lineTo(q, H); x.stroke(); }); });
}

/* ---------- 末世 ---------- */
/** 一层云：两屏宽，软的，烘一半大就够。画在 c 上（c 已经缩成一半）；ring 时左右两边接得上，一直飘用 */
function bank(c, w, h, [top, base], seed, ring) {
  const r = rng(seed), A = hex(top), B = hex(base);
  for (let i = 0; i < 260; i += 1) {
    const px = r() * w, py = Math.pow(r(), 1.6) * (h - 80) + 10, rad = 26 + r() * 90 * (1 - py / h * 0.5), k = Math.min(1, py / h * 1.25), col = A.map((v, j) => Math.round(v + (B[j] - v) * k)), a = (0.16 + r() * 0.14).toFixed(3);
    (ring ? [0, px < rad ? w : 0, px > w - rad ? -w : 0] : [0]).forEach((d, n) => {
      if (n && !d) return;
      const X = px + d, g = c.createRadialGradient(X, py - rad * 0.3, rad * 0.1, X, py, rad); g.addColorStop(0, rgba(col, a)); g.addColorStop(1, rgba(col, 0)); c.fillStyle = g; c.fillRect(X - rad, py - rad, rad * 2, rad * 2);
    });
  }
  const f = c.createLinearGradient(0, 0, 0, h); f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(0.72, 'rgba(0,0,0,0)'); f.addColorStop(1, 'rgba(0,0,0,1)');
  c.globalCompositeOperation = 'destination-out'; c.fillStyle = f; c.fillRect(0, 0, w, h);
}
const tall = (H, cover) => Math.round(H * cover + 120);
function cloud(x, W, H, look, seed, left, y) {
  const w = W * 2, h = tall(H, look[2]);
  via(w / 2, h / 2, (c) => { c.scale(0.5, 0.5); bank(c, w, h, look, seed); }, (c) => { x.drawImage(c, -left, y, w, h); });
}
/** 十道光芒，长短隔着来，画在原点四周 */
function rays(x) {
  for (let k = 0; k < 10; k += 1) { const L = k % 2 ? 60 : 95, g = x.createLinearGradient(0, 0, L, 0); g.addColorStop(0, 'rgba(255,250,235,.055)'); g.addColorStop(1, 'rgba(255,250,235,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(0, -14); x.quadraticCurveTo(L * 0.5, -2, L, 0); x.quadraticCurveTo(L * 0.5, 2, 0, 14); x.fill(); x.rotate(Math.PI / 5); }
}
function sun(x, W, H, bare) {
  const sx = W * 0.84, sy = H * 0.075, all = [-PAD, -PAD, W + PAD * 2, H + PAD * 2], R = W * 0.58;
  glow(x, sx, sy, 0, W * 0.75, [[0, 'rgba(255,255,255,1)'], [0.07, 'rgba(255,253,246,.95)'], [0.16, 'rgba(236,242,255,.5)'], [0.45, 'rgba(200,220,255,.14)'], [1, 'rgba(200,220,255,0)']], all);
  if (!bare) { x.save(); x.translate(sx, sy); x.globalCompositeOperation = 'lighter'; rays(x); x.restore(); }
  glow(x, sx, sy, R * 0.86, R * 1.06, [[0, 'rgba(120,170,255,0)'], [0.35, 'rgba(150,190,255,.10)'], [0.55, 'rgba(170,230,200,.09)'], [0.72, 'rgba(255,230,170,.11)'], [0.86, 'rgba(255,190,160,.08)'], [1, 'rgba(255,190,160,0)']], all);
  [[0.78, 22, [210, 226, 255], 0.16, [190, 210, 255], 0.12], [1.25, 9, [255, 235, 200], 0.14, [255, 235, 200], 0.03]].forEach(([k, rad, a, p, b, q]) => glow(x, sx + (W * 0.5 - sx) * k, sy + (H * 0.32 - sy) * k, 0, rad, [[0, rgba(a, p)], [0.8, rgba(b, q)], [1, rgba(b, 0)]]));
}
/** 霾：一团一团的；ring 时左右接得上 */
function smog(x, W, H, ring) {
  const r = rng(77);
  for (let i = 0; i < 90; i += 1) { const px = r() * W, py = r() * H, rad = 60 + r() * 160, color = r() < 0.5 ? 'rgba(120,124,116,.09)' : 'rgba(240,236,222,.108)'; (ring ? [-W, 0, W] : [0]).forEach((d) => { if (px + d > -rad && px + d < W + rad) glow(x, px + d, py, 0, rad, [[0, color], [1, 'rgba(0,0,0,0)']]); }); }
}
function haze(x, W, H, bare) {
  glow(x, W * 0.55, H * 0.16, 0, W * 0.5, [[0, 'rgba(253,247,221,.9)'], [0.35, 'rgba(253,247,221,.35)'], [1, 'rgba(253,247,221,0)']]);
  if (!bare) smog(x, W, H);
}
// 压字的那层纱。网页的数（晴 .34、雪 .42、雨 .3、雾 .34）字和底只差 1.6 到 2.7 倍，看不清；加深到正文处处 4.5 倍以上，从顶栏底下就压满
const VEIL = { clear: [[13, 31, 66], 0.58], snow: [[13, 23, 41], 0.64], storm: [[4, 6, 14], 0.22], rain: [[14, 26, 40], 0.56], fog: [[240, 242, 240], 0.6] };
const DEEP = { clear: 1, snow: 1, rain: 1 };
/** 天。bare：会动的（云、光芒、霾）不画，story/air.js 另外烘 */
function sky(x, W, H, P, kind, bare) {
  fall(x, W, 0, H, H + PAD * 2, [[0, P.sky[0]], [0.5, P.sky[1]], [1, P.sky[2]]]);
  if (P.sun) sun(x, W, H, bare);
  if (P.haze) haze(x, W, H, bare);
  if (P.cloud && !bare) { cloud(x, W, H, P.cloud, 11, T * 4, 0); cloud(x, W, H, nearer(P.cloud), 23, T * 9, 14); }
  veil(x, W, H, kind);
}
const nearer = (c) => [c[0], c[1], c[2] * 0.8];
/** 顶上那一条和压字的纱，只跟高低有关 */
function veil(x, W, H, kind) {
  const c = kind === 'fog' ? [244, 242, 236] : [14, 22, 34], [v, a] = VEIL[kind];
  fall(x, W, 0, H * 0.42, H * 0.42 + PAD, [[0, rgba(c, kind === 'fog' ? 0.2 : 0.16)], [1, rgba(c, 0)]]);
  fall(x, W, 0, H, H + PAD * 2, DEEP[kind] ? [[0, rgba(v, a * 0.25)], [0.06, rgba(v, a * 0.4)], [0.12, rgba(v, a * 0.65)], [0.18, rgba(v, a * 0.86)], [0.26, rgba(v, a * 0.97)], [0.34, rgba(v, a)], [1, rgba(v, a)]] : [[0, rgba(v, 0)], [0.2, rgba(v, a * 0.35)], [0.4, rgba(v, a)], [1, rgba(v, a)]]);
}

/* ---------- 星尘 ---------- */
/** 星云：网页一直在慢慢转，这里取第 9 秒那一帧。正着贴，每个像素的零头都往下舍，会暗两级 */
function nebula(x, W, H, neb) {
  if (!neb) return;
  x.save(); x.globalAlpha = 0.9; x.translate(W / 2, H / 2); x.rotate(T * 0.004); x.drawImage(neb, -W * 0.7, -H * 0.7, W * 1.4, H * 1.4); x.restore();
}

/* ---------- 给底图用的 ---------- */
function open(world, look, W, H, { weather } = {}) {
  const style = String(look.style).toUpperCase(), pal = String(look.palette || 'DEFAULT').toUpperCase();
  const base = world.create(look, W, H, { weather, colorsOnly: style === 'PAPER' || style === 'SURVIVAL' }), ink = base.C && base.C.ink, free = () => world.free(base);
  if (base.fam === 'xmas') { free(); return null; }
  if (style === 'PAPER') {
    const kind = world.PAPER[pal] ? pal.toLowerCase() : 'white';
    return { w: W + SIDE * 2, h: H, x: SIDE, y: 0, ink, free, paint(c) { c.save(); c.translate(SIDE - SHEET, -SHEET); paper(c, W + SHEET * 2, H + SHEET * 2, world.PAPER[kind.toUpperCase()], kind); c.restore(); } };
  }
  const p = PAD;
  return { w: W + p * 2, h: H + p * 2, x: p, y: p, ink, free, weather: base.weather, paint(c) {
    c.save(); c.translate(p, p);
    if (style === 'SURVIVAL') sky(c, W, H, world.WX[base.weather] || world.WX.storm, base.weather);
    else { c.fillStyle = `rgb(${base.C.bg.join(',')})`; c.fillRect(-p, -p, W + p * 2, H + p * 2); nebula(c, W, H, base.neb); world.draw(base, c, Date.now(), true); }   // 减弱动态那一帧：星点停着
    c.restore();
  } };
}

/* ---------- 雨和雪 ---------- */
// 网页在画布上一根一根画（雷暴 170 根、雨 54 根、雪 230 片）。页面是一片一片的节点，每帧都要挪，加到那么多手机吃不消：
// 节点数不变，一个节点用影子多带几根，远近、长短、粗细、浓淡和网页同一组式子。
const FALLS = { pour: [48, 170, 0.5], rain: [18, 54, 0.16], snow: [40, 230, 0] };
function dots(world, kind) {
  if (!FALLS[kind]) return world.dotsFor(kind);
  const [n, all, slant] = FALLS[kind], r = rng(31), out = [], sn = slant / Math.hypot(1, slant), cs = 1 / Math.hypot(1, slant), snow = kind === 'snow';
  for (let i = 0; i < n; i += 1) {
    const z = Math.pow(r(), snow ? 1.8 : 2.2), more = Math.round((i + 1) * all / n) - Math.round(i * all / n) - 1, sh = [];
    const L = kind === 'rain' ? 9 + z * 22 : 18 + z * 60, rad = z < 0.55 ? 1 + z * 2.4 : z < 0.9 ? 2.6 + (z - 0.55) * 9 : 6 + (z - 0.9) * 70, soft = snow && z > 0.55, color = snow ? '#fff' : 'rgb(225,233,242)';   /* ds-ok 原型 weather.js 雨丝、雪片 */
    // 影子跟着节点一起斜，先把屏上的位移转回去
    for (let k = 0; k < more; k += 1) { const x = (r() - 0.5) * 780, y = (r() - 0.5) * 40; sh.push(`${(x * cs + y * sn).toFixed(0)}px ${(y * cs - x * sn).toFixed(0)}px ${soft ? (rad * 0.8).toFixed(1) + 'px ' + (-rad * 0.5).toFixed(1) + 'px' : '0'} ${color}`); }
    const o = snow ? (z > 0.9 ? 0.55 : z > 0.55 ? 0.8 : 0.55 + z * 0.4) : 0.12 + z * 0.22, thick = kind === 'rain' ? 0.5 + z * 0.6 : 0.7 + z * 1.3;
    out.push({ i, x: +(r() * 100).toFixed(2), y: +(r() * 100).toFixed(2), z: +z.toFixed(3), d: +(snow ? rad * 2 : L / cs).toFixed(1), o: +o.toFixed(2),
      s: `${snow ? (soft ? '' : ';background:#fff') : `;width:${thick.toFixed(1)}px!important;border-radius:0;background:${color}`};box-shadow:${sh.join(',')}` }); /* ds-ok */
  }
  return out;
}

module.exports = { open, dots, tooth, TILE, kit: { rng, rgba, canvasOf, drop, glow, bank, tall, rays, smog, sky, nearer, veil } };
