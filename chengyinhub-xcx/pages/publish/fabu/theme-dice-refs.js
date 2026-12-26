'use strict';
// 掷骰的表里,站记的是「第几站」,结局记的是按顺序现编的代码(后端 withEndingChapters:ending1、ending2…)。
// 编辑器里站和结局章会加、删、换先后,所以另记一份「这个号当时是哪一站、哪一章」(formData.diceRefs,只在本机),要用的时候照它把号换过来。
//   refs = { stops: {站号: 站的本机编号}, ends: {结局代码: 章的本机编号}, pets: {站的本机编号: 那一站的宠物模式}, todo: 支线的题还有几处没填好 }
// 站或结局删了:号换成一个肯定对不上的(站 999 往下,结局 gone1),表里标出来、发布时拦下;撤销删除,号就换回来。
const GONE = 900, GONE_TOP = 999; // 合同里站号最大 999
const SETS = ['staStops', 'luckStops', 'itemStops', 'safeStops', 'quietStops', 'noBallStops'];

const str = v => (v == null ? '' : String(v));
const lid = x => str(x && (x._localId || x.clientNodeKey || x.id));
const list = v => (Array.isArray(v) ? v.filter(Boolean) : []);
const parse = raw => { try { return JSON.parse(raw || '{}') || {}; } catch (_) { return {}; } };
const isGone = n => Number(n) > GONE;
const nodesOf = chapters => list(chapters).reduce((all, ch) => all.concat(list(ch.nodes)), []);
const endingsIn = chapters => list(chapters).filter(ch => ch.ending);
const numbered = (rows, name) => rows.reduce((map, row, i) => { map[name(i + 1)] = lid(row); return map; }, {});

/** 现在的先后:第几站是谁,第几个结局是哪一章。 */
function current(chapters) {
  return { stops: numbered(nodesOf(chapters), n => n), ends: numbered(endingsIn(chapters), n => 'ending' + n), pets: {} };
}

/** 刚从云端读回来:结局代码照存着的那一份对到章;没写章的老结局,编辑器按先后转成了新的结局章。 */
function loaded(chapters, story) {
  const refs = current(chapters), rows = list((parse(story).ending || {}).endings), free = endingsIn(chapters);
  refs.ends = {};
  const take = (row, i) => { if (i >= 0) refs.ends[str(row.code)] = lid(free.splice(i, 1)[0]); return i >= 0; };
  rows.filter(row => !take(row, row.chapterId == null ? -1 : free.findIndex(ch => str(ch.id) === str(row.chapterId))))
    .forEach(row => take(row, free.length ? 0 : -1));
  return refs;
}

/** 场景自己的剧情里也能有结局,它们不是结局章,代码不会变。 */
function sceneEndings(runtime) {
  return list(parse(runtime).scenes).reduce((all, scene) => all.concat(list(((scene.journeyStory || {}).ending || {}).endings)), []).filter(row => row.code);
}

