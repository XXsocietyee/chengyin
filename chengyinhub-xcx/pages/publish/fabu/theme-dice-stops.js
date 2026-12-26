'use strict';
// 从编辑器的章节算出 run-rules 要的 stops。纯函数,谁都不引用。
// 站后面的正文:从这一站到下一站为止,可以跨章,含章末结语,不含开场白。和后端 DiceRunRules.placeProblem 同一个范围。
const id = v => (v == null ? '' : String(v));
const isEndCap = block => block.type === 'cap' && block.cap === 'end';
const CAP_END = 'cap-end'; // 存盘时结语那一块的 key,由 pro-editor-story.js 的 CAP_KEYS 写死;单测拿真的存盘函数对过

function blocksOf(chapter) {
  const blocks = (chapter.blocks || []).filter(Boolean);
  // 编辑器把结语从 blocks 里拿出来挂在章上,存盘才还原成最后一块
  return id(chapter._capEnd).trim() ? blocks.concat({ key: CAP_END, type: 'cap', cap: 'end', content: chapter._capEnd }) : blocks;
}
/** 站点块指的是哪一站:编辑器里按 nodeKey,刚读回来还没整理过的按 nodeId、第几个。 */
function nodeOf(chapter, block) {
  const nodes = (chapter.nodes || []).filter(Boolean);
  if (block.nodeKey) return nodes.find(n => id(n._localId) === id(block.nodeKey));
  if (block.nodeId != null) return nodes.find(n => id(n.id) === id(block.nodeId));
  return nodes[block.nodeIndex];
}

// 自由探索按 nodes 拖拽，故事流则按 blocks 还原 nodes。站点与其后正文一起移动，
// 章首和结语留在原位。只移动已有的块，独立商家点仍由故事流按 nodes 的位置插回。
function orderChapter(chapter, nodes = chapter.nodes) {
  const next = Object.assign({}, chapter, { nodes });
  if (!Array.isArray(chapter.blocks) || !nodes || !nodes.length) return next;
  const lead = [], tail = [], groups = new Map();
  let part = lead;
  for (const block of chapter.blocks) {
    if (!block) return next;
    if (isEndCap(block)) part = tail;
    if (block.type === 'node') {
      const node = nodeOf(chapter, block);
      // 缺失或重复的引用留给原故事流校验，不能在此丢块或猜绑定。
      if (!node || !node._localId || groups.has(node._localId)) return next;
      part = [];
      groups.set(node._localId, part);
    }
    part.push(block);
  }
  const blocks = lead.slice();
  nodes.forEach((node, index) => {
    const group = groups.get(node._localId);
    if (!group) return;
    const anchor = Object.assign({}, group[0], { nodeKey: node._localId, _nodeNumber: index + 1 });
    if (anchor.nodeIndex != null) anchor.nodeIndex = index;
    blocks.push(anchor, ...group.slice(1));
    groups.delete(node._localId);
  });
  if (!groups.size) next.blocks = blocks.concat(tail);
  return next;
}

/** ends:分支路线的终点站 id(routeGraph.terminalNodeIds);直线路线不传,最后一站就是终点。 */
function stopsOf(chapters, ends) {
  const list = (chapters || []).filter(Boolean), stops = [], byNode = new Map();
  list.forEach(chapter => (chapter.nodes || []).filter(Boolean).forEach(node => {
    const stop = { name: node.name || '节点 ' + (stops.length + 1), end: false, chapter: id(chapter.id), lines: [] };
    const key = id(node.id || node.clientNodeKey || node._localId);
    stop.end = (ends || []).some(x => id(x) === key);
    byNode.set(node, stop);
    stops.push(stop);
  }));
  if (stops.length && !stops.some(s => s.end)) stops[stops.length - 1].end = true;
  let now = null;
  list.forEach(chapter => blocksOf(chapter).forEach(block => {
    if (block.type === 'node') now = byNode.get(nodeOf(chapter, block)) || now;
    else if (now && (block.type === 'text' || isEndCap(block))) {
      const line = { chapter: id(chapter.id), key: id(block.key), text: id(block.content) }; // 空段落也占一个序号
      if (isEndCap(block)) line.cap = true; // 结语能放,但不占序号
      now.lines.push(line);
    }
  }));
  return stops;
}

module.exports = { stopsOf, orderChapter, CAP_END };
