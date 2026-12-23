/* 把宠物画到任何一块二维画布上。只收 ctx 和数据，run-pet 和 run-ground 共用。
   paint(ctx, actor.step(), sheets, rect, opts)
   rect = { x, y, tall }：脚下的点和身高，css px（ctx 先自己按清晰度缩放好）。space.toScreen() 的返回值可以直接传进来。
   opts 全部可省，body.step() 的返回值可以直接展开：
     hop     离地多高，按身高算（0.2 = 五分之一个身高）
     squash  压扁（负）拉长（正），按身高算；也可以给 [横, 竖] 两个倍数
     lean    歪多少，头顶往右偏几个身高
     shadow  影子深浅 0..1，默认 0 不画
     alpha   整个的透明度；flip 整个再翻一次
   sheets.get(name) 返回图；格子大小按图的实际宽高算。返回是否画了东西。 */
const { CLIP, COLS } = require('./clips.js');
/* 原型的格子 480×508，脚在离底 38 的地方，身高 330 */
const CW = 480, CH = 508, FOOT = 470, BODY = 330;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* 脚下的影子 */
function shade(ctx, r, hop, a) {
  const k = clamp(1 - hop * 5 / 9, .45, 1), rx = r.tall * .465 * k, ry = r.tall * .073 * k;
  if (!(rx > 0)) return;
  ctx.save(); ctx.globalAlpha *= a; ctx.translate(r.x, r.y); ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, 'rgba(0,0,0,.34)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(-rx, -rx, 2 * rx, 2 * rx); ctx.restore();
}
function layer(ctx, im, l, s, alpha, base) {
  const w = im.width / COLS, h = im.height / Math.ceil(CLIP[l.name].n / COLS);
  ctx.save(); if (l.flip) ctx.scale(-1, 1); ctx.globalAlpha = base * alpha;
  ctx.drawImage(im, l.frame % COLS * w, Math.floor(l.frame / COLS) * h, w, h, -CW / 2 * s, -FOOT * s, CW * s, CH * s);
  ctx.restore();
}
function paint(ctx, st, sheets, rect, opts) {
  const o = opts || {}, im = st && st.name && sheets.get(st.name); if (!im || !(rect.tall > 0)) return false;
  const s = rect.tall / BODY, hop = o.hop || 0, q = clamp(+o.squash || 0, -.4, .35), k = Array.isArray(o.squash) ? o.squash : [1 - q * .7, 1 + q];
  ctx.save(); if (o.alpha != null) ctx.globalAlpha *= o.alpha;
  if (o.shadow) shade(ctx, rect, hop, o.shadow);
  const base = ctx.globalAlpha;
  ctx.translate(rect.x, rect.y - hop * rect.tall);
  if (o.lean) ctx.transform(1, 0, -o.lean, 1, 0, 0);
  ctx.scale((o.flip ? -1 : 1) * k[0], k[1]);
  const old = st.prev && st.mix < 1 && sheets.get(st.prev.name);
  if (old) layer(ctx, old, st.prev, s, 1 - st.mix * st.mix, base);
  layer(ctx, im, st, s, old ? Math.min(1, st.mix * 1.4) : 1, base);
  ctx.restore(); return true;
}
/* 身子的矩形，x 是中线。和原型 petBox 一样：高 .98 个身高，宽是高的 .56 */
function boxOf(rect, hop) { const h = rect.tall * .98, b = rect.y - (hop || 0) * rect.tall; return { x: rect.x, top: b - h, bottom: b, w: h * .56, h }; }
module.exports = { paint, shade, boxOf, CW, CH, FOOT, BODY };
