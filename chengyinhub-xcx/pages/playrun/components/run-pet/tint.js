/* 压暗和描边，照原型 win.js 的 PET_FS：光从右下来，右下亮、左上暗，边上一道亮线。
   tint(ctx, { cv, w, h, k, x, y, tall }, { dark, rim, color }, make)
   cv 是 ctx 的画布，上面此刻只能有宠物；w h 是它的 css 大小，k 是清晰度，x y tall 是脚下的点和身高。
   make(宽, 高) 给一张离屏画布，只有描边时用。只改有颜色的地方，不用混合模式。 */
const { CW, CH, FOOT, BODY } = require('./painter.js');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rgba = (c, a) => { const h = /^#(.)(.)(.)$/.test(c) ? c.replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3') : c, n = parseInt(h.slice(1, 7), 16) || 0; return `rgba(${n >> 16},${n >> 8 & 255},${n & 255},${a.toFixed(3)})`; };
let buf = null;
function tint(ctx, r, q, make) {
  const cw = r.tall * CW / BODY, ch = r.tall * CH / BODY, cy = r.y - r.tall * (FOOT - CH / 2) / BODY, W = Math.floor(r.w * r.k), H = Math.floor(r.h * r.k), cv = r.cv; let e = null;
  if (q.rim) {
    if (!buf || buf.width !== W || buf.height !== H) { if (buf) { buf.width = W; buf.height = H; } else buf = make(W, H); }
    e = buf.getContext('2d'); e.globalCompositeOperation = 'source-over'; e.clearRect(0, 0, W, H); e.drawImage(cv, 0, 0);
    e.globalCompositeOperation = 'source-in'; e.fillStyle = q.color; e.fillRect(0, 0, W, H);
    e.globalCompositeOperation = 'destination-out'; e.drawImage(cv, -cw * .0154 * r.k, -ch * .0132 * r.k); e.globalCompositeOperation = 'source-over';
  }
  const line = () => ctx.createLinearGradient(r.x - .42 * cw, cy - .36 * ch, r.x + .42 * cw, cy + .36 * ch), d = line(), l = line();
  for (let i = 0; i <= 4; i++) { const u = clamp(.05 + i / 4, 0, 1); d.addColorStop(i / 4, `rgba(0,0,0,${(q.dark * (1 - clamp(q.rim * u, 0, 1))).toFixed(3)})`); l.addColorStop(i / 4, rgba(q.color, q.rim * u * .22)); }
  ctx.save(); ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = d; ctx.fillRect(0, 0, r.w, r.h);
  if (e) { ctx.fillStyle = l; ctx.fillRect(0, 0, r.w, r.h); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = Math.min(1, q.rim * .9); ctx.drawImage(buf, 0, 0, r.w, r.h); }
  ctx.restore();
}
module.exports = { tint, free() { if (buf) { buf.width = buf.height = 1; buf = null; } } };
