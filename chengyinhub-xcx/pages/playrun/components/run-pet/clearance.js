'use strict';
// 角落画布按 104 / 150 显示，头顶的收起按钮也算在内；气泡最多四行。
function clearance(rows, w, h, top, { tucked, line, bubbleHigh }, scale = 1, { cheer, map, folding, inset, compact } = {}, words = []) {
  const left = tucked ? w - 56 : line ? 0 : w - 122;
  // 欢呼先让出最大起跳幅度，长气泡仍按实际高度算。
  const high = compact ? 108 : tucked ? 108 : Math.max(158 + (cheer ? 34 : 0), line ? (bubbleHigh || 174) + 8 : 0);
  const visible = (rows || []).flat().concat(words).filter(r => r && r.right > left && r.left < w &&
    r.bottom > top && r.top < h && r.width > 0 && r.height > 0);
  // 两个选项之间也不放宠物，整组选项共用最上面的边。
  for (const group of [rows?.[1], rows?.[2]]) {
    const options = visible.filter(r => group?.includes(r));
    if (options.length > 1) visible.push({ top: Math.min(...options.map(r => r.top)), bottom: Math.max(...options.map(r => r.bottom)) });
  }
  // Skyline 刚挂下一站时按钮可能还量不到，或仍在随上张卡上移。
  // 先让出底部交叠区和一整颗按钮，收高结束后再贴合实测上沿。
  const buttons = rows?.[0];
  const pending = cheer && map && (!buttons?.some(r => r && r.width > 0 && r.height > 0) ||
    folding && buttons.some(r => r && r.bottom > h - high));
  let foot = pending ? h - high - Math.max(44, 96.15 * w / 750) - 10 : h;
  // 角宠站位离底 22px，缩放后的热区向下取整留 21px，其余与正文一起让。
  if (inset > 21) foot = Math.min(foot, h - inset + 21);
  for (const r of visible.sort((a, b) => b.top - a.top)) {
    if (r.bottom > foot - high && r.top < foot) foot = Math.min(foot, r.top - 10);
  }
  if (compact) {
    if (foot - high < top) return 'visibility:hidden;pointer-events:none';
    return 'transform-origin:100% 100%;transform:translateY(' + Math.floor(foot - h) + 'px) scale(.65)';
  }
  if (foot === h) return '';
  return foot - high < top + 44 ? 'visibility:hidden;pointer-events:none' : 'transform:translateY(' + Math.floor((foot - h) / scale) + 'px)';
}

module.exports = clearance;
// 重要按钮和站卡始终避让。正文占满剩余空间时，保留角宠，等正文滚走再显示气泡。
module.exports.place = function place(rows, words, w, h, top, d, scale, opts) {
  const style = clearance(rows, w, h, top, d, scale, opts, words);
  if (words.length && !d.tucked && style.includes('hidden')) {
    const silent = { ...d, line: '' };
    const fit = d.line ? clearance(rows, w, h, top, silent, scale, opts, words) : style;
    // 站卡挤满小屏时，先靠右缩放，仍给收起键留 44px。正文滚走后恢复原尺寸。
    if (fit.includes('hidden') && scale === 1 && !opts?.cheer) {
      const small = clearance(rows, w, h, top, silent, scale, { ...opts, compact: true }, words);
      if (!small.includes('hidden')) return { compact: true, quiet: true, clearance: small };
    }
    return { quiet: true, clearance: fit.includes('hidden') ? clearance(rows, w, h, top, silent, scale, opts) : fit };
  }
  return { quiet: false, clearance: style };
};
