'use strict';
// 嵌套弹层取不到页面按钮，沿宿主链向上找。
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

function openCmd(seq, from) {
  const f = from ? [from.left, from.top, from.width, from.height].map((n) => Math.round(n * 10) / 10).join(',') : '';
  return `open|${seq}|${f}`;
}
function closeCmd(seq) { return `close|${seq}`; }

function recordPressOrigin(page, r) {
  if (!page || !r || !(r.width > 0)) return;
  page._pressOrigin = { left: r.left, top: r.top, width: r.width, height: r.height, at: Date.now() };
}

/* 弹层里按下的控件记到栈顶页(原型 LAST_PRESS) */
const pressOriginBehavior = (typeof Behavior === 'function' ? Behavior : (o) => o)({
  methods: { onPressOrigin(r) { const c = ownerChain(null); recordPressOrigin(c[c.length - 1] || this, r); } },
});

module.exports = { FRESH_MS, pressOrigin, openCmd, closeCmd, recordPressOrigin, queryOwner, hostPage, pressOriginBehavior };
