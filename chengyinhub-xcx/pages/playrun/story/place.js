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
/** 掷过的那颗已经在前几章里：第几章的第几段。chapters = [{ id, items }]，items 里 k 是段号。不在前几章是 null */
function pastAt(run, chapters, spot) {
  if (!run.mid || run.canRoll === 'mid') return null;
  let hit = null;
  chapters.forEach((c) => {
    const L = c.items || [];
    if (!L.length) return;   // 收起的章，点开再放
    let i = spotAt(spot, L, c.id);
    if (i < 0 && spot && same(spot.ch, c.id)) i = spot.node != null ? L.findIndex((x) => same(x.nodeId, spot.node)) : L.length - 1;   // 记过在这一章，那一段后来改了
    if (i < 0 && !spot) i = midIn(run, L, c.id);
    if (i >= 0) hit = { c: c.id, k: L[i].k, item: L[i] };
  });
  return hit;
}
/** 没掷就进了下一章：骰子跟过来，它前面那句也跟过来 */
function leadOf(run, chapters) {
  for (const c of chapters) { const L = c.items || [], i = midIn(run, L, c.id); if (i >= 0) return L[i].kind === 'text' ? L[i].text : ''; }
  return '';
}
/** 那一块的第几段（afterPara 从 1 数），没写、写多了就是它的最后一段。one(x) 认不认这一段 */
function inBlock(list, p, one) {
  const own = list.filter(one);
  return own.length ? own[Math.min(p.afterPara || own.length, own.length) - 1] : null;
}
/** 骰子长在哪一段后面：这一章的段落里的下标，不在这一章就是 -1 */
function midIn(run, paras, chapterId) {
  const p = run.place;
  if (!p || (p.afterChapter && !same(p.afterChapter, chapterId))) return -1;
  const node = nodeOf(run, p.afterStop);
  const from = node == null ? -1 : paras.findIndex((x) => x.kind === 'stopdone' && same(x.nodeId, node));
  if (p.afterKey && p.afterChapter) return paras.indexOf(inBlock(paras, p, (x) => x.kind === 'text' && x.bk === p.afterKey));
  if (from < 0) return -1;
  // 这一站到下一站之间的正文
  const rest = paras.slice(from + 1), stop = rest.findIndex((x) => x.kind !== 'text' && x.nodeId != null);
  const mine = (stop < 0 ? rest : rest.slice(0, stop)).map((x, i) => ({ x, i: from + 1 + i })).filter((q) => q.x.kind === 'text');
  if (p.afterKey) { const q = inBlock(mine, p, (m) => m.x.bk === p.afterKey); return q ? q.i : -1; }
  const k = die.lineIndex(mine.length, p.afterLine);
  return k < 0 ? from : mine[k].i;   // 这一站后面没有正文：跟在这一站的记号后面
}

const bare = (t) => String(t == null ? '' : t).replace(/\s/g, '');
/** 这一站写过的几句：字用服务器的；本机记着同一句，就带上当时的字号、断行、停顿。inks 见 ink-memory.js */
function saidOf(run, stop, inks) {
  const own = (inks && inks[stop]) || [];
  return run.echo.filter((e) => e.stop === stop).map((e, i) => {
    const is = (q) => !!q && bare(q.text) === bare(e.text), q = is(own[i]) ? own[i] : own.find(is);
    return q ? { ...e, fs: q.fs, lines: q.lines, dwell: q.dwell, after: e.after && e.after.length ? e.after : q.after } : e;
  });
}
/** 结局用的：每一站最后写的那一句。本机没有的站不列 */
function inksOf(run, inks) {
  const o = {};
  Object.keys(inks).forEach((n) => { const q = saidOf(run, +n, inks).pop(); if (q && q.lines) o[n] = { text: q.text, fs: q.fs, lines: q.lines, dwell: q.dwell }; });
  return o;
}

/** 圆记号：错过几次、是不是一次答对。服务器没给就是 null，画素圆，不推算。
    misses 先认 answers[i].misses、side.misses，没有再认合同里的总表 run.misses（键是站号，支线是 "0"） */
