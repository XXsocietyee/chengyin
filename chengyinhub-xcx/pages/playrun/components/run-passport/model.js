// 护照要的数据。只收两份现成的接口：一局状态（core/run-api.js 的 run）和 /api/play/nodes。
// 没有的一律留空，由画面不画那一格，不拿别的顶上。
const { haversine } = require('../../../../utils/geo.js');

const ITEMS = 12; // 清点那一页最多放几件

const text = (v) => (v == null ? '' : String(v).trim());
const list = (v) => (Array.isArray(v) ? v.filter(Boolean) : []);
const last = (a) => a[a.length - 1] || null;

// 站名前面的序号（「3 · 旧书店」）不要
const place = (name) => text(name).replace(/^\d+\s*[·.、\-－—:：]\s*/, '') || text(name);

// 跳过的站也可能标为 done，整本书和路线卡都不计入。
const nodesOf = (play) => list(play && play.nodes).filter((n) => !n.skipped);

// 走过的顺序：按完成时刻；没有时刻的留在作者排的位置
function walked(nodes) {
  const done = nodes.filter((n) => n.done);
  return done.every((n) => Number(n.doneAt) > 0) ? done.slice().sort((a, b) => a.doneAt - b.doneAt) : done;
}

const at = (n) => {
  const p = [Number(n.latitude), Number(n.longitude)];
  return p.every((v) => Number.isFinite(v) && v !== 0) ? p : null;
};

// 走过的站两两之间的直线距离加起来，和通关页那个数同一种算法。有一站没有坐标就不报数。护照自己不用它：公里数只认 play.sum.km，没有就全本都不写；给要自己拼 sum 的那边用
function distance(stops) {
  const p = stops.map(at);
  if (p.length < 2 || p.includes(null)) return '';
  let m = 0;
  for (let i = 1; i < p.length; i += 1) m += haversine(...p[i - 1], ...p[i]);
  return m >= 1e4 ? (m / 1e3).toFixed(0) : (m / 1e3).toFixed(1);
}

// 路线图要的：走过的站，照走的先后，带经纬度；没有的那一站是 null，由画面匀在前后两站之间。all 是这条线所有的站，k 是走过的第几个，没走过 -1
const trail = (play, art) => { const raw = nodesOf(play), done = walked(raw), nodes = play && play.open ? done : raw; return { name: text(play && play.topicName), all: nodes.map((n) => ({ name: place(n.name), k: done.indexOf(n) })), stops: done.map((n) => { const [lat, lng] = at(n) || [null, null]; return { name: place(n.name), pic: n.picUrl || n.imgUrl || '', lat, lng }; }), art: Object.fromEntries(['walkr', 'walkf', 'walkb', 'cheer', 'idle'].map((a) => [a, art(a)])) }; };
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
const dayOf = (v) => { const n = Number(v); if (n > 0) return new Date(n + 288e5).toISOString().slice(0, 10).replace(/-/g, '.'); const m = /^\d{4}-\d{2}-\d{2}/.exec(text(v)); return m ? m[0].replace(/-/g, '.') : ''; }; // 哪天到的
// 一站的图从先到后：玩家拍的、这站的配图、这一章的图、主题封面。前一张取不到就用后一张
const pics = (n, cover) => [[n.picUrl, true], [n.imgUrl], [n.chapterImg], [cover]].map(([url, mine]) => ({ url: text(url), mine: !!mine })).filter((p, i, a) => p.url && a.findIndex((q) => q.url === p.url) === i);

// 故事页给的那几个数：没读到的那一项没有这个键，不写 0。距离和用时都没有就没有这一段
const LESS = ['steps', 'score', 'best', 'hp', 'stamina', 'luck'];
const num = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) || Number(v) < 0 ? null : Number(v));
function sumOf(sum, done, total) {
  const o = {};
  ['km', 'minutes', ...LESS].forEach((k) => { let v = num(sum && sum[k]); if (k === 'km' && v !== null) v = Math.round(v * 10) / 10; // 全本都是这一个数，一位小数
    if (v !== null && (v > 0 || LESS.includes(k))) o[k] = v; });
  if (o.km === undefined && o.minutes === undefined) return null;
  return { ...o, ...(done ? { done, total } : {}) };
}
// 这一局得到的：徽章、卡、奖励。没名字没图的不算，一样都没有是 null
const KIND = ['coupon', 'card', 'item'];
function gotOf(got) {
  const pick = (a) => list(a).map((q) => ({ name: text(q.name), image: text(q.image) })).filter((q) => q.name || q.image), badges = pick(got && got.badges), cards = pick(got && got.cards);
  const rewards = list(got && got.rewards).map((q) => ({ name: text(q.name), kind: KIND.includes(q.kind) ? q.kind : 'item', taken: !!q.taken })).filter((q) => q.name);
  return badges.length + cards.length + rewards.length ? { badges, badgeTotal: num(got.badgeTotal), cards, rewards } : null; // badgeTotal：一共几枚，没给是 null
}

