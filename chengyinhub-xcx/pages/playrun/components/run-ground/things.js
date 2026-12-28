/* 地面上放的东西：球、饼干、捡到的那块、路边立着的。
   set([{ id, x, near, src, scale, up, rot, flip, alpha, shadow, sx, sy, layers }])  每帧都可以整份再给一遍
     x、near  站哪，和宠物同一套（run-pet/space.js）
     src      图的地址，自己取，没到就先不画；也可以直接给 img
     scale    站在同一个地方时，它有几个宠物身高那么高，默认 .3
     up       离地多高，按宠物身高算，默认 0；影子跟着变小
     rot      转多少弧度，绕自己的中心；flip 左右翻；alpha 透明度；shadow:0 不要影子，[半宽, 半深, 往右挪] 按自己的高度算，不给就按图宽估；sx、sy 以脚底为准压扁拉长；sk 左右两边一高一低地斜（层也能用）
     layers   会动的部分，一层一张图：[{ src, x, y, w, px, py, rot, dx, dy, sx, sy, alpha, under }]
              x、y 是这一层的转轴落在整张图的哪里（0..1，左上起）；w 是它的宽占整张图的几分之几
              px、py 是转轴在这一层自己图里的位置（0..1，默认正中）；dx、dy 挪多少，按整张图的宽、高算；under 画在底图后面
     lamp     自己发光的一面 [x, y, 半径, 蓝]，远处不发灰
     draw     自己画的，draw(画笔, 镜头, 透明度)；变了样要换一个 ph，画面才会重画
   split(near) → { back, front }  远的在前，近的在后；back 先画，再画宠物，再画 front
   boxOf(view, item) → { x, y, w, h }  它在组件里的矩形，css px，点按用同一份
   load()   给一张空图（小程序 canvas.createImage()）；取不到马上再取一次，还不行就隔 5 秒再试；没有图的时候不画，画面上不会有破图框 */