function markOf(run, one, stop) {
  const n = one && typeof one.misses === 'number' ? one.misses : (run.misses || {})[stop];
  const first = !!run.misses && typeof n !== 'number' && !!one && (stop === 0 ? !!one.done : one.payload != null);   // 合同第 2 节：答过、又不在 misses 里 = 一次答对；拍照这类没有对错的 payload 是空的
  return { misses: typeof n === 'number' ? n : first ? 0 : null, clean: one && typeof one.clean === 'boolean' ? one.clean : first ? true : null };
}

const ASK = ['qa', 'hangman', 'pricePair', 'sort', 'match', 'classify', 'estimate'];   // 有对错的几种，同后端 DiceRunStory 的 SEGMENTS；剧情、拍照、手记没有
/** 这条路上有几站是有对错的题。node 是故事页的那一份：vm 1 文字、3 选项，其余看玩法配置 */
const asksOf = (nodes) => (nodes || []).filter(({ vm, advancedConfig: c }) => vm === 1 || vm === 3 || (!!c && ASK.some((k) => c[k] && c[k].enabled && !(k === 'qa' && c.qa.mode === 'shot')))).length;

/** 记号画的是这一整局（网页 dot.js:7）：一共错了几次缺几个口，一次答对的占全部有题的站几成画多长的弧。
    服务器没给的站不算答对，一站都没给就是 null，画素圆。剧情选择没有对错，也不算 */
function marksOf(run, asks) {
  const each = run.answers.filter((a) => a.kind !== 'story').map((a) => markOf(run, a, a.stop)), side = run.side ? markOf(run, run.side, 0) : {};
  const known = (run.misses ? Object.values(run.misses) : each.concat(side).map((m) => m.misses)).filter((n) => typeof n === 'number'), done = each.filter((m) => m.clean !== null || typeof m.misses === 'number');
  return { misses: known.length || run.misses ? known.reduce((n, m) => n + m, 0) : null, clean: done.length ? done.filter((m) => m.clean).length / Math.max(asks || 0, done.length) : null };
}

/** 这一站写过的几句。服务器那份还没到的先用本机的 */
function wroteOf(run, nodeId, inks) {
  const a = run.answers.find((x) => same(x.nodeId, nodeId)), stop = a ? a.stop : run.road && same(run.road.nodeId, nodeId) ? run.road.now : 0;
  const sent = stop ? saidOf(run, stop, inks) : [];
  return sent.length ? sent : (stop && inks && inks[stop]) || [];
}
/** 最后写的那句后面接的结局：标题、正文，一行一段。故事把它当正文铺在那一行下面，以前存在本机的也走这里 */
const endOf = (run, nodeId, inks) => (wroteOf(run, nodeId, inks).slice(-1)[0] || {}).after || [];

/** 做完的那一站：玩家当时选的、写的、圈的。写过的话以服务器为准，它那份还没到的先用本机的 */
function echoOf(run, item, inks, asks) {
  const said = wroteOf(run, item.nodeId, inks), base = { station: item.name, ...marksOf(run, asks) };
  if (said.length) return { ...base, kind: 'said', said: said.map((q, i) => (i < said.length - 1 ? q : { ...q, after: [] })) };   // 最后那句接的结局，正文行里有（endOf），这里不再出；走到一半的几步留着
  if (item.mineImg) return { ...base, kind: 'image', img: item.mineImg };
  return { ...base, kind: 'text', answer: item.mine || (item.same ? item.result : '') };
}

function sideOf(run, state, inks, asks) {
  const s = run.side;
  if (!s) return null;
  return { title: s.title, lines: s.lines, gift: s.gift, state: s.done ? 'done' : state || 'idle', said: saidOf(run, 0, inks), ...marksOf(run, asks) };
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

module.exports = { asksOf, nodeOf, midAt, pastAt, leadOf, echoOf, endOf, sideOf, inksOf, due, resumeAt };
