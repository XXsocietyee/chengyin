'use strict';
/* 没开掷骰的城市路线、自由探索、以前走完的场次：把故事页手上的东西整理成护照要的那一份（model.js 的 passport()，字段一个不差）。
   故事页点到才取：require.async('…/lib/any.js')，取到了护照的分包也就下好了。
   只收故事页自己已经读到的：/api/play/nodes（站、图、时刻、章、封面）、/api/play/theme/state（背包、线索）、
   /api/play/player-journey/report（完成时刻、用时、各站给的东西领没领）、/api/play/journey/ending（结局那句）。都是本人这一局的。
   没开掷骰的没有骰子、HP、体力、幸运、编号，不拿别的顶上。开了掷骰、还没走完的也用这一份（model.js 的 passport() 只认走完的）。答案、没解开的线索不收。 */
const { passport } = require('./model.js');
const { createWallet, back } = require('./wallet.js');
const { passLook } = require('./any-look.js');

const list = (v) => (Array.isArray(v) ? v.filter(Boolean) : []);
const text = (v) => (v == null ? '' : String(v).trim());
const one = (v) => text(v).split(',')[0].trim();

// 哪天走完的，照中国时间写。战报给的是「2026-12-23 14:05:00」或毫秒数；没有就用最后一站的时刻
function dayOf(v) {
  const n = Number(v);
  if (n > 0) return new Date(n + 288e5).toISOString().slice(0, 10);
  const m = /^\d{4}-\d{2}-\d{2}/.exec(text(v));
  return m ? m[0] : '';
}

function clueText(c) {
  return [text(c.content || c.text), ...list(c.blocks).map((b) => text(b.content || b.text))].filter(Boolean).join('\n') || text(c.name);
}

function playOf(d, ending) {
  const covers = {}, bag = d.themeBag || {};
  list(d.chapterCards).concat(d.chapter || []).forEach((c) => { if (c && c.id != null && one(c.cover)) covers[c.id] = one(c.cover); });
  return {
    topicName: text(d.topicName), cover: one(d.topicCover), ending: text(ending),
    nodes: list(d.nodes).map((n) => ({ name: n.name, latitude: n.lat, longitude: n.lng, done: n.done, doneAt: n.doneAt, picUrl: one(n.picUrl), imgUrl: one(n.imgUrl), chapterImg: covers[n.chapterId] || '' })),
    bag: { items: list(bag.items).map((i) => ({ id: `${i.id}`, name: text(i.name), image: i.image || i.art || '' })), clues: list(bag.clues).map(clueText).filter(Boolean) },
  };
}

// 服务器以后会补的几样，字段名照字条写。读到就带上，读不到没有这个键
function moreOf(report) {
  const r = report || {}, { steps } = r.sum || {}, { badgeTotal, cards } = r.got || {};
  return { sum: steps == null ? {} : { steps }, got: { ...(badgeTotal == null ? {} : { badgeTotal }), ...(list(cards).length ? { cards } : {}) }, items: list(r.items).filter((q) => q.missed).map((q) => ({ id: q.id, missed: true })) };
}

/* data 故事页的 data；id 这一局的号；ending 结局那句；report 战报（读不到是 null）；sum、got 是 pages/play/utils/dice-book.js 算的，公里数只有 sum.km 这一个来源；
   run 开了掷骰时这一局的状态；half 走到一半。一站都没走过是 null */
function tripOf(data, { id, ending, report, sum, got, run, half } = {}) {
  const free = Number(data.mode) === 2, done = list(data.nodes).filter((n) => n.done);
  if (!done.length) return null;
  const over = !half, last = Math.max(...done.map((n) => Number(n.doneAt) || 0)), r = report || {}, d = run || {}, more = moreOf(report);
  const day = dayOf((over && (r.completedAt || r.endedAt)) || last), play = playOf(data, over ? ending || r.endingQuote : '');
  play.bag.items = play.bag.items.concat(more.items);
  const trip = passport({ enabled: true, sessionId: text(id), card: { serial: '', completedAt: day }, road: { over }, echo: list(d.echo), start: d.start, mid: d.mid, end: d.end },
    { ...play, open: !over, sum: { ...sum, ...more.sum }, got: { ...got, ...more.got } });
  if (free) { trip.total = null; if (trip.sum) trip.sum.total = null; } // 自由探索没有终点，不写「共几站」
  return trip;
}

module.exports = { tripOf, passLook, createWallet, back };
