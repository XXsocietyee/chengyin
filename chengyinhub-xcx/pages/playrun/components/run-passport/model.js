// 护照要的数据。只收两份现成的接口：一局状态（core/run-api.js 的 run）和 /api/play/nodes。
// 没有的一律留空，由画面不画那一格，不拿别的顶上。
const { haversine } = require('../../../../utils/geo.js');

const ITEMS = 12; // 清点那一页最多放几件

const text = (v) => (v == null ? '' : String(v).trim());
const list = (v) => (Array.isArray(v) ? v.filter(Boolean) : []);
const last = (a) => a[a.length - 1] || null;

// 站名前面的序号（「3 · 旧书店」）不要
const place = (name) => text(name).replace(/^\d+\s*[·.、\-－—:：]\s*/, '') || text(name);

// 走过的顺序：按完成时刻；没有时刻的留在作者排的位置
function walked(nodes) {
  const done = nodes.filter((n) => n.done);
  return done.every((n) => Number(n.doneAt) > 0) ? done.slice().sort((a, b) => a.doneAt - b.doneAt) : done;
}

const at = (n) => {
  const p = [Number(n.latitude), Number(n.longitude)];
  return p.every((v) => Number.isFinite(v) && v !== 0) ? p : null;
};

// 走过的站两两之间的直线距离加起来，和通关页那个数同一种算法。有一站没有坐标就不报数
function distance(stops) {
  const p = stops.map(at);
  if (p.length < 2 || p.includes(null)) return '';
  let m = 0;
  for (let i = 1; i < p.length; i += 1) m += haversine(...p[i - 1], ...p[i]);
  return m >= 1e4 ? (m / 1e3).toFixed(0) : (m / 1e3).toFixed(1);
}

// 路线图要的：走过的站，照走的先后，带经纬度；没有的那一站是 null，由画面匀在前后两站之间
const trail = (play, art) => ({ stops: walked(list(play && play.nodes)).map((n) => { const [lat, lng] = at(n) || [null, null]; return { name: place(n.name), pic: n.picUrl || n.imgUrl || '', lat, lng }; }), art: Object.fromEntries(['walkr', 'walkf', 'walkb', 'cheer', 'idle'].map((a) => [a, art(a)])) });
// 纸条、结局那句：好几行接成一段，超过 LONG 个字截在整句，第一句就太长才截字
const LONG = 60;
function whole(v) {
  const s = text(v).split(/\s*\n\s*/).reduce((a, b) => (a && b ? a + (/[。！？!?…；;，,：:、」』”]$/.test(a) ? '' : '。') + b : a || b), ''), c = [...s];
  if (c.length <= LONG) return s;
  const head = c.slice(0, LONG).join(''), m = /^[\s\S]*[。！？!?…][」』”]?/.exec(head);
  return m ? m[0] : `${c.slice(0, LONG - 1).join('').replace(/[，,、；;：:]$/, '')}…`;
}

// 几点到的，照中国时间写。两种写法都认：毫秒数、「2026-12-23 14:05:00」。没有就空着
function clockOf(v) {
  const n = Number(v);
  if (n > 0) return new Date(n + 288e5).toISOString().slice(11, 16);
  const m = /[ T](\d{2}:\d{2})/.exec(text(v));
  return m ? m[1] : '';
}
// 一站的图从先到后：玩家拍的、这站的配图、这一章的图、主题封面。前一张取不到就用后一张
const pics = (n, cover) => [[n.picUrl, true], [n.imgUrl], [n.chapterImg], [cover]].map(([url, mine]) => ({ url: text(url), mine: !!mine })).filter((p, i, a) => p.url && a.findIndex((q) => q.url === p.url) === i);

// 没走完、没开掷骰都是 null
function passport(run, play) {
  if (!run || !run.enabled || !run.card) return null;
  const nodes = list(play && play.nodes);
  const stops = walked(nodes);
  const echo = list(run.echo);
  const said = last(echo.filter((e) => e.stop !== 0)) || last(echo);
  const [date] = text(run.card.completedAt).split(' ');
  const bag = (play && play.bag) || {}, cover = text(play && play.cover);
  return {
    id: text(run.sessionId),
    serial: text(run.card.serial),
    date: date.replace(/-/g, '.'),
    year: date.slice(2, 4),
    route: text(play && play.topicName),
    from: stops.length ? place(stops[0].name) : '',
    to: stops.length > 1 ? place(last(stops).name) : '',
    stops: stops.map((n) => ({ name: place(n.name), time: clockOf(n.doneAt), pics: pics(n, cover) })), // 照走的先后，前面一站一面
    done: stops.length,
    total: run.road && run.road.over ? stops.length : nodes.length, // 分支线走完了，没走的那几支不算没到
    km: distance(stops),
    dice: [run.start, run.mid, run.end].filter(Boolean).map((d) => ({ n: d.n, ok: !!d.ok, crit: !!d.crit })),
    said: said ? text(said.text) : '',
    ending: whole(play && play.ending),
    items: list(bag.items).map((q) => ({ id: q.id, name: text(q.name), url: text(q.image) })).filter((q) => q.name || q.url).slice(0, ITEMS),
    clues: list(bag.clues).filter((c) => typeof c === 'string').map(whole).filter(Boolean),
    photos: stops.filter((n) => n.picUrl).map((n) => ({ url: n.picUrl, mine: true })), // 盖章那一跨页只放玩家拍的，一张没有就印走过的那条线
  };
}

