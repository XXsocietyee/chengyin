// 一局状态 → 故事页各处要放什么。纯函数：站号、段落、答案只认服务器给的，对不上就不放，不猜。
const die = require('../components/story-die/model.js');

const same = (a, b) => a != null && b != null && String(a) === String(b);
const nodeOf = (run, stop) => { const a = run.answers.find((x) => x.stop === stop); return a ? a.nodeId : null; };

/** 骰子长在哪一段后面：这一章的段落里的下标，不在这一章就是 -1 */
function midAt(run, paras, chapterId) {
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

/** 做完的那一站：玩家当时选的、写的、圈的 */
function echoOf(run, item) {
  const a = run.answers.find((x) => same(x.nodeId, item.nodeId));
  const said = a ? run.echo.filter((e) => e.stop === a.stop) : [];
  if (said.length) return { station: item.name, kind: 'said', said };
  if (item.mineImg) return { station: item.name, kind: 'image', img: item.mineImg };
  return { station: item.name, kind: 'text', answer: item.mine || (item.same ? item.result : '') };
}

function sideOf(run, state) {
  const s = run.side;
  if (!s) return null;
  return { title: s.title, lines: s.lines, gift: s.gift, state: s.done ? 'done' : state || 'idle', said: run.echo.filter((e) => e.stop === 0) };
}

/** 现在该自己打开哪一场：开局、分点、正问要不要重掷、归零。'' = 让玩家继续读 */
function due(run) {
  if (!run || !run.enabled) return '';
  if (run.phase === 'START' || run.phase === 'POINTS') return 'first';
  if (run.phase === 'ASK') return run.end && !run.end.final ? 'end' : 'mid';
  return run.zero.length && !(run.place.noBall || []).includes(run.road.now) ? 'heal' : '';
}

/** 「接着上次」：没有没走完的局就是 null */
const resumeAt = (run) => (run && run.enabled && run.sessionId != null && (!run.road.over || run.phase !== 'DONE')
  ? { nodeId: run.road.nodeId, chapterId: run.road.chapterId, over: run.road.over } : null);

module.exports = { nodeOf, midAt, echoOf, sideOf, due, resumeAt };
