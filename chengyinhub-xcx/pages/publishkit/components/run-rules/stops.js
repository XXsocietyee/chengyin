'use strict';
// 从编辑器的章节算出 run-rules 要的 stops。纯函数,谁都不引用。
// 用它的是 pages/publish/fabu,那是另一个分包,不能跨包 require:M0 接线时把这个文件移过去(见 PR #579)。
// 站后面的正文:从这一站到下一站为止,可以跨章,含章末结语,不含开场白。和后端 DiceRunRules.placeProblem 同一个范围、同一种数法。
const id = v => (v == null ? '' : String(v));

function blocksOf(chapter) {
  const blocks = (chapter.blocks || []).filter(Boolean);
  // 编辑器把结语从 blocks 里拿出来挂在章上,存盘才还原成最后一块(pro-editor-story.js)
  return id(chapter._capEnd).trim() ? blocks.concat({ key: 'cap-end', type: 'cap', cap: 'end', content: chapter._capEnd }) : blocks;
}

/** ends:分支路线的终点站 id(routeGraph.terminalNodeIds);直线路线不传,最后一站就是终点。 */
function stopsOf(chapters, ends) {
  const list = (chapters || []).filter(Boolean), stops = [], byBlock = new Map();
  list.forEach(chapter => (chapter.nodes || []).forEach(node => {
    const stop = { name: node.name || '节点 ' + (stops.length + 1), end: false, lines: [] };
    const key = id(node.id || node.clientNodeKey || node._localId);
    stop.end = (ends || []).some(x => id(x) === key);
    if (node._localId) byBlock.set(id(node._localId), stop);
    stops.push(stop);
  }));
  if (stops.length && !stops.some(s => s.end)) stops[stops.length - 1].end = true;
  let now = null;
  list.forEach(chapter => blocksOf(chapter).forEach(block => {
    if (block.type === 'node') now = byBlock.get(id(block.nodeKey)) || now;
    else if (now && (block.type === 'text' || (block.type === 'cap' && block.cap === 'end'))) {
      now.lines.push({ chapter: id(chapter.id), key: id(block.key), text: id(block.content) }); // 空段落也占一个序号
    }
  }));
  return stops;
}

module.exports = { stopsOf };
