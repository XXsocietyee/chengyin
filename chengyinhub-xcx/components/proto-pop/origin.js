'use strict';
/* 弹层的起点 = 刚按下的那个控件(原型 spring.js LAST_PRESS)。页面根节点挂 utils/wxs/press.wxs 的委托并带 data-press-origin,
 * 按下时 press.wxs 调页面 onPressOrigin(rect),页面把它记在 this._pressOrigin = { ...rect, at }。
 * 背包 / 工具单把 proto-sheet 嵌在自己里面,selectOwnerComponent 只到这一层,够不到页面上的按下记录和顶栏按钮。
 * 所以沿宿主链往上找,再看当前页。超过 FRESH_MS 的视为与这次打开无关(比如定时弹出的提示),不用。 */
const FRESH_MS = 2000;

function ownerChain(comp) {
  const seen = [];
  let cur = comp;
  while (cur && seen.indexOf(cur) < 0 && seen.length < 8) {
    seen.push(cur);
    if (typeof cur.selectOwnerComponent !== 'function') break;
    const next = cur.selectOwnerComponent();
    if (!next || next === cur) break;
    cur = next;
  }
  if (typeof getCurrentPages === 'function') {
    try {
      const pages = getCurrentPages();
      const page = pages && pages.length ? pages[pages.length - 1] : null;
      if (page && seen.indexOf(page) < 0) seen.push(page);
    } catch (e) { /* 单测里没有页面栈 */ }
  }
  return seen;
}

function pressOrigin(comp, nowMs) {
  const t = typeof nowMs === 'number' ? nowMs : Date.now();
  const chain = ownerChain(comp);
  for (let i = 0; i < chain.length; i++) {
    const o = chain[i] && chain[i]._pressOrigin;
    if (!o || !(o.width > 0) || !(o.height > 0) || !(t - (o.at || 0) < FRESH_MS)) continue;
    return { left: o.left, top: o.top, width: o.width, height: o.height };
  }
  return null;
}

/* 量页面上的按钮:嵌套组件自己的选择器看不到顶栏。取宿主链上最后一个带 createSelectorQuery 的,跳过弹层自己。 */
function queryOwner(comp) {
  const chain = ownerChain(comp);
  for (let i = chain.length - 1; i >= 0; i--) {
    const o = chain[i];
    if (o && o !== comp && typeof o.createSelectorQuery === 'function') return o;
  }
  return null;
}

/* 背包要写页面上的大字号标记、工具单要调页面上已有的开关。 */
function hostPage(comp) {
  const chain = ownerChain(comp);
  for (let i = chain.length - 1; i >= 0; i--) {
    const o = chain[i];
    if (o && o !== comp && typeof o.setData === 'function') return o;
  }
  return null;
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

/* 弹层里按下的控件记到栈顶页(原型 LAST_PRESS) */
const pressOriginBehavior = (typeof Behavior === 'function' ? Behavior : (o) => o)({
  methods: { onPressOrigin(r) { const c = ownerChain(null); recordPressOrigin(c[c.length - 1] || this, r); } },
});

module.exports = { FRESH_MS, pressOrigin, openCmd, closeCmd, recordPressOrigin, queryOwner, hostPage, pressOriginBehavior };
