/* 地面上的位置 ↔ 屏幕。纯函数，宠物、骰子、地面、东西都用同一份，才不会各站各的。
   x：-1 左边缘，0 正中，1 右边缘（按组件宽算）。
   near：0 在地平线，1 在最近处。脚的高度和身子的大小都由它定，可以是任意小数，可以每帧变。最多算到 1.2；带上 max 就算到 max（从镜头底下过的那一下）。
   v：{w, h, hor, foot, tall} 组件宽、高、地平线 y、near=1 时脚的 y、near=1 时身高，单位都是 css px。
   组件铺满整屏。身高跟着屏高缩放（原型 clamp(h/844, .62, 1.05)）。竖向换算照原型 play3d.js：y = 200 + (h - 350) × r。 */
const VIEW = {
  duel: { hor: .10, foot: .96, tall: 530 },   // 掷骰。宠物站在 r=.40 时身高约 186
  free: { hor: .20, foot: .99, tall: 232 }, arrive: { hor: .20, foot: .99, tall: 186 },   // 这两样只管多大，脚站在哪看 stand()
  play: { hor: .10, foot: .96, tall: 170 },    // 小游戏。写成 play:3.4 就是这个玩法里宠物有 3.4 那么高（原型的 g.pu，地面长度），不跟屏高缩
  playend: { hor: .10, foot: .96, tall: 170 }     // 小游戏玩完那一屏，写法同 play
};
const rowY = (h, r) => 200 + (h - 350) * r;
const EYE = 9.6;   // 眼睛离地多高，和 run-ground/lens.js 一份
/* 宠物模式的路上、到站：底下有两行问话、球和饼干（到站还有「回到故事」），一共高 LOW（index.wxss），脚站在它们上面，near 是站的那一处。
   优先用原型的地平线和脚位；窄屏给托盘留出位置。 */
const LOW = { free: 184, arrive: 244 }, STAND = { free: .99, arrive: 1.02 }, SAFE = 34;
function stand(k, w, h, scene) {
  const o = VIEW[k], low = h - LOW[k] - (h >= 700 ? SAFE : 0);
  if (!scene) {
    const hor = Math.min(rowY(h, .10), low - 140), span = (low - hor) / STAND[k];
    return { w, h, hor, foot: hor + span, tall: o.tall * Math.max(.62, Math.min(1.05, h / 844)) * span / ((o.foot - o.hor) * (h - 350)) };
  }
  const hor = Math.min(rowY(h, o.hor), low - 140), foot = Math.min(rowY(h, o.foot), low);
  return { w, h, hor, foot: hor + (foot - hor) / STAND[k], tall: o.tall * Math.max(.62, Math.min(1.05, h / 844)) / STAND[k] };
}
function view(name, w, h, scene) {
  if (name === 'chat') return { w, h, hor: rowY(h, .44), foot: rowY(h, .99), tall: 232 };
  if (LOW[name]) return stand(name, w, h, scene);
  const [k, pu] = String(name || '').split(':'), o = VIEW[k] || VIEW.free, hor = rowY(h, o.hor), foot = k === 'play' ? Math.max(rowY(h, o.foot), hor + 424.84 * Math.max(.72, h / 844)) : rowY(h, o.foot);   // 小游戏里 near=1 总是离眼睛 13.6 格。矮屏按行算会远到 22 格，走近一点就超过 1.15
  return { w, h, hor, foot, tall: pu > 0 ? pu * (foot - hor) / EYE : o.tall * Math.max(.62, Math.min(1.05, h / 844)) };
}
function toScreen(v, p) { const k = Math.max(.04, Math.min(p.max || 1.2, p.near)), y = v.hor + (v.foot - v.hor) * k; return { x: v.w / 2 * (1 + p.x), y, k, tall: v.tall * k }; }
function toGround(v, x, y) { return { x: x / (v.w / 2) - 1, near: Math.max(.04, (y - v.hor) / (v.foot - v.hor)) }; }
/* 往哪边走用哪一组图。dx 右为正，dn 走近为正（两者都用地面上的距离）。返回 {act, flip} */
function heading(dx, dn) {
  const a = Math.abs(Math.atan2(dx, -dn)) * 57.29578, r = dx > 0;
  const act = a < 24 ? 'walkb' : a < 66 ? 'walkq' : a < 112 ? 'walks' : a < 154 ? (r ? 'walkr' : 'walk') : 'walkf';
  return { act, flip: r && (act === 'walks' || act === 'walkq') };
}
module.exports = { VIEW, view, toScreen, toGround, heading };
