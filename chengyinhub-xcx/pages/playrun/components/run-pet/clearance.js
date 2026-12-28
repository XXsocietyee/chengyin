'use strict';
// 角落画布按 104 / 150 显示，头顶的收起按钮也算在内；气泡最多四行。
module.exports = function clearance(rows, w, h, top, { tucked, line, bubbleHigh }, scale = 1) {
  const left = tucked ? w - 56 : line ? 0 : w - 122;
  const high = tucked ? 108 : line ? Math.max(158, (bubbleHigh || 174) + 8) : 158;
  const visible = (rows || []).flat().filter(r => r && r.right > left && r.left < w &&
    r.bottom > top && r.top < h && r.width > 0 && r.height > 0);
  // 两个选项之间也不放宠物，整组选项共用最上面的边。
  for (const group of [rows?.[1], rows?.[2]]) {
    const options = visible.filter(r => group?.includes(r));
    if (options.length > 1) visible.push({ top: Math.min(...options.map(r => r.top)), bottom: Math.max(...options.map(r => r.bottom)) });
  }
  let foot = h;
  for (const r of visible.sort((a, b) => b.top - a.top)) {
    if (r.bottom > foot - high && r.top < foot) foot = Math.min(foot, r.top - 10);
  }
  if (foot === h) return '';
  return foot - high < top + 44 ? 'visibility:hidden;pointer-events:none' : 'transform:translateY(' + Math.floor((foot - h) / scale) + 'px)';
};