/** 照现在的先后把号换过来。没变就把原来那个 run 还回去。 */
function align(run, refs, chapters, runtime) {
  const now = current(chapters), was = refs || now;
  const next = { stops: Object.assign({}, now.stops), ends: Object.assign({}, now.ends), pets: {} };
  if (was.todo) next.todo = was.todo;
  const out = JSON.parse(JSON.stringify(run)), wasEnds = was.ends || now.ends;
  const at = {}, moved = {};
  Object.keys(now.stops).forEach(n => { at[now.stops[n]] = Number(n); });
  const used = [run.afterStop].concat(SETS.reduce((all, k) => all.concat(run[k] || []), [])).map(Number);
  let top = GONE_TOP;
  const goneNo = () => { while (used.indexOf(top) >= 0) top -= 1; used.push(top); return top; };
  const stop = raw => {
    const n = Number(raw), who = was.stops[n];
    if (moved[n] == null) moved[n] = who && at[who] ? at[who] : isGone(n) ? n : goneNo();
    if (who && isGone(moved[n])) next.stops[moved[n]] = who;
    return moved[n];
  };
  if (run.afterStop != null) out.afterStop = stop(run.afterStop);
  SETS.forEach(k => { if (Array.isArray(run[k])) out[k] = Array.from(new Set(run[k].map(stop))).sort((a, b) => a - b); });
  // 站删了先收着对应配置，撤销删除再按本机编号放回去
  const pets = Object.assign({}, was.pets), rows = {};
  Object.keys(run.petStops || {}).forEach(n => {
    if (was.stops[n]) pets[was.stops[n]] = run.petStops[n];
    else rows[n] = run.petStops[n]; // 读入时就找不到的站，保留给作者检查
  });
  Object.keys(pets).forEach(who => { if (at[who]) rows[at[who]] = pets[who]; else next.pets[who] = pets[who]; });
  if (run.petStops == null || (typeof run.petStops === 'object' && !Array.isArray(run.petStops))) {
    if (Object.keys(rows).length) out.petStops = rows; else delete out.petStops;
  }

  if (Array.isArray(run.bad)) {
    const code = {}, fixed = sceneEndings(runtime).map(row => str(row.code)), taken = run.bad.map(row => str(row.endingId));
    Object.keys(now.ends).forEach(k => { code[now.ends[k]] = k; });
    out.bad = run.bad.map(row => {
      const old = str(row.endingId), who = wasEnds[old];
      let id = (who && code[who]) || ((/^gone\d+$/.test(old) || (!who && fixed.indexOf(old) >= 0)) && old);
      for (let i = 1; !id; i += 1) if (taken.indexOf('gone' + i) < 0) { id = 'gone' + i; taken.push(id); }
      if (who && !code[who]) next.ends[id] = who;
      return Object.assign({}, row, { endingId: id });
    });
  }
  return { run: JSON.stringify(out) === JSON.stringify(run) ? run : out, refs: next };
}

/** 表里要列的结局:[{code, name}] */
function endingsOf(chapters, refs, runtime) {
  const ends = (refs && refs.ends) || {};
  const rows = endingsIn(chapters).map((ch, i) => ({ code: Object.keys(ends).find(k => ends[k] === lid(ch)) || 'ending' + (i + 1), name: str(ch.name).trim() || '结局 ' + (i + 1) }));
  sceneEndings(runtime).forEach(row => { if (!rows.some(x => x.code === str(row.code))) rows.push({ code: str(row.code), name: str(row.title).trim() || '结局' }); });
  return rows;
}

const bare = v => {
  if (Array.isArray(v)) return v.map(bare);
  if (!v || typeof v !== 'object') return v;
  return Object.keys(v).reduce((out, k) => { if (v[k] !== '') out[k] = bare(v[k]); return out; }, {});
};
/**
 * 送去存的那一份。空着的栏不写:服务端也不存空的,写了,存完核对就对不上。
 * 骰子放的那一段和它前面那一站在同一章时不写章:章号每存一次都换,核对同样对不上;不写章,服务端和玩家那边就在这一站后面找,是同一段。
 * 跨到下一章的要写章,玩家那边靠它才找得到;新章第一次存还没有章号,下次存补上。
 */
function outgoing(run, stops) {
  const out = JSON.parse(JSON.stringify(run)), stop = stops[run.afterStop - 1];
  // 只清理由表单填入的空栏。扩展对象内的空字符串也可能是有意义的值。
  for (const k of ['afterKey', 'afterChapter', 'lead', 'sayStart', 'sayMid', 'sayEnd', 'clue', 'miss', 'petPaper']) {
    if (out[k] === '') delete out[k];
  }
  if (out.side && out.side.question) out.side.question = bare(out.side.question);
  if (!stop || !run.afterKey) return out;
  const line = stop.lines.find(l => l.key === run.afterKey && (!run.afterChapter || !l.chapter || l.chapter === str(run.afterChapter)));
  const chapter = line ? line.chapter : str(run.afterChapter);
  if (!chapter || chapter === stop.chapter) delete out.afterChapter; else out.afterChapter = chapter;
  return out;
}

module.exports = { current, loaded, align, endingsOf, outgoing };
