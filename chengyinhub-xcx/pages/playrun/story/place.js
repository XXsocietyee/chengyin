// 一局状态 → 故事页各处要放什么。纯函数：站号、段落、答案只认服务器给的，对不上就不放，不猜。
const die = require('../components/story-die/model.js');

const same = (a, b) => a != null && b != null && String(a) === String(b);
const nodeOf = (run, stop) => { const a = run.answers.find((x) => x.stop === stop); return a ? a.nodeId : null; };

/** 走过了还没掷，那一段又不在眼前（读进下一章了、重进、作者删了那一段）：放在下一站前面，没有下一站就放章末。不掷它就掷不了结尾，不能没有 */
function midAt(run, paras, chapterId, spot) {
  const at = midIn(run, paras, chapterId), p = run.place;
  if (at < 0 && run.mid && run.canRoll !== 'mid') return spotAt(spot, paras, chapterId);   // 掷过了：留在掷的那个地方
  if (at >= 0 || run.canRoll !== 'mid' || !p || !paras.length) return at;
  const node = nodeOf(run, p.afterStop), here = node != null && paras.some((x) => x.kind === 'stopdone' && same(x.nodeId, node));
  if (here && p.afterChapter && !same(p.afterChapter, chapterId) && !run.road.over) return -1;   // 作者放在下一章开头：读到那里再出
  const i = paras.findIndex((x) => x.kind !== 'text' && x.kind !== 'stopdone' && x.nodeId != null && !x.done);
  return i < 1 ? paras.length - 1 : i - 1;
}
/** 页面记下的那个地方（dice-run.js 的 _diceSpot）现在是第几段，不在这一章是 -1 */
function spotAt(q, paras, chapterId) {
  if (!q || !same(q.ch, chapterId)) return -1;
  if (q.node != null) return paras.findIndex((x) => x.kind === q.kind && same(x.nodeId, q.node));
  let n = q.n;
  return paras.findIndex((x) => x.kind === q.kind && x.bk === q.bk && n-- === 0);
}
/** 骰子长在哪一段后面：这一章的段落里的下标，不在这一章就是 -1 */
function midIn(run, paras, chapterId) {
  const p = run.place;
  if (!p || (p.afterChapter && !same(p.afterChapter, chapterId))) return -1;
  const node = nodeOf(run, p.afterStop);
  const from = node == null ? -1 : paras.findIndex((x) => x.kind === 'stopdone' && same(x.nodeId, node));
  if (p.afterKey && p.afterChapter) return paras.reduce((at, x, i) => (x.kind === 'text' && x.bk === p.afterKey ? i : at), -1);
  if (from < 0) return -1;
  // 这一站到下一站之间的正文
  const rest = paras.slice(from + 1), stop = rest.findIndex((x) => x.kind !== 'text' && x.nodeId != null);
  const mine = (stop < 0 ? rest : rest.slice(0, stop)).map((x, i) => ({ x, i: from + 1 + i })).filter((q) => q.x.kind === 'text');
  if (p.afterKey) return mine.reduce((at, q) => (q.x.bk === p.afterKey ? q.i : at), -1);
  const k = die.lineIndex(mine.length, p.afterLine);
  return k < 0 ? from : mine[k].i;   // 这一站后面没有正文：跟在这一站的记号后面
}

module.exports = { nodeOf, midAt, echoOf, sideOf, inksOf, due, resumeAt };
