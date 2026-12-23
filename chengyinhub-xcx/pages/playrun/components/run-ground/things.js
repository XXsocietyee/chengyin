/* 地面上放的东西：球、饼干、捡到的那块、路边立着的。
   set([{ id, x, near, img, scale, up, rot, flip, alpha, shadow }])
     x、near  站哪，和宠物同一套（run-pet/space.js）
     img      一张图；没到就先不画
     scale    站在同一个地方时，它有几个宠物身高那么高，默认 .3
     up       离地多高，按宠物身高算，默认 0；影子跟着变小
     rot      转多少弧度，绕自己的中心；flip 左右翻；alpha 透明度；shadow:0 不要影子
   split(near) → { back, front }  远的在前，近的在后；back 先画，再画宠物，再画 front
   boxOf(view, item) → { x, y, w, h }  它在组件里的矩形，css px，点按用同一份 */
const { toScreen } = require('../run-pet/space.js');
const { toLand, pxAt } = require('./lens.js');
const ratio = im => { const w = im && (im.naturalWidth || im.width), h = im && (im.naturalHeight || im.height); return w && h ? w / h : 0; };
function boxOf(v, q) { const p = toScreen(v, q), h = p.tall * (q.scale == null ? .3 : q.scale), w = h * (ratio(q.img) || 1); return { x: p.x - w / 2, y: p.y - h - (q.up || 0) * p.tall, w, h }; }
function createThings() {
  let list = [], ver = 0;
  return {
    set(a) { list = (a || []).filter(Boolean).slice().sort((p, q) => p.near - q.near); ver++; },
    get list() { return list; }, get ver() { return ver + ':' + list.filter(q => ratio(q.img)).length; },
    split(near) { return { back: list.filter(q => q.near <= near), front: list.filter(q => q.near > near) }; },
    shadows(x, v, T, fx, a) { if (T.so) list.forEach(q => { if (q.shadow === 0 || !ratio(q.img)) return; const l = toLand(v, q), h = (q.scale == null ? .3 : q.scale) * toScreen(v, q).tall / pxAt(v, l.d), k = Math.max(.35, 1 - (q.up || 0) * .5), w = h * ratio(q.img) * .62 * k; fx.shadow(x, v, l, l.d, w, Math.min(w * .6, w * .3 + .3), T, a * .5 * (q.alpha == null ? 1 : q.alpha) * k); }); },
    paint(x, v, part, a) { part.forEach(q => { if (!ratio(q.img)) return; const b = boxOf(v, q); x.save(); x.globalAlpha = a * (q.alpha == null ? 1 : q.alpha); x.translate(b.x + b.w / 2, b.y + b.h / 2); if (q.rot) x.rotate(q.rot); if (q.flip) x.scale(-1, 1); x.drawImage(q.img, -b.w / 2, -b.h / 2, b.w, b.h); x.restore(); }); }
  };
}
module.exports = { createThings, boxOf };