// 先收齐手里的东西。战报只用来数浅印，原编号、图、名字都不带到书里。
function inventory(bag, open, stops) {
  const items = [], missed = new Set(), have = new Set();
  for (const q of list(bag.items)) {
    const id = text(q.id);
    if (q.missed) { if (id) missed.add(id); continue; }
    const name = text(q.name), url = text(q.image);
    if (!name && !url) continue;
    have.add(id);
    items.push({ id: q.id, name, url, ...(q.at && (!open || stops.some((n) => place(n.name) === place(q.at))) ? { at: place(q.at) } : {}) });
  }
  if (!open) {
    for (const v of list(bag.missed)) if (text(v)) missed.add(text(v));
    let n = 0;
    for (const id of missed) {
      if (have.has(id)) continue;
      while (have.has('missed' + n)) n += 1;
      items.push({ id: 'missed' + n++, name: '', url: '', missed: true });
    }
  }
  return items;
}

// 中途只认同一局、同一进度的已到站图。标题只取本局已有的路线名。
function routeCard(card, id, open, done, route) {
  const url = text(card && card.url);
  if (!url) return null;
  if (!open) return { url, title: text(card.title) };
  const scope = card.routeCardScope;
  if (!scope || scope.doneOnly !== true || !done || scope.done !== done ||
      !id || typeof id !== 'string' || !id.trim() || scope.sessionId !== id) return null;
  return { url, title: route, routeCardScope: { doneOnly: true, sessionId: id, done } };
}

