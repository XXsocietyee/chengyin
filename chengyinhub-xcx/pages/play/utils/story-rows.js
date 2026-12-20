'use strict';
// Skyline WP-A:scroll-view type="list" 回收离屏行,selectAll 只回来一部分 → 行几何按 id(index.wxml:chapter-game-<nodeId> / chapter-block-<i> / st-line-<i>)对回下标;认不出就按顺序(WebView 全量时两者相同)。
// 文档:skyline/migration/best-practice.html(按直接子节点按需渲染)、api/wxml/NodesRef.boundingClientRect.html(结果带 id)
function rowId(line, i, chapterFull) {
  if (!chapterFull) return 'st-line-' + i;
  return line && line.nodeId ? 'chapter-game-' + line.nodeId : 'chapter-block-' + (line && line.i != null ? line.i : i);
}

function alignRows(lines, rects, chapterFull) {
  if (!Array.isArray(rects) || !rects.length || !Array.isArray(lines)) return rects || [];
  const slots = {};
  lines.forEach((ln, i) => { const k = rowId(ln, i, chapterFull); (slots[k] = slots[k] || []).push(i); });
  // 同 id 的几段按文档顺序取上一个之后的第一个
  const out = []; let last = -1;
  for (let n = 0; n < rects.length; n += 1) {
    const r = rects[n], q = r && r.id ? slots[r.id] : null;
    const at = q ? q.findIndex((i) => i > last) : -1;
    if (at < 0) return rects;
    last = q.splice(at, 1)[0];
    out[last] = r;
  }
  return out;
}

module.exports = { alignRows, rowId };
