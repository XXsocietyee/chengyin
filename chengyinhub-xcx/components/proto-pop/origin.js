'use strict';
/* 弹层的起点 = 刚按下的那个控件(原型 spring.js LAST_PRESS)。页面根节点挂 utils/wxs/press.wxs 的委托并带 data-press-origin,
 * 按下时 press.wxs 调页面 onPressOrigin(rect),页面把它记在 this._pressOrigin = { ...rect, at }。
 * 组件开弹层时从宿主页面取;超过 FRESH_MS 的视为与这次打开无关(比如定时弹出的提示),不用。 */
const FRESH_MS = 2000;

function pressOrigin(comp, nowMs) {
  const owner = comp && typeof comp.selectOwnerComponent === 'function' ? comp.selectOwnerComponent() : null;
  const o = owner && owner._pressOrigin;
  const t = typeof nowMs === 'number' ? nowMs : Date.now();
  if (!o || !(o.width > 0) || !(o.height > 0) || !(t - (o.at || 0) < FRESH_MS)) return null;
  return { left: o.left, top: o.top, width: o.width, height: o.height };
}

/* 命令串:'open|序号|l,t,w,h'(没有起点时第三段为空)/ 'close|序号' —— 由 morph.wxs 的 change: 观察执行 */
function openCmd(seq, from) {
  const f = from ? [from.left, from.top, from.width, from.height].map((n) => Math.round(n * 10) / 10).join(',') : '';
  return `open|${seq}|${f}`;
}
function closeCmd(seq) { return `close|${seq}`; }

/* 页面侧一行接线:onPressOrigin(r) { recordPressOrigin(this, r) } */
function recordPressOrigin(page, r) {
  if (!page || !r || !(r.width > 0)) return;
  page._pressOrigin = { left: r.left, top: r.top, width: r.width, height: r.height, at: Date.now() };
}

module.exports = { FRESH_MS, pressOrigin, openCmd, closeCmd, recordPressOrigin };