const { toScreen } = require('../run-pet/space.js');
const { toLand, pxAt } = require('./lens.js');
const { fog, LIFT } = require('./fx.js');
const { rgba } = require('./themes.js');
const HOLD = 24, AGAIN = 5000;
const ratio = im => { const w = im && (im.naturalWidth || im.width), h = im && (im.naturalHeight || im.height); return w && h ? w / h : 0; };
function boxOf(v, q) { const p = toScreen(v, q), h = p.tall * (q.scale == null ? .3 : q.scale), w = h * (ratio(q.img) || 1); return { x: p.x - w / 2, y: p.y - h - (q.up || 0) * p.tall, w, h }; }
function createThings(load, now) {
  now = now || Date.now;
  let list = [], ver = 0, got = 0, due = 0, air = null, veil = null; const pool = new Map();
  /* 同一张只取一次；用过的先留着，太多了再放掉眼下没用到的 */
  function pic(src) {
    if (!src || !load) return null; let e = pool.get(src);
    if (!e) { const im = load(); if (!im) return null; e = { im, ok: false, n: 0, at: 0 }; pool.set(src, e); im.onload = () => { if (pool.get(src) !== e) return; e.ok = true; got++; }; im.onerror = () => { if (pool.get(src) !== e) return; if (e.n++) { e.at = now() + AGAIN; due = due || e.at; } else { im.src = ''; im.src = src; } }; im.src = src; }
    else if (!e.ok && e.at && now() >= e.at) { e.at = 0; e.im.src = ''; e.im.src = src; }
    return e.ok ? e.im : null;
  }
  function trim() { if (pool.size <= HOLD) return; const use = {}; list.forEach(q => { use[q.src] = 1; (q.layers || []).forEach(l => { use[l.src] = 1; }); }); pool.forEach((e, k) => { if (pool.size > HOLD && !use[k]) { drop(e); pool.delete(k); } }); }
  const drop = e => { e.im.onload = e.im.onerror = null; e.im.src = ''; };
  const imgOf = q => q.img || pic(q.src), full = q => ({ ...q, img: imgOf(q) });
  return {
    set(a) { list = (a || []).filter(Boolean).slice().sort((p, q) => p.near - q.near); ver++; list.forEach(q => { imgOf(q); (q.layers || []).forEach(l => imgOf(l)); }); trim(); },
    /* 先取着，不画 */
    warm(a) { (a || []).forEach(pic); },
    pic, clear() { if (veil) { veil.width = veil.height = 1; veil = null; } pool.forEach(drop); pool.clear(); list = []; ver++; },
    get list() { return list; }, /* 画面不动的时候也要记得再取 */
    get ver() { if (due && now() >= due) { due = 0; list.forEach(q => { imgOf(q); (q.layers || []).forEach(imgOf); }); } return ver + ':' + got + ':' + list.filter(q => ratio(q.img)).length; }, get size() { return pool.size; },
    split(near) { const a = list.map(full); return { back: a.filter(q => q.near <= near), front: a.filter(q => q.near > near) }; },
    shadows(x, v, T, fx, a) {
      air = T.duel ? null : { sky: T.sky, make: fx.make }; if (!T.so) return;
      list.map(full).forEach(q => { if (q.shadow === 0 || !ratio(q.img)) return; const l = toLand(v, q), h = (q.scale == null ? .3 : q.scale) * toScreen(v, q).tall / pxAt(v, l.d), k = Math.max(.35, 1 - Math.max(0, q.up || 0) * .5), w = h * ratio(q.img) * .62 * k, own = Array.isArray(q.shadow), s = own ? [h * q.shadow[0] * k, h * q.shadow[1] * k] : [w, Math.min(w * .6, w * .3 + .3)]; if (own) l.X += h * (q.shadow[2] || 0); fx.shadow(x, v, l, l.d, s[0], s[1], T, a * .5 * (q.alpha == null ? 1 : q.alpha) * k, { y: LIFT.thing, turn: 0, h }); });
    },
    paint(x, v, part, a) {
      part.forEach(q => {
        if (q.draw) return q.draw(x, v, a * (q.alpha == null ? 1 : q.alpha));
        if (!ratio(q.img)) return; const f = air ? fog(toLand(v, q).d) : 0; if (f > .01) haze(x, v, q, f, a); else body(x, v, q, a);
      });
    }
  };
  /* 远处发雾：先单独画好，整个往天的颜色里掺，再贴上去。只有离得远的才走这里 */
  function haze(x, v, q, f, a) {
    const b = boxOf(v, q), n = Math.max(b.w, b.h) * 3, k = Math.min(2, 1300 / n), p = Math.ceil(n * k), X = b.x + b.w / 2 - n / 2, Y = b.y + b.h / 2 - n / 2; if (!veil) veil = air.make(p, p); if (veil.width < p || veil.width > p * 2) veil.width = veil.height = p;
    const y = veil.getContext('2d'); y.setTransform(1, 0, 0, 1, 0, 0); y.clearRect(0, 0, veil.width, veil.height); y.setTransform(k, 0, 0, k, -X * k, -Y * k); body(y, v, { ...q, alpha: 1 }, 1); y.setTransform(1, 0, 0, 1, 0, 0); y.globalCompositeOperation = 'source-atop'; y.fillStyle = rgba(air.sky, f); y.fillRect(0, 0, p, p); if (q.lamp) glow(y, v, q, f, b, k, X, Y); y.globalCompositeOperation = 'source-over'; x.globalAlpha = a * (q.alpha == null ? 1 : q.alpha); x.drawImage(veil, 0, 0, p, p, X, Y, p / k, p / k); x.globalAlpha = 1;
  }
  /* 自己发光的那一面比白还亮，掺了雾还是白：这一块照原样再画一遍，不掺雾。lamp = [x, y, 半径, 蓝]，给了蓝就是偏黄的光，只有蓝照吃雾：薄薄盖一层黄 */
  function glow(y, v, q, f, b, k, X, Y) {
    const [cx, cy, r, blue] = q.lamp, sky = parseInt(air.sky.slice(5, 7), 16), A = .1; y.save(); y.setTransform(k, 0, 0, k, -X * k, -Y * k); y.beginPath(); y.arc(b.x + cx * b.w, b.y + cy * b.h, r * b.w, 0, Math.PI * 2); y.clip(); y.globalCompositeOperation = 'source-over'; body(y, v, { ...q, alpha: 1 }, 1);
    if (blue) { y.globalAlpha = 1; y.fillStyle = `rgba(255,255,${Math.round(Math.max(0, blue - f * (blue - sky) / A))},${A})`; y.fillRect(b.x + (cx - r) * b.w, b.y + cy * b.h - r * b.w, r * b.w * 2, r * b.w * 2); } y.restore();
  }
  function body(x, v, q, a) {
        const b = boxOf(v, q), al = a * (q.alpha == null ? 1 : q.alpha);
        const one = l => { const im = imgOf(l), r = ratio(im); if (!r) return; const w = l.w * b.w, h = w / r; x.save(); x.globalAlpha = al * (l.alpha == null ? 1 : l.alpha); x.translate((l.x + (l.dx || 0) - .5) * b.w, (l.y + (l.dy || 0) - .5) * b.h); if (l.sk) x.transform(1, l.sk, 0, 1, 0, 0); if (l.rot) x.rotate(l.rot); if (l.sx != null || l.sy != null) x.scale(l.sx == null ? 1 : l.sx, l.sy == null ? 1 : l.sy); x.drawImage(im, -w * (l.px == null ? .5 : l.px), -h * (l.py == null ? .5 : l.py), w, h); x.restore(); };
        x.save(); x.translate(b.x + b.w / 2, b.y + b.h / 2); if (q.sk) x.transform(1, q.sk, 0, 1, 0, 0); if (q.sx != null || q.sy != null) { x.translate(0, b.h / 2); x.scale(q.sx == null ? 1 : q.sx, q.sy == null ? 1 : q.sy); x.translate(0, -b.h / 2); } if (q.rot) x.rotate(q.rot); if (q.flip) x.scale(-1, 1);
        (q.layers || []).filter(l => l.under).forEach(one); x.globalAlpha = al; x.drawImage(q.img, -b.w / 2, -b.h / 2, b.w, b.h); (q.layers || []).filter(l => !l.under).forEach(one); x.restore();
  }
}
module.exports = { createThings, boxOf };
