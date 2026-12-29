/* 把宠物画到任何一块二维画布上。只收 ctx 和数据，run-pet 和 run-ground 共用。
   paint(ctx, actor.step(), sheets, rect, opts)
   rect = { x, y, tall }：脚下的点和身高，css px（ctx 先自己按清晰度缩放好）。space.toScreen() 的返回值可以直接传进来。
   opts 全部可省，body.step() 的返回值可以直接展开：
     hop     离地多高，按身高算（0.2 = 五分之一个身高）
     squash  压扁（负）拉长（正），按身高算；也可以给 [横, 竖] 两个倍数
     lean    歪多少，头顶往右偏几个身高
     soft    手指带着的那一块 {x, y, dx, dy}，见 mesh.js
     swing   拎在手里晃了多少弧度，绕着头顶下面一点转；pin 那一点多高
     shadow  影子深浅 0..1，默认 0 不画
     pad     { make(w, h), k 清晰度 }，弯着的时候换动作要用；不给就照整块歪
     alpha   整个的透明度；flip 整个再翻一次
   sheets.get(name) 返回图；格子大小按图的实际宽高算。返回是否画了东西。 */
const { gridOf, boxOf: cellOf, NARROW } = require('./clips.js');
const { warp, split, lay } = require('./mesh.js');
/* 原型的格子 480×508，脚在离底 38 的地方，身高 330 */
const CW = NARROW.w, CH = NARROW.h, FOOT = NARROW.foot, BODY = 330, PIN = .82 / .98;   // 拎在头顶下面一点：阿蓬是 .82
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
const colsOf = l => gridOf(l.name)[0], rows = l => gridOf(l.name)[1];
function layer(ctx, im, l, s, alpha, base) {
  const w = im.width / colsOf(l), h = im.height / rows(l), b = cellOf(w, h);
  ctx.save(); if (l.flip) ctx.scale(-1, 1); ctx.globalAlpha = base * alpha;
  ctx.drawImage(im, l.frame % colsOf(l) * w, Math.floor(l.frame / colsOf(l)) * h, w, h, -b.w / 2 * s, -b.foot * s, b.w * s, b.h * s);
  ctx.restore();
}
/* 弯着的时候换动作：接缝要靠重叠藏住，半透明的图一重叠就露线，所以先在小画布上实着画好，再整张淡 */
const PAD = [2.2, 1.9, .35];   // 小画布多宽、多高、脚底下留多少，按身高算
/* 从头到尾就这一张，只往大了换：它走近走远时身高每格都变，跟着换就每格重开一次 */
function roomy(pad, W, H) { const c = pad.c; if (c && c.width >= W && c.height >= H) return; if (c) { c.width = Math.max(c.width, W); c.height = Math.max(c.height, H); } else pad.c = pad.make(W, H); pad.x = pad.c.getContext('2d'); }
// 预热和切换帧用相同的采样率。限制的是像素数，宠物身高和落点不变。
function padSize(pad, tall) {
  const limit = Math.min(1300, pad.limit || 1300);
  const k = Math.min(pad.k || 1, limit / (PAD[0] * tall));
  return { k, W: Math.min(limit, Math.ceil(PAD[0] * tall * k)), H: Math.ceil(PAD[1] * tall * k) };
}
/** 先开好：不等到它动起来才开。tall 是最近的时候多高 */
function ready(pad, tall) {
  const { W, H } = padSize(pad, tall);
  if (pad.c && pad.c.width > pad.limit) { pad.c.width = W; pad.c.height = H; }
  roomy(pad, W, H);
}
function through(ctx, pad, tall, alpha, parts, draw) {
  if (alpha >= 1) return draw(ctx);   // 已经是实的，直接画
  const { k, W, H } = padSize(pad, tall);
  roomy(pad, W, H);
  const x = pad.x, w = W / k, h = H / k, y = h - PAD[2] * tall; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H); x.setTransform(k, 0, 0, k, w / 2 * k, y * k); draw(x);
  const a = ctx.globalAlpha; /* 只贴有东西的那一块，空的地方不费劲 */
  let l = w, t = h, rt = 0, b = 0; parts.forEach(q => { const p = (Math.abs(q.a) * (q.x1 - q.x0) + Math.abs(q.c) * (q.y1 - q.y0)) / 2, u = (Math.abs(q.b) * (q.x1 - q.x0) + Math.abs(q.d) * (q.y1 - q.y0)) / 2; l = Math.min(l, w / 2 + (q.X - p) * tall); rt = Math.max(rt, w / 2 + (q.X + p) * tall); t = Math.min(t, y - (q.Y + u) * tall); b = Math.max(b, y - (q.Y - u) * tall); });
  const X = Math.max(0, Math.floor((l - 2) * k)), Y = Math.max(0, Math.floor((t - 2) * k)), cw = Math.min(W, Math.ceil((rt + 2) * k)) - X, ch = Math.min(H, Math.ceil((b + 2) * k)) - Y; if (!(cw > 0 && ch > 0)) return;
  ctx.globalAlpha = a * alpha; ctx.drawImage(pad.c, X, Y, cw, ch, X / k - w / 2, Y / k - y, cw / k, ch / k); ctx.globalAlpha = a;
}
function paint(ctx, st, sheets, rect, opts) {
  const o = opts || {}, im = st && st.name && sheets.get(st.name); if (!im || !(rect.tall > 0)) return false;
  const s = rect.tall / BODY, hop = o.hop || 0, q = clamp(+o.squash || 0, -.4, .35), k = Array.isArray(o.squash) ? o.squash : [1 - q * .7, 1 + q];
  ctx.save(); if (o.alpha != null) ctx.globalAlpha *= o.alpha; if (st.alpha != null) ctx.globalAlpha *= st.alpha;
  if (o.shadow) shade(ctx, rect, hop, o.shadow);
  const base = ctx.globalAlpha;
  ctx.translate(rect.x, rect.y - hop * rect.tall);
  if (o.swing) { const t = (o.pin || PIN) * rect.tall; ctx.translate(0, -t); ctx.rotate(-o.swing); ctx.translate(0, t); }
  const old = st.prev && st.mix < 1 && sheets.get(st.prev.name), soft = o.soft && (o.soft.dx || o.soft.dy);
  if (o.flip) ctx.scale(-1, 1);
  if ((o.lean || soft) && (!old || o.pad)) {
    const f = warp(o.soft, o.lean, k), cut = (i, l) => split(f, rect.tall, cellOf(i.width / colsOf(l), i.height / rows(l))), parts = cut(im, st), one = (x, i, l, p) => { const w = i.width / colsOf(l), h = i.height / rows(l); lay(x, i, { x: l.frame % colsOf(l) * w, y: Math.floor(l.frame / colsOf(l)) * h, w, h }, p, rect.tall, l.flip, cellOf(w, h)); };
    if (old) { const was = cut(old, st.prev); through(ctx, o.pad, rect.tall, 1 - st.mix * st.mix, was, x => one(x, old, st.prev, was)); through(ctx, o.pad, rect.tall, Math.min(1, st.mix * 1.4), parts, x => one(x, im, st, parts)); } else one(ctx, im, st, parts);
    ctx.restore(); return true;
  }
  if (o.lean) ctx.transform(1, 0, -o.lean, 1, 0, 0); ctx.scale(k[0], k[1]);
  if (old) layer(ctx, old, st.prev, s, 1 - st.mix * st.mix, base);
  layer(ctx, im, st, s, old ? Math.min(1, st.mix * 1.4) : 1, base);
  ctx.restore(); return true;
}
/* 身子的矩形，x 是中线。和原型 petBox 一样：到头顶为止；左右各 w 以内算碰到。size 是这一只的个头（pets.js 的 sizeOf），不给按阿蓬 */
function boxOf(rect, hop, size) { const z = size || { top: .98, half: .53 }, h = rect.tall * z.top, b = rect.y - (hop || 0) * rect.tall; return { x: rect.x, top: b - h, bottom: b, w: rect.tall * (z.half + .02), h }; }
module.exports = { ready, paint, shade, boxOf, CW, CH, FOOT, BODY, PIN };