// 没走完、没开掷骰都是 null；play.open 真是走到一半的书
function passport(run, play) {
  const open = !!(play && play.open); // 走到一半也有书
  if (!run || (!open && (!run.enabled || !run.card))) return null;
  const id = text(run.sessionId), route = text(play && play.topicName);
  if (play && play.sessionId != null && text(play.sessionId) !== id) return null;
  const nodes = nodesOf(play);
  const stops = walked(nodes);
  const echo = list(run.echo);
  const total = !open && run.road && run.road.over ? stops.length : nodes.length, sum = sumOf(play && play.sum, stops.length, total); // 分支线走完了，没走的那几支不算没到
  const said = last(echo.filter((e) => e.stop !== 0)) || last(echo);
  const ago = Number(last(stops) && last(stops).doneAt), pass = run.card || { completedAt: ago > 0 ? new Date(ago + 288e5).toISOString().slice(0, 10) : '' };
  const [date] = text(pass.completedAt).split(' ');
  const source = (play && play.bag) || {}, bag = source.sessionId == null || text(source.sessionId) === id ? source : {}, cover = text(play && play.cover);
  return {
    id,
    serial: text(pass.serial),
    date: date.replace(/-/g, '.'),
    year: date.slice(2, 4),
    route,
    from: stops.length ? place(stops[0].name) : '',
    to: stops.length > 1 ? place(last(stops).name) : '',
    stops: stops.map((n) => ({ name: place(n.name), time: clockOf(n.doneAt), day: dayOf(n.doneAt), pics: pics(n, cover) })), // 照走的先后，前面一站一面
    done: stops.length,
    total,
    km: sum && sum.km !== undefined ? String(sum.km) : '',
    dice: [run.start, run.mid, run.end].filter(Boolean).map((d) => ({ n: d.n, ok: !!d.ok, crit: !!d.crit })),
    said: !open && said ? text(said.text) : '',
    open,
    ending: open ? '' : whole(play && play.ending),
    items: inventory(bag, open, stops),
    clues: list(bag.clues).filter((c) => typeof c === 'string').map(whole).filter(Boolean),
    photos: open ? [] : stops.filter((n) => n.picUrl).map((n) => ({ url: n.picUrl, mine: true })), // 盖章那一跨页只放玩家拍的，一张没有就印走过的那条线
    got: gotOf(play && play.got),
    sum,
    card: routeCard(play && play.card, id, open, stops.length, route),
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

/* 盖章后面的那几个跨页：得到的（放不下就再开）、数、路线卡。没有的整个不要。清点在它们后面，由书自己画。
   回 [{kind, up: 面, down: 面}]，面 = {kind, side: 'up' | 'down' | 'wide', data}；两面都是 wide 就是一样东西占满整个跨页 */
const TOP = 6, LOW = 4; // 得到的：上半最多几样徽章和卡，下半最多几样奖励
const pair = (kind, up, down) => (up && down ? { kind, up: { kind, side: 'up', data: up }, down: { kind, side: 'down', data: down } } : { kind, up: { kind, side: 'wide', data: up || down }, down: { kind, side: 'wide', data: up || down } });
function gotPages(got) {
  if (!got) return [];
  const all = got.badges.map((q) => [q, 1]).concat(got.cards.map((q) => [q, 0])), { rewards } = got, out = [];
  const half = (a, r) => ({ badges: a.filter((q) => q[1]).map((q) => q[0]), badgeGot: got.badges.length, badgeTotal: got.badgeTotal, cards: a.filter((q) => !q[1]).map((q) => q[0]), rewards: r });
  let i = 0, j = 0;
  while (i < all.length || j < rewards.length) { // 只剩一半有东西，那一半占满，放得下两倍
    const both = i < all.length && j < rewards.length, a = all.slice(i, i + (both ? TOP : 2 * TOP)), r = rewards.slice(j, j + (both ? LOW : 2 * LOW));
    i += a.length; j += r.length; out.push(pair('got', a.length ? half(a, []) : null, r.length ? half([], r) : null));
  }
  return out;
}
const sumPages = (sum) => (sum ? [pair('sum', sum, LESS.some((k) => sum[k] !== undefined) ? sum : null)] : []);
// 没走到的站：只有空章圈，不写站名。一个跨页四个，data.n 这一跨页有几个
const blankPages = (n) => Array.from({ length: Math.ceil(n / 4) }, (_, i) => pair('blank', { n: Math.min(4, n - i * 4) }, null));
const cardPages = (card) => (card ? [pair('card', card, null)] : []);

/* 书 open(o) 要的那几样：{pages, line, items, clues, said, sum, card, tail}。got(url) 回读好的图，还没到、取不到回 null。
   迟到的图用 late(书, got) 补：东西还是原来那几个，只换里头的 image，回换过的是第几个跨页 */
function contents(trip, got = () => null) {
  const best = (a) => { const p = a.find((q) => got(q.url)); return { image: p ? got(p.url) : null, mine: !!(p && p.mine), ...(p && p.mine ? { url: p.url } : {}) }; }; // url：玩家拍的才有，点开看大图用
  const all = trip.stops.map((s) => ({ name: s.name, time: s.time, ...best(s.pics) })), end = last(all);
  const names = all.map((s) => s.name).filter(Boolean), said = trip.open ? '' : trip.ending || whole(trip.said);
  const safe = routeCard(trip.card, trip.id, trip.open, all.length, trip.route), face = safe && got(safe.url);
  const mine = trip.got && { ...trip.got, badges: trip.got.badges.map((q) => ({ name: q.name, image: (q.image && got(q.image)) || null })), cards: trip.got.cards.map((q) => ({ name: q.name, image: (q.image && got(q.image)) || null })) };
  const card = face && (!trip.open || !face.spots || face.spots.length === all.length) ? { image: face, said, title: safe.title } : null;
  // 走到一半：没有盖章那一跨页，它的位置放最近走过的那一站（here），书就翻开在那儿；没走到的排在后面
  const went = trip.open ? spreads(all).concat(blankPages(Math.max(0, (trip.total || 0) - all.length))) : [], at = Math.max(0, trip.open ? spreads(all).length - 1 : 0);
  // 每跨页最多 12 件，均分后最后一批仍用原有的落物动画。
  const items = trip.items.map((q) => {
    const image = (q.url && got(q.url)) || null;
    return { id: q.id, name: q.name || (image || q.missed ? '' : '道具'), image, ...(q.missed ? { missed: true } : {}) };
  });
  const tail = [...went.slice(at + 1), ...gotPages(mine), ...sumPages(trip.sum), ...cardPages(card)];
  const count = Math.ceil(items.length / ITEMS);
  let start = 0;
  for (let i = 1; i < count; i += 1) {
    const next = Math.ceil(items.length * i / count);
    tail.push(pair('bag', { items: items.slice(start, next) }, null));
    start = next;
  }
  return {
    pages: trip.open ? went.slice(0, at) : spreads(all.slice(0, -1)),
    here: trip.open ? went[at] || blankPages(1)[0] : null,
    line: { names: names.length ? names : [trip.route || trip.date || trip.serial].filter(Boolean), image: end && !trip.open ? end.image : null },
    items: items.slice(start),
    clues: trip.clues.slice(),
    said: trip.open || (card && said && (trip.clues.length || trip.dice.length)) ? '' : said, // 清点那页写的；路线卡上已经写了就不再写一遍，除非那一面就只剩它。主题没写结局那句，就用玩家自己写过的那句
    sum: trip.sum || null,
    card,
    tail,
  };
}
// grow：路线卡还能不能插进来。翻过盖章那一页以后就不插了
function late(o, trip, got, grow = true) {
  const now = contents(trip, got), moved = [], n = o.pages.length + 1;
  // 只在盖章页之前插卡。已备的清点页保持原引用，翻过以后也照常补图。
  if (grow && now.card && !o.card) {
    const i = now.tail.findIndex((p) => p.kind === 'card');
    o.tail.splice(i, 0, now.tail[i]); o.card = now.card; o.said = now.said;
  }
  const update = (rows, fresh, k) => {
    rows.forEach((q, j) => {
      if (q.image === fresh[j].image) return;
      Object.assign(q, fresh[j]);
      if (!moved.includes(k)) moved.push(k);
    });
  };
  o.tail.forEach((was, i) => {
    // 清点续页靠末尾对齐，路线图刚到或暂时不可读都不影响物品顺序。
    if (was.kind === 'bag') {
      const page = now.tail[now.tail.length - o.tail.length + i];
      update(was.up.data.items, page.up.data.items, n + i);
    } else if (was.kind === 'got') {
      const p = now.tail[i];
      for (const k of ['up', 'down']) for (const m of ['badges', 'cards']) update(was[k].data[m], p[k].data[m], n + i);
    }
  });
  const all = (b) => b.pages.concat(b.here || []);
  all(o).forEach((p, i) => ['up', 'down'].forEach((k) => (p[k].stops || []).forEach((s, j) => {
    const v = all(now)[i][k].stops[j];
    if (s.image === v.image) return;
    s.image = v.image; s.mine = v.mine; s.url = v.url;
    if (!moved.includes(i)) moved.push(i);
  })));
  o.line.image = now.line.image;
  update(o.items, now.items, n + o.tail.length);
  return moved;
}
// 要取哪些图，先要紧的：封面（谁都能拿它垫）、最后一站、背包、再从离盖章那一页近的往前。each(一串地址, 是不是背包里的)
function wants(trip, each) {
  const urls = (s) => s.pics.map((p) => p.url), back = trip.stops.slice().reverse(), cover = back.length ? last(urls(back[0])) : '';
  if (cover) each([cover]);
  if (back.length) each(urls(back[0]));
  trip.items.forEach((q) => { if (q.url) each([q.url], true); });
  if (trip.got) trip.got.badges.concat(trip.got.cards).forEach((q) => { if (q.image) each([q.image], true); });
  back.slice(1).forEach((s) => { if (s.pics.length) each(urls(s)); });
}

// 平页那一套的每一面，从封面往后：封面单独一张硬的；各站的面，盖章的上下页，得到的、数、路线卡，清点的上下页。books 是每一趟的 contents
const two = (p, trip) => { const kind = p.up.kind ? 'tail' : 'stop'; return [{ kind, trip, page: p.up, top: true }, { kind, trip, page: p.down }]; };
const faces = (trips, books = trips.map((t) => contents(t))) => [null, { kind: 'cover', trip: trips[0] }].concat(...trips.map((trip, i) => {
  const book = books[i];
  return [...book.pages.flatMap((p) => [{ kind: 'stop', trip, page: p.up, top: true }, { kind: 'stop', trip, page: p.down }]), ...(book.here ? two(book.here, trip) : ['up', 'down'].map((kind) => ({ kind, trip, book }))), ...book.tail.flatMap((p) => two(p, trip)), ...['items', 'end'].map((kind) => ({ kind, trip, book }))];
}));

module.exports = { passport, routeCard, kmOf: (play) => distance(walked(nodesOf(play))), trail, load, faces, place, spreads, contents, late, wants };
