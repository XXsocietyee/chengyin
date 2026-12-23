/* 地面上放的东西：球、饼干、捡到的那块、路边立着的。
   set([{ id, x, near, src, scale, up, rot, flip, alpha, shadow, sx, sy, layers }])  每帧都可以整份再给一遍
     x、near  站哪，和宠物同一套（run-pet/space.js）
     src      图的地址，自己取，没到就先不画；也可以直接给 img
     scale    站在同一个地方时，它有几个宠物身高那么高，默认 .3
     up       离地多高，按宠物身高算，默认 0；影子跟着变小
     rot      转多少弧度，绕自己的中心；flip 左右翻；alpha 透明度；shadow:0 不要影子，[半宽, 半深, 往右挪] 按自己的高度算，不给就按图宽估；sx、sy 以脚底为准压扁拉长
     text     不给图给字：立着的大字，连厚度、影子、石板上的倒影一起画，scale 是字连上下留白的高（单个字高的 1.3 倍）
     layers   会动的部分，一层一张图：[{ src, x, y, w, px, py, rot, dx, dy, sx, sy, alpha, under }]
              x、y 是这一层的转轴落在整张图的哪里（0..1，左上起）；w 是它的宽占整张图的几分之几
              px、py 是转轴在这一层自己图里的位置（0..1，默认正中）；dx、dy 挪多少，按整张图的宽、高算；under 画在底图后面
   split(near) → { back, front }  远的在前，近的在后；back 先画，再画宠物，再画 front
   boxOf(view, item) → { x, y, w, h }  它在组件里的矩形，css px，点按用同一份
   load()   给一张空图（小程序 canvas.createImage()）；取不到马上再取一次，还不行就隔 5 秒再试；没有图的时候不画，画面上不会有破图框 */
