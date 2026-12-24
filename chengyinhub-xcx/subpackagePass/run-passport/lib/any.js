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

// 只写走完的那几站给的。服务器给的是一句话：「到店券:X · 勋章:Y · 探索值 10」，或者作者写的那句。勋章在徽章那边，探索值不是东西
function rewardsOf(report, done) {
  const mine = new Set(done.map((n) => String(n.nodeId))), out = [];
  list(((report || {}).rewards || {}).nodes).forEach((q) => {
    if (!mine.has(String(q.nodeId)) || q.status === 'none') return;
    text(q.reward).split(' · ').forEach((s) => { const m = /^到店券[:：]?(.*)$/.exec(s); if (m) out.push({ name: m[1] || '到店券', kind: 'coupon', taken: q.status === 'claimed' }); else if (s && !/^(勋章[:：]|纪念勋章$|探索值 )/.test(s)) out.push({ name: s, kind: 'item', taken: q.status === 'claimed' }); });
  });
  return out;
}

// 开了掷骰、走到一半：还剩多少。没开掷骰没有这几项
const lifeOf = ({ stat }) => (stat ? { hp: stat.hp, stamina: stat.sta, luck: stat.luck } : {});

/* data 故事页的 data；id 这一局的号；ending 结局那句；report 战报（读不到是 null）；badges 真拿到的徽章 [{name, img}]；
   minutes score best 没读到就不给；run 开了掷骰时这一局的状态；half 走到一半。一站都没走过是 null */
function tripOf(data, { id, ending, report, badges, minutes, score, best, run, half } = {}) {
  const free = Number(data.mode) === 2, done = list(data.nodes).filter((n) => n.done);
  if (!done.length) return null;
  const over = !half, last = Math.max(...done.map((n) => Number(n.doneAt) || 0)), r = report || {}, d = run || {};
  const day = dayOf((over && (r.completedAt || r.endedAt)) || last), play = playOf(data, over ? ending || r.endingQuote : '');
  const state = { enabled: true, sessionId: text(id), card: { serial: '', completedAt: day }, road: { over }, echo: list(d.echo), start: d.start, mid: d.mid, end: d.end };
  const { km } = passport(state, play); // 走过的站连起来的直线，和通关页那个数同一种算法
  const trip = passport(state, { ...play, sum: { km, minutes, score, best, ...lifeOf(d) }, got: { badges: list(badges).map((b) => ({ name: b.name, image: b.img || b.image })), rewards: rewardsOf(report, done) } });
  if (!over) trip.open = true; // 走到一半
  if (free) { trip.total = null; if (trip.sum) trip.sum.total = null; } // 自由探索没有终点，不写「共几站」
  return trip;
}

module.exports = { tripOf, passLook, createWallet, back };
