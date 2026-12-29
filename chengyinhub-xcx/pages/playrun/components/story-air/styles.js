'use strict';
// 一个选择器只留一个绑定。组件已拆或刚换完天气，迟到的回执只清自己的编号。
function bind(c, sel, up) {
  const all = c._weatherStyles || (c._weatherStyles = new Map());
  if (all.has(sel)) all.get(sel)();
  let id;
  const clear = () => {
    if (!c.clearAnimatedStyle) return;
    try { c.clearAnimatedStyle(sel, id == null ? [] : [id], () => {}); } catch (_) { /* 节点已卸载 */ }
  };
  all.set(sel, clear);
  c.applyAnimatedStyle(sel, up, {}, res => {
    id = res && res.styleId;
    if (id != null && all.get(sel) !== clear) clear();
  });
}

function free(c) {
  const all = c._weatherStyles;
  if (!all) return;
  all.forEach(clear => clear());
  all.clear();
}
module.exports = { bind, free };
