/* 镜头。把 run-pet/space.js 的「位置」换成地面上的长度，纹理、影子、脚印都用这一份，才不会各站各的。
   眼睛离地 EYE；d 是离眼睛多远；屏幕 y = 地平线 + EYE·f / d，x = 正中 + 横向·f / d。这和 space.js 里身高随 near 等比变化是同一件事。
   地上的点用 {X, s}：X 横向，s 沿路往前走了多远；镜头在 cam.s，所以 d = s - cam.s。 */
const EYE = 9.6;
const focal = h => 603 * Math.max(.72, h / 844);
const dOfY = (v, y) => EYE * focal(v.h) / Math.max(.5, y - v.hor);
const yOfD = (v, d) => v.hor + EYE * focal(v.h) / Math.max(.5, d);
const dOfNear = (v, near) => EYE * focal(v.h) / Math.max(.5, (v.foot - v.hor) * Math.max(.04, near));
const nearOfD = (v, d) => EYE * focal(v.h) / d / (v.foot - v.hor);
const pxAt = (v, d) => focal(v.h) / Math.max(.5, d);
const toLand = (v, p) => { const d = dOfNear(v, p.near); return { X: p.x * v.w / 2 / pxAt(v, d), d }; };
const toPos = (v, q) => ({ x: q.X * pxAt(v, q.d) / (v.w / 2), near: nearOfD(v, q.d) });
const mixView = (a, b, k) => { const o = {}; Object.keys(b).forEach(i => { o[i] = a[i] + (b[i] - a[i]) * k; }); return o; };
module.exports = { EYE, focal, dOfY, yOfD, dOfNear, nearOfD, pxAt, toLand, toPos, mixView };
