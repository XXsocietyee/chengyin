/* 地面上的位置 ↔ 屏幕。纯函数，宠物、骰子、地面、东西都用同一份，才不会各站各的。
   x：-1 左边缘，0 正中，1 右边缘（按组件宽算）。
   near：0 在地平线，1 在最近处。脚的高度和身子的大小都由它定，可以是任意小数，可以每帧变。
   v：{w, h, hor, foot, tall} 组件宽、高、地平线 y、near=1 时脚的 y、near=1 时身高，单位都是 css px。
   组件铺满整屏。身高跟着屏高缩放（原型 clamp(h/844, .62, 1.05)）。竖向换算照原型 play3d.js：y = 200 + (h - 350) × r。 */
const VIEW = {
  duel: { hor: .10, foot: .96, tall: 530 },   // 掷骰。宠物站在 r=.40 时身高约 186
  free: { hor: .20, foot: .99, tall: 232 }, arrive: { hor: .20, foot: .99, tall: 186 }
};
const rowY = (h, r) => 200 + (h - 350) * r;
function view(name, w, h) { const o = VIEW[name] || VIEW.free; return { w, h, hor: rowY(h, o.hor), foot: rowY(h, o.foot), tall: o.tall * Math.max(.62, Math.min(1.05, h / 844)) }; }
function toScreen(v, p) { const k = Math.max(.04, Math.min(1.2, p.near)), y = v.hor + (v.foot - v.hor) * k; return { x: v.w / 2 * (1 + p.x), y, k, tall: v.tall * k }; }
function toGround(v, x, y) { return { x: x / (v.w / 2) - 1, near: Math.max(.04, (y - v.hor) / (v.foot - v.hor)) }; }
/* 往哪边走用哪一组图。dx 右为正，dn 走近为正（两者都用地面上的距离）。返回 {act, flip} */
function heading(dx, dn) {
  const a = Math.abs(Math.atan2(dx, -dn)) * 57.29578, r = dx > 0;
  const act = a < 24 ? 'walkb' : a < 66 ? 'walkq' : a < 112 ? 'walks' : a < 154 ? (r ? 'walkr' : 'walk') : 'walkf';
  return { act, flip: r && (act === 'walks' || act === 'walkq') };
}
module.exports = { VIEW, view, toScreen, toGround, heading };