// 票夹里没有现成的一局：自己读。send(url, method, data) 同 createRunApi 的那个，回整个回应体。
// 读不到就抛出去，由打开的那一页说「再试一次」；读到了但没走完是 null
async function load({ send, topicId, activityId }) {
  const q = activityId ? { topicId, activityId } : { topicId };
  const [run, play] = await Promise.all([send('/api/play/check/run/state', 'GET', q), send('/api/play/nodes', 'GET', q)]);
  const bad = [run, play].find((r) => !r || Number(r.code) !== 200);
  if (bad !== undefined) throw bad;
  return passport(run.data, play.data);
}

/* 前面那几个跨页怎么排。stops 是除了最后一站的那 n 站（最后一站在盖章那一跨页）。
   n ≤ 8 一面一站，n 是单数第一站占整跨页；n ≥ 9 一面两站，装不满的那几面放最前、一面一站。回 [{up: 面, down: 面}]，面 = {stops, wide} */
function spreads(stops) {
  const n = stops.length, out = [], list_ = [];
  if (n <= 8) {
    if (n % 2) out.push({ up: { stops: [stops[0]], wide: true }, down: { stops: [stops[0]], wide: true } });
    stops.slice(n % 2).forEach((s) => list_.push([s]));
  } else {
    const one = 4 * Math.ceil(n / 4) - n;
    for (let i = 0; i < n; i += i < one ? 1 : 2) list_.push(stops.slice(i, i + (i < one ? 1 : 2)));
  }
  for (let i = 0; i < list_.length; i += 2) out.push({ up: { stops: list_[i], wide: false }, down: { stops: list_[i + 1], wide: false } });
  return out;
}

/* 书 open(o) 要的那几样：{pages, line, items, clues, said}。got(url) 回读好的图，还没到、取不到回 null。
   迟到的图用 late(书, got) 补：东西还是原来那几个，只换里头的 image，回换过的是第几个跨页 */
function contents(trip, got = () => null) {
  const best = (a) => { const p = a.find((q) => got(q.url)); return { image: p ? got(p.url) : null, mine: !!(p && p.mine) }; };
  const all = trip.stops.map((s) => ({ name: s.name, time: s.time, ...best(s.pics) })), end = last(all);
  const names = all.map((s) => s.name).filter(Boolean);
  return {
    pages: spreads(all.slice(0, -1)),
    line: { names: names.length ? names : [trip.route || trip.date || trip.serial].filter(Boolean), image: end ? end.image : null },
    items: trip.items.map((q) => ({ id: q.id, name: q.name, image: (q.url && got(q.url)) || null })),
    clues: trip.clues.slice(),
    said: trip.ending || whole(trip.said), // 主题没写结局那句，就用玩家自己写过的那句
  };
}
function late(o, trip, got) {
  const now = contents(trip, got), moved = [];
  o.pages.forEach((p, i) => ['up', 'down'].forEach((k) => p[k].stops.forEach((s, j) => {
    const v = now.pages[i][k].stops[j];
    if (s.image === v.image) return;
    s.image = v.image; s.mine = v.mine;
    if (!moved.includes(i)) moved.push(i);
  })));
  o.line.image = now.line.image;
  o.items.forEach((q, i) => { q.image = now.items[i].image; });
  return moved;
}
// 要取哪些图，先要紧的：封面（谁都能拿它垫）、最后一站、背包、再从离盖章那一页近的往前。each(一串地址, 是不是背包里的)
function wants(trip, each) {
  const urls = (s) => s.pics.map((p) => p.url), back = trip.stops.slice().reverse(), cover = back.length ? last(urls(back[0])) : '';
  if (cover) each([cover]);
  if (back.length) each(urls(back[0]));
  trip.items.forEach((q) => { if (q.url) each([q.url], true); });
  back.slice(1).forEach((s) => { if (s.pics.length) each(urls(s)); });
}

// 平页那一套的每一面，从封面往后：封面单独一张硬的；各站的面，再是盖章的上下页、清点的上下页。books 是每一趟的 contents
const faces = (trips, books = trips.map((t) => contents(t))) => [null, { kind: 'cover', trip: trips[0] }].concat(...trips.map((trip, i) => {
  const book = books[i];
  return [...book.pages.flatMap((p) => [{ kind: 'stop', trip, page: p.up, top: true }, { kind: 'stop', trip, page: p.down }]), ...['up', 'down', 'items', 'end'].map((kind) => ({ kind, trip, book }))];
}));

module.exports = { passport, trail, load, faces, place, spreads, contents, late, wants };
