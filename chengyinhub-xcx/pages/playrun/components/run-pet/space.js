/* 地面上的位置 ↔ 屏幕。纯函数，阿蓬、骰子、地面、东西都用同一份，才不会各站各的。
   x：-1 左边缘，0 正中，1 右边缘（按脚下那一行的屏幕宽算）。
   near：0 在地平线，1 在最近处。脚的高度和身子的大小都由它定。
   v：{w, h, hor, foot, tall} 组件宽、高、地平线 y、最近处脚的 y、最近处身高，单位都是 css px。 */
const VIEW = {
  duel: { hor: .10, foot: .96, tall: 170 }, free: { hor: .20, foot: .99, tall: 232 }, arrive: { hor: .20, foot: .99, tall: 186 }
};
function view(name, w, h) { const o = VIEW[name] || VIEW.free; return { w, h, hor: h * o.hor, foot: h * o.foot, tall: o.tall }; }
function toScreen(v, p) { const k = Math.max(.04, Math.min(1.2, p.near)), y = v.hor + (v.foot - v.hor) * k; return { x: v.w / 2 * (1 + p.x), y, k, tall: v.tall * k }; }
function toGround(v, x, y) { return { x: x / (v.w / 2) - 1, near: Math.max(.04, (y - v.hor) / (v.foot - v.hor)) }; }
/* 往哪边走用哪一组图。dx 右为正，dn 走近为正（两者都用屏幕像素差）。返回 {act, flip} */
function heading(dx, dn) {
  const a = Math.abs(Math.atan2(dx, -dn)) * 57.29578, r = dx > 0;
  const act = a < 24 ? 'walkb' : a < 66 ? 'walkq' : a < 112 ? 'walks' : a < 154 ? (r ? 'walkr' : 'walk') : 'walkf';
  return { act, flip: r && (act === 'walks' || act === 'walkq') };
}
module.exports = { VIEW, view, toScreen, toGround, heading };
