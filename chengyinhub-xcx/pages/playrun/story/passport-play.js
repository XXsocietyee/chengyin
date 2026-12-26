// 护照每一页要的真东西：站、图、背包、线索、结局那句。都从故事页手上现成的拿，没有的给空，不给 undefined。
// 线索只有已经拿到的字；每站答了什么不在里面。
const { fromRun } = require('../components/story-ending/model.js');

const one = (v) => String(v || '').split(',')[0].trim();
const list = (v) => (Array.isArray(v) ? v.filter(Boolean) : []);
const text = (v) => String(v || '').trim();

function clueText(c) {
  if (c.run) return text(c.name);
  return [c, ...list(c.blocks)].map((b) => text(b.content || b.text)).filter(Boolean).join('\n') || text(c.name);
}

// data 是故事页的 data，run 是这一局，book 是战报里的那一份（没拾到的编号在里头，走完才认）
function playOf(data, run, book) {
  const { nodes, chapterCards, chapter, topicName, topicCover, themeBag, dice } = data;
  const covers = {};
  list(chapterCards).concat(chapter || []).forEach((c) => { if (c && c.id != null && one(c.cover)) covers[c.id] = one(c.cover); });
  const bag = themeBag || {}, missed = run && run.phase === 'DONE' && list((book || {}).missed), end = run && fromRun(run, (dice.page || {}).ending);
  return {
    topicName: text(topicName),
    cover: one(topicCover),
    ending: text(list(end && end.lines).join('\n').split('\n').filter((t) => t.trim()).pop()),
    nodes: list(nodes).map((n) => ({ name: n.name, latitude: n.lat, longitude: n.lng, done: n.done, skipped: !!n.skipped, completionMode: n.completionMode || '', doneAt: n.doneAt, picUrl: one(n.picUrl), imgUrl: one(n.imgUrl), chapterImg: covers[n.chapterId] || '' })),
    bag: {
      items: list(bag.items).map((i) => ({ id: `${i.id}`, name: text(i.name), image: i.image || i.art || '', ...(/^run:/.test(i.id) && i.from ? { at: i.from } : {}) })), // at：在哪一站捡的
      clues: list(bag.clues).filter((c) => !c.photo).map(clueText).filter(Boolean),
      ...(missed && missed.length ? { missed } : {}),
    },
  };
}

module.exports = { playOf };