const { toScreen } = require('../run-pet/space.js');
const { toLand, pxAt, EYE } = require('./lens.js');
const { fog, LIFT } = require('./fx.js');
const { rgba, rgb, WHITE } = require('./themes.js');
const KAI = 'CyWenKai,"Kaiti SC",STKaiti,"Songti SC",serif';   // 网络字体没下到就用后面的系统字
const HOLD = 24, AGAIN = 5000, DARK = '#000000'; /* ds-ok 大字的暗边，照原型 */
const ratio = im => { const w = im && (im.naturalWidth || im.width), h = im && (im.naturalHeight || im.height); return w && h ? w / h : 0; };
function boxOf(v, q) { const p = toScreen(v, q), h = p.tall * (q.scale == null ? .3 : q.scale), w = h * (ratio(q.img) || 1); return { x: p.x - w / 2, y: p.y - h - (q.up || 0) * p.tall, w, h }; }
function createThings(load, now) {
  now = now || Date.now;
  let list = [], ver = 0, got = 0, due = 0, air = null, veil = null; const pool = new Map();
  /* 同一张只取一次；用过的先留着，太多了再放掉眼下没用到的 */
  function pic(src) {
    if (!src || !load) return null; let e = pool.get(src);
    if (!e) { const im = load(); if (!im) return null; e = { im, ok: false, n: 0, at: 0 }; pool.set(src, e); im.onload = () => { e.ok = true; got++; }; im.onerror = () => { if (e.n++) { e.at = now() + AGAIN; due = due || e.at; } else { im.src = ''; im.src = src; } }; im.src = src; }
    else if (!e.ok && e.at && now() >= e.at) { e.at = 0; e.im.src = ''; e.im.src = src; }
    return e.ok ? e.im : null;
  }
  function trim() { if (pool.size <= HOLD) return; const use = {}; list.forEach(q => { use[q.src] = 1; (q.layers || []).forEach(l => { use[l.src] = 1; }); }); pool.forEach((e, k) => { if (pool.size > HOLD && !use[k]) { drop(e); pool.delete(k); } }); }
  const drop = e => { e.im.onload = e.im.onerror = null; e.im.src = ''; };
  const imgOf = q => q.img || (q.text ? word(q.text) : pic(q.src)), full = q => ({ ...q, img: imgOf(q) });
  /* ---- 立着的大字。照原型 play3d.js 的 block()：十四层叠出厚度，正面有一道亮边一道暗边；雪地上顶着雪 ---- */
  const words = new Map(), PX = 112, PAD = 16, TURN = -.3, C3 = Math.cos(TURN), S3 = Math.sin(TURN);
  const dropWords = () => { words.forEach(w => [w.front, w.fall].forEach(c => { if (c) c.width = c.height = 1; })); words.clear(); };
  function word(t) {
    if (!air) return null; if (words.has(t)) return words.get(t); const W = air.T.word, soft = u => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); }, font = W.fat ? '700 ' + PX + 'px ' + KAI : '800 ' + PX + 'px sans-serif', probe = air.make(4, 4).getContext('2d'); probe.font = font;
    const w = Math.ceil((probe.measureText(t).width || PX * t.length) + PAD * 2), h = Math.ceil(PX * 1.16 + PAD), U = t.length > 2 ? 4.6 : 6.4, one = PX / U, M = 24, cv = (a, b) => { const c = air.make(Math.ceil(a), Math.ceil(b)), y = c.getContext('2d'); return { c, y }; };
    const tint = c => { const o = cv(w, h), y = o.y; y.font = font; y.textAlign = 'center'; y.textBaseline = 'alphabetic'; y.fillStyle = y.strokeStyle = c; y.lineJoin = 'round'; const by = PAD / 2 + PX * .96; y.fillText(t, w / 2, by); if (W.fat) { y.lineWidth = PX * W.fat; y.strokeText(t, w / 2, by); } return o; }, near = (a, b, k) => 'rgb(' + rgb(a).map((n, i) => Math.round(n + (rgb(b)[i] - n) * k)).join() + ')';
    const face = tint(near(W.face, WHITE, .3)), dark = tint(near(W.face, DARK, .3)), flat = tint(W.face), gone = []; face.y.globalCompositeOperation = 'source-atop'; face.y.drawImage(dark.c, 1.6, 1.6); flat.y.globalCompositeOperation = 'destination-in'; flat.y.drawImage(dark.c, 1.6, 1.6); flat.y.drawImage(dark.c, -1.6, -1.6); face.y.drawImage(flat.c, 0, 0); if (W.cap) { const s = tint(WHITE); s.y.globalCompositeOperation = 'source-atop'; s.y.drawImage(face.c, 0, 5.5); gone.push(s); }
    /* 雪：每一笔顶上往下五六个像素是白的，边上一波一波 */
    const snow = (o, n) => { if (!W.cap) return o; const top = tint(WHITE), m = cv(w, h); for (let i = 0; i < w; i += 4) m.y.drawImage(dark.c, i, 0, 4, h, i, n + (n > 5 ? 1.5 * Math.sin(i / w * 90) : 0), 4, h); m.y.globalCompositeOperation = 'source-in'; m.y.drawImage(o.c, 0, 0); top.y.drawImage(m.c, 0, 0); gone.push(top, m); return top; };
    /* 一层一层往前：越靠前越大，往左下挪。z 是往前多少 */
    const front = cv(w + M * 2, h + M * 2), put = (c, u) => { const z = u * U * .24, k = 1 / (1 - z * C3 / 27), X = 2.4 * one, E = EYE * one; front.y.drawImage(c, M + w / 2 + (z * S3 * one / C3 - w / 2 + X) * k - X, M + h - E + (E - h) * k, w * k, h * k); };
    for (let i = 0; i < 13; i++) { const s = tint(near(W.side, W.back, soft((1 - i / 13 - .1) / .9))); put(snow(s, 5).c, i / 13); s.c.width = 1; } put(snow(face, 5.5).c, 1);
    /* 倒在地上的那一份：缩小再放大就软了；越远越淡 */
    let fall = null; if (W.ref || air.T.so) { const z = W.ref ? 3 : 9, s = cv(w / z, h / z), src = tint(W.ref ? W.face : air.T.sh), G = s.y.createLinearGradient(0, 0, 0, h / z); s.y.drawImage(src.c, 0, 0, w / z, h / z); for (let i = 0; i <= 6; i++) G.addColorStop(i / 6, 'rgba(0,0,0,' + (W.ref ? Math.pow(i / 6, 2.2) : .55 + .45 * i / 6).toFixed(3) + ')'); s.y.globalCompositeOperation = 'destination-in'; s.y.fillStyle = G; s.y.fillRect(0, 0, w / z + 1, h / z + 1); src.c.width = 1; fall = s.c; }
    [face, dark, flat, ...gone].forEach(o => { o.c.width = 1; }); const o = { width: w, height: h, front: front.c, fall, M }; words.set(t, o); return o;
  }
  return {
    set(a) { list = (a || []).filter(Boolean).slice().sort((p, q) => p.near - q.near); ver++; list.forEach(q => { imgOf(q); (q.layers || []).forEach(l => imgOf(l)); }); trim(); },
    /* 先取着，不画 */
    warm(a) { (a || []).forEach(pic); },
    pic, clear() { dropWords(); if (veil) { veil.width = veil.height = 1; veil = null; } pool.forEach(drop); pool.clear(); list = []; ver++; },
    get list() { return list; }, /* 画面不动的时候也要记得再取 */
    get ver() { if (due && now() >= due) { due = 0; list.forEach(q => { imgOf(q); (q.layers || []).forEach(imgOf); }); } return ver + ':' + got + ':' + list.filter(q => ratio(q.img)).length; }, get size() { return pool.size; },
    split(near) { const a = list.map(full); return { back: a.filter(q => q.near <= near), front: a.filter(q => q.near > near) }; },
    shadows(x, v, T, fx, a) {
      if (!air || air.T !== T) { air = T.duel ? null : { T, sky: T.sky, make: fx.make, mud: rgb(T.g1).map((n, i) => n + (rgb(T.g2)[i] - n) * .35) }; dropWords(); } if (!T.so) return;
      list.map(full).forEach(q => { if (q.shadow === 0 || !ratio(q.img)) return; if (q.text) return cast(x, v, q, a); const l = toLand(v, q), h = (q.scale == null ? .3 : q.scale) * toScreen(v, q).tall / pxAt(v, l.d), k = Math.max(.35, 1 - Math.max(0, q.up || 0) * .5), w = h * ratio(q.img) * .62 * k, own = Array.isArray(q.shadow), s = own ? [h * q.shadow[0] * k, h * q.shadow[1] * k] : [w, Math.min(w * .6, w * .3 + .3)]; if (own) l.X += h * (q.shadow[2] || 0); fx.shadow(x, v, l, l.d, s[0], s[1], T, a * .5 * (q.alpha == null ? 1 : q.alpha) * k, { y: LIFT.thing, turn: 0 }); });
    },
    paint(x, v, part, a) {
      part.forEach(q => {
        if (!ratio(q.img)) return; const d = air ? toLand(v, q).d : 0, f = !air ? 0 : q.text ? Math.max(0, Math.min(.8, (d - 70) / 230)) : fog(d); if (f > .01) haze(x, v, q, f, a); else body(x, v, q, a);
      });
    }
  };
  /* 远处发雾：先单独画好，整个往天的颜色里掺，再贴上去。只有离得远的才走这里 */
  function haze(x, v, q, f, a) {
    const b = boxOf(v, q), n = Math.max(b.w, b.h) * 3, k = Math.min(2, 1300 / n), p = Math.ceil(n * k), X = b.x + b.w / 2 - n / 2, Y = b.y + b.h / 2 - n / 2; if (!veil) veil = air.make(p, p); if (veil.width < p || veil.width > p * 2) veil.width = veil.height = p;
    const y = veil.getContext('2d'); y.setTransform(1, 0, 0, 1, 0, 0); y.clearRect(0, 0, veil.width, veil.height); y.setTransform(k, 0, 0, k, -X * k, -Y * k); body(y, v, { ...q, alpha: 1 }, 1); y.setTransform(1, 0, 0, 1, 0, 0); y.globalCompositeOperation = 'source-atop'; y.fillStyle = rgba(q.text ? air.mud : air.sky, f); y.fillRect(0, 0, p, p); y.globalCompositeOperation = 'source-over'; x.globalAlpha = a * (q.alpha == null ? 1 : q.alpha); x.drawImage(veil, 0, 0, p, p, X, Y, p / k, p / k); x.globalAlpha = 1;
  }
  /* 影子往右后方倒在地上；石板上是倒过来的影，立在脚下 */
  function cast(x, v, q, a) {
    const o = q.img, b = boxOf(v, q), T = air.T, X = b.x + b.w / 2, Y = b.y + b.h; if (!o.fall) return; x.save(); x.globalAlpha = a * (q.alpha == null ? 1 : q.alpha) * (T.word.ref || T.so);
    if (T.word.ref) { x.translate(X, Y); x.scale(C3, -1); x.drawImage(o.fall, -b.w / 2, -b.h, b.w, b.h); x.restore(); return; }
    const l = toLand(v, q), H = b.h / pxAt(v, l.d), k0 = pxAt(v, l.d), up = [.42 * C3 - .85 * S3, .42 * S3 + .85 * C3], m = l.d + up[1] * H / 2, k = pxAt(v, m), at = (X1, D) => [k * X1 - l.X * k / m * D, -(EYE - LIFT.thing) * k / m * D], A = at(C3 * b.w / k0, S3 * b.w / k0), B = at(up[0] * H, up[1] * H);
    x.transform(A[0], A[1], B[0], B[1], v.w / 2 + (l.X + up[0] * H / 2) * k, v.hor + (EYE - LIFT.thing) * k); x.scale(1, -1); x.drawImage(o.fall, -.5, -.5, 1, 1); x.restore();
  }
  function body(x, v, q, a) {
        if (q.text) { const b = boxOf(v, q), o = q.img, k = b.h / o.height; x.save(); x.globalAlpha = a * (q.alpha == null ? 1 : q.alpha); x.translate(b.x + b.w / 2, b.y + b.h); if (q.sx != null || q.sy != null) x.scale(q.sx == null ? 1 : q.sx, q.sy == null ? 1 : q.sy); x.scale(C3, 1); x.drawImage(o.front, -b.w / 2 - o.M * k, -b.h - o.M * k, b.w + 2 * o.M * k, b.h + 2 * o.M * k); x.restore(); return; }
        const b = boxOf(v, q), al = a * (q.alpha == null ? 1 : q.alpha);
        const one = l => { const im = imgOf(l), r = ratio(im); if (!r) return; const w = l.w * b.w, h = w / r; x.save(); x.globalAlpha = al * (l.alpha == null ? 1 : l.alpha); x.translate((l.x + (l.dx || 0) - .5) * b.w, (l.y + (l.dy || 0) - .5) * b.h); if (l.rot) x.rotate(l.rot); if (l.sx != null || l.sy != null) x.scale(l.sx == null ? 1 : l.sx, l.sy == null ? 1 : l.sy); x.drawImage(im, -w * (l.px == null ? .5 : l.px), -h * (l.py == null ? .5 : l.py), w, h); x.restore(); };
        x.save(); x.translate(b.x + b.w / 2, b.y + b.h / 2); if (q.sx != null || q.sy != null) { x.translate(0, b.h / 2); x.scale(q.sx == null ? 1 : q.sx, q.sy == null ? 1 : q.sy); x.translate(0, -b.h / 2); } if (q.rot) x.rotate(q.rot); if (q.flip) x.scale(-1, 1);
        (q.layers || []).filter(l => l.under).forEach(one); x.globalAlpha = al; x.drawImage(q.img, -b.w / 2, -b.h / 2, b.w, b.h); (q.layers || []).filter(l => !l.under).forEach(one); x.restore();
  }
}
module.exports = { createThings, boxOf };
