/* 脚下那块地。只收 ctx 和数据，不碰 wx。
   const g = create((w, h) => 离屏画布);
   g.prepare(view, theme, scale)   定下要哪一种地，换了才重做
   g.work(ms)                      做纹理，最多用 ms 毫秒，返回是否做完；慢手机分几帧做，不卡住进场
   g.paintGround(ctx, view, theme, t, camera)   画一帧。camera：{s 走了多远, light 光在哪, alpha}
   g.free()
   掷骰和别的场景图（theme.kind 是 pic）：地是 ../scene-pic 里的图，这里只管骰子脚下调过颜色的那一摊。
   实地：一张能循环的俯视纹理，按行贴出透视；镜头往前，纹理往后退。算法对应 play3d.js 的 GFS。 */
const { H, N, step } = require('./noise.js');
const { EYE, focal, dOfY, yOfD, pxAt } = require('./lens.js');
const { rgb, rgba } = require('./themes.js');
const MELT = 170, S0 = 130, CELL = 8, SLIM = .5;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
/* 上缘融进故事页的底色：离地平线 170 像素以内慢慢没有，看不出边 */
const melt = (v, y) => step(0, 1, (y - v.hor) / MELT);
/* 原型里骰子和宠物脚下那两摊光的中心：骰子在 dist(Y(.93))，宠物在 dist(Y(.40)) */
function homeLight(v) { const Y = r => 200 + (v.h - 350) * r, d = dOfY(v, Y(.40)); return { die: { X: 0, d: dOfY(v, Y(.93)) }, pet: { X: -v.w * d / focal(v.h) * .1, d } }; }
function create(make) {
  if (require('../../../../utils/t9').is('G')) return { ready: true, prepare() {}, work: () => true, paintGround() {}, free() {} };
  let job = null, want = '';
  const cv = (w, h) => { const c = make(Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); const o = { c, x: c.getContext('2d') }; mine.add(o); return o; };
  /* 这块地手上的画布全记着：铺到一半就走，草稿也还得掉。宽高都要缩，只缩宽还占着一条 */
  const mine = new Set(), nil = cv.nil = o => { o.c.width = o.c.height = 1; mine.delete(o); };
  const drop = () => mine.forEach(nil);
  /* 按行填一张小图：每次算几行，时间到了就让出去 */
  const pixels = (w, h, f, done) => {
    const o = cv(w, h); let im = null, y = 0;
    return until => { if (!im) im = o.x.createImageData(w, h); const D = im.data, q = [0, 0, 0, 0]; while (y < h) { for (let x = 0; x < w; x++) { q[0] = q[1] = q[2] = q[3] = 0; f(x, y, q); const i = (y * w + x) * 4, a = q[3]; if (a > .001) { D[i] = q[0] / a; D[i + 1] = q[1] / a; D[i + 2] = q[2] / a; D[i + 3] = a * 255; } } y++; if (Date.now() >= until) break; } if (y < h) return false; o.x.putImageData(im, 0, 0); im = null; done(o); return true; };
  };
  const over = (q, c, a) => { a = clamp(a, 0, 1); if (!a) return; const k = 1 - a; q[0] = q[0] * k + c[0] * a; q[1] = q[1] * k + c[1] * a; q[2] = q[2] * k + c[2] * a; q[3] = q[3] * k + a; };
  const BLACK = [0, 0, 0], WHITE = [255, 255, 255];

  /* ---------- 掷骰 ---------- */
  /* 地上的一个长方形，四个角按透视落到屏幕 */
  const slab = (x, v, X0, X1, d0, d1) => { const a = pxAt(v, d0), b = pxAt(v, d1), c = v.w / 2, y0 = yOfD(v, d0), y1 = yOfD(v, d1); x.beginPath(); x.moveTo(c + X0 * a, y0); x.lineTo(c + X1 * a, y0); x.lineTo(c + X1 * b, y1); x.lineTo(c + X0 * b, y1); x.fill(); };

  const lightKey = L => [L.die.X, L.die.d, L.pet.X, L.pet.d].map(n => n.toFixed(1)).concat(L.dc || '', L.da || 0).join();
  /* 骰子脚下调过的那一摊盖住底下几成 */
  const cover = (L, X, d) => { const a = (X - L.die.X) / 3.3, b = (L.die.d - d + 1.6) / 5.4; return Math.min(1, Math.exp(-a * a - b * b) * 1.25) * (L.da || 0); };
  /* 骰子脚下调过颜色的那一摊：很软，用很小的一张图放大。光挪了才重算 */
  function light(o, L) {
    const { v, T } = o, w = Math.ceil(v.w / CELL) + 1, h = Math.ceil((v.h - v.hor) / CELL) + 1, key = lightKey(L); if (o.lk === key) return; o.lk = key; if (!o.field) o.field = cv(w, h); let x0 = w, x1 = -1, y0 = h, y1 = -1;
    const put = (f, dot) => { const im = f.x.createImageData(w, h), q = [0, 0, 0, 0]; for (let y = 0; y < h; y++) { const sy = v.hor + y * CELL, m = melt(v, sy), d = dOfY(v, sy), k = d / focal(v.h); if (m > .003) for (let x = 0; x < w; x++) { q[0] = q[1] = q[2] = q[3] = 0; dot(q, (x * CELL - v.w / 2) * k, d);
      const i = (y * w + x) * 4, a = q[3]; if (a > .001) { im.data[i] = q[0] / a; im.data[i + 1] = q[1] / a; im.data[i + 2] = q[2] / a; if (im.data[i + 3] = a * m * 255) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } } } } f.x.putImageData(im, 0, 0); };
    put(o.field, (q, X, d) => { if (L.da) over(q, L.dc, cover(L, X, d) * .5); });
    /* 只贴有光的那一块，四边各留一格空的，放大后边上和整张贴一样。整张贴等于每帧把地再铺一遍 */
    x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); o.lit = x1 < 0 ? null : [x0, y0, Math.min(w, x1 + 2) - x0, Math.min(h, y1 + 2) - y0];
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
    const noise = (U, f, m = 4) => { const w = U * m; /* 四边多算两格，放大以后接缝处也是连着的 */ o.tasks.push(pixels(w + 4, w + 4, (cx, cy, q) => f(q, (cx - 1.5) / m, (cy - 1.5) / m), c => { base = cv(792, 792); base.x.imageSmoothingEnabled = true; const z = 792 / w; base.x.drawImage(c.c, -2 * z, -2 * z, (w + 4) * z, (w + 4) * z); nil(c); })); };
    if (T.kind === 'paper') { o.w = o.h = 36; const n1 = (x, y) => N(x, y, 12, 12) * .5 + N(x * 25 / 12, y * 25 / 12, 25, 25) * .3 + N(x * 52 / 12, y * 52 / 12, 52, 52) * .2; noise(36, (q, x, y) => mix(q, .13 + .18 * n1(x / 3, y / 3)));
      o.tasks.push(pixels(264, 264, (cx, cy, q) => { const X = cx / 22, z = cy / 22, w = N(X * 9 + N(X, z, 12, 12) * 3, z * 19 / 12, 108, 19) * N(X * 2, z * 11, 24, 132); over(q, BLACK, w * .062); }, c => { for (let i = 0; i < 9; i++) base.x.drawImage(c.c, i % 3 * 264, Math.floor(i / 3) * 264); nil(c); })); }
    if (T.kind === 'snow') { o.w = o.h = 36; const n1 = (x, y) => N(x, y, 6, 6) * .5 + N(x * 13 / 6, y * 13 / 6, 13, 13) * .3 + N(x * 26 / 6, y * 26 / 6, 26, 26) * .2; noise(36, (q, x, y) => { const a = x / 6, b = y / 6, n = n1(a, b); mix(q, 1 - clamp(.62 + (n1(a + .056, b) - n) * -9 + (n1(a, b + .056) - n) * 7, 0, 1)); }, 6); }
    if (T.kind === 'city') { o.w = o.h = 18; once(() => { base = cv(792, 792); const x = base.x, k = 44, q = [0, 0, 0, 1]; for (let j = 0; j < 6; j++) for (let i = -1; i < 4; i++) { mix(q, .12 + .34 * H((i + 4) % 4 + (j % 2 ? 40 : 0), j)); x.fillStyle = rgba(q.map(Math.round), 1); x.fillRect((i + (j % 2 ? .5 : 0)) * 4.5 * k, j * 3 * k, 4.5 * k + 1, 3 * k); }
      const line = rgba(g2.map(n => Math.round(n * .75)), .85);
      const put = (c, f) => { x.fillStyle = c; for (let j = 0; j < 6; j++) { for (let i = 0; i <= 4; i++) f((i - (j % 2 ? .5 : 0)) * 4.5, j * 3, .5); } }; put('rgba(255,255,255,.05)', (X, z) => { x.fillRect((X - .129) * k, z * k, .06 * k, 3 * k); if (X <= 0) x.fillRect(0, ((z - .12 + 18) % 18) * k, 792, .06 * k); }); put(line, (X, z) => x.fillRect((X - .08) * k, z * k, .16 * k, 3 * k)); x.fillStyle = line; for (let j = 0; j <= 6; j++) x.fillRect(0, (j * 3 - .08) * k, 792, .16 * k); });
      o.tasks.push(pixels(198, 198, (cx, cy, q) => { const n = (N(cx / 2.2, cy / 2.2, 90, 90) - .5) * .022; if (n > 0) over(q, WHITE, n / .85); else over(q, BLACK, -n / .14); }, c => { base.x.imageSmoothingEnabled = true; base.x.drawImage(c.c, 0, 0, 792, 792); nil(c); })); }
    if (T.kind !== 'space') once(() => mips(o, base, 4)); return o;
  }
  const FAR = { paper: .54, city: .775, snow: .35 }, MARK = [250, 225, 200, 175, 150, 130, 110, 90, 70, 55, 42, 32, 24, 18, 14, 10], FOLD = [255, 239, 202];
  const eye = d => Math.hypot(d * 1.017, EYE), gone = d => step(70, 250, eye(d));   // 原型按离眼睛的直线距离算远近；1.017 是一行里左右两边平均远出来的
  /* 折痕一道，两边各十条由浓到淡，贴着折痕的两条细的是陡起来那一下：k 离折痕多远，0～1 */
  const PLEAT = [0, .02, .04, .125, .25, .375, .5, .625, .75, .875, 1].reduce((l, q, i, a) => i ? l.concat([[a[i - 1], q, (1 - step(0, 1, (a[i - 1] + q) / 2)) * step(0, .04, (a[i - 1] + q) / 2)]]) : l, []);
  function land(x, o, v, s, a, fast) {
    const { T, sc } = o; if (!o.levels.length) return; strips(x, v, o, d => -(s + d) / o.h, (y, d) => d < 262 ? a : 0, sc, fast);
    /* 远处先往第二种地色里掺，再化进天的颜色。近地平线的地方挤在几像素里，所以按远近取点，不按高低 */
    const D = MARK[MARK.length - 1], end = yOfD(v, D), wash = (c, f) => { const g = x.createLinearGradient(0, v.hor, 0, end); g.addColorStop(0, rgba(c, a * f(1e4))); MARK.forEach(d => g.addColorStop(D / d, rgba(c, a * f(d)))); x.fillStyle = g; x.fillRect(0, v.hor, v.w, end - v.hor); };
    wash(T.g2, d => FAR[T.kind] * step(14, 150, eye(d)));
    if (T.kind === 'paper') { /* 在掺地色之后加，远处才和近处一样深，同网页的先后。竖的每 34 一道，横的每 46 一道，横的跟着往后退 */
      const f = focal(v.h), d0 = dOfY(v, v.h), fold = (k, pale, dark) => { x.fillStyle = rgba(FOLD, a * .34 * k); pale(); x.fillStyle = 'rgba(0,0,0,' + (a * .055 * k).toFixed(3) + ')'; dark(); };
      PLEAT.forEach(([p, q, k]) => [-34, 0, 34].forEach(X => { fold(k, () => slab(x, v, X + p * 3.4, X + q * 3.4, d0, 250), () => slab(x, v, X - q * 3.4, X - p * 3.4, d0, 250)); }));
      for (let j = Math.ceil(s / 46); j * 46 - s < 190; j++) { const d = j * 46 - s, X = v.w * d / f; if (d < 6) continue; PLEAT.forEach(([p, q, k]) => fold(k, () => d - q * 3.68 > 4 && slab(x, v, -X, X, d - q * 3.68, d - p * 3.68), () => slab(x, v, -X, X, d + p * 3.68, d + q * 3.68))); } }
    wash(T.sky, gone);
  }

  const keyOf = (v, T, sc) => T.key + '|' + (T.duel ? [v.w, v.h, Math.round(v.hor)].join() : [v.w, v.h, 'land'].join()) + '|' + sc.toFixed(3);
  function prepare(v, T, sc) { const k = keyOf(v, T, sc || 1); if (k === want) return !job.tasks.length; drop(); want = k; job = T.kind === 'pic' ? { kind: 'pic', v: { ...v }, T, sc: sc || 1, tasks: [], rest: homeLight(v) } : landJob({ ...v }, T, sc || 1); return false; }
  function work(ms) {
    if (!job) return true; const end = Date.now() + ms;
    while (job.tasks.length) { if (job.tasks[0](end)) job.tasks.shift(); if (Date.now() >= end) break; } return !job.tasks.length;
  }
  function paintGround(x, v, T, t, cam) {
    cam = cam || {}; if (!job || job.T !== T || job.tasks.length) return false; const a = cam.alpha == null ? 1 : cam.alpha; if (a <= 0) return true; x.save();
    if (job.kind === 'pic') { const o = job, L = cam.light || o.rest; if (L.da) { light(o, L); x.globalAlpha = a; x.imageSmoothingEnabled = true; if (o.lit) { const [X, Y, w, h] = o.lit, k = CELL * (Math.ceil((v.h - o.v.hor) / CELL) + 1) / o.field.c.height; x.drawImage(o.field.c, X, Y, w, h, (X - .5) * CELL, v.hor - CELL / 2 + Y * k, w * CELL, h * k); } } x.restore(); return true; }
    { const o = job, s = cam.s == null ? S0 : cam.s, k = s.toFixed(3) + '|' + v.hor.toFixed(2); if (!o.levels.length) { x.restore(); return true; }
      /* 镜头停住以后存成一张，之后每帧只贴图；走动时先画在一张小的上再放大，动着看不出 */
      if (k !== o.at) { o.at = k; o.kept = 0; const z = o.sc * SLIM, w = Math.ceil(v.w * z), hh = Math.ceil((v.h - v.hor) * z); if (!o.comp || o.comp.c.width !== w || o.comp.c.height !== hh) { if (o.comp) { o.comp.c.width = w; o.comp.c.height = hh; } else o.comp = cv(w, hh); } const q = o.comp; q.x.setTransform(1, 0, 0, 1, 0, 0); q.x.clearRect(0, 0, w, hh); q.x.setTransform(z, 0, 0, z, 0, -v.hor * z); q.x.imageSmoothingEnabled = true; land(q.x, { ...o, sc: z }, v, s, 1, 1); x.globalAlpha = a; x.drawImage(q.c, 0, v.hor, w / z, hh / z); } else { if (!o.kept) { const lh = Math.ceil((v.h - v.hor) * o.sc + 2); if (!o.layer || o.layer.c.height < lh) { if (o.layer) nil(o.layer); o.layer = cv(v.w * o.sc, lh); }   /* 地平线抬高了，地就长一截 */
        const q = o.layer; q.x.setTransform(1, 0, 0, 1, 0, 0); q.x.clearRect(0, 0, q.c.width, q.c.height); q.x.setTransform(o.sc, 0, 0, o.sc, 0, -v.hor * o.sc); q.x.imageSmoothingEnabled = true; land(q.x, o, v, s, 1); o.kept = 1; } x.globalAlpha = a; const top = cam.top || 0; x.drawImage(o.layer.c, 0, top + Math.round((v.hor - top) * o.sc) / o.sc, o.layer.c.width / o.sc, o.layer.c.height / o.sc); } }
    x.restore(); return true;
  }
  const me = { prepare, work, paintGround, get ready() { return !!job && !job.tasks.length; }, free() { drop(); job = null; want = ''; } };
  return me;
}
module.exports = { create, homeLight, melt, MELT, S0 };
