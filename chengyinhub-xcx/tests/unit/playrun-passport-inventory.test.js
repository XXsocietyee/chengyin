'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { join } = require('node:path');
const read = (file) => require(join(__dirname, '../../subpackagePass/run-passport', file));
const source = require('../../pages/playrun/components/run-passport/model.js');
const M = read('lib/model.js'), { tripOf } = read('lib/any.js'), { createBook } = read('book.js');
const { onto, noted, sayTail } = read('tail.js'), { createStock } = read('stock.js');
const { measure, fit, FOOT } = read('kit.js'), pick = read('pick.js');
const { wants } = read('pics.js');
const run = { enabled: true, sessionId: 'sample', card: { serial: 'T' } };
const nodes = [{ name: '样例站', done: true }];
const things = (n) => Array.from({ length: n }, (_, i) => ({ id: String(i), name: '物品' + i }));
const rows = (book) => book.tail.filter((p) => p.kind === 'bag').flatMap((p) => p.up.data.items).concat(book.items);
const beat = () => new Promise((ok) => setImmediate(ok));

for (const n of [0, 12, 13, 24, 25, 61, 200]) test('清点 ' + n + ' 件，两个入口顺序一致，平页能往返', () => {
  const bag = { items: [null, { id: 'bad', name: ' ' }, ...things(n)] }, play = { nodes, bag };
  for (const trip of [source.passport(run, play), M.passport(run, play), tripOf({ nodes, themeBag: bag })]) {
    const book = M.contents(trip), all = M.faces([trip]), ids = things(n).map((q) => q.id);
    assert.deepEqual(trip.items.map((q) => q.id), ids);
    assert.deepEqual(rows(book).map((q) => q.id), ids);
    assert.equal(book.tail.length, Math.max(0, Math.ceil(n / 12) - 1));
    assert.ok(book.items.length <= 12 && (!n || book.items.length));
    for (const p of book.tail) assert.ok(p.up.data.items.length >= 2 && p.up.data.items.length <= 12);
    const flat = createBook(all.length, 1);
    for (let i = 0; i <= book.tail.length; i += 1) assert.ok(flat.jump(1));
    assert.equal(all[flat.view().down].kind, 'end');
    assert.equal(flat.jump(1), false);
    for (let i = 0; i <= book.tail.length; i += 1) assert.ok(flat.jump(-1));
    assert.equal(flat.at, 1);
  }
});

test('未拾取只留匿名浅印，和实物去重，图迟到仍在原位，途中不透出浅印', () => {
  const items = [{ missed: true, id: 'hidden', name: 'hidden', image: 'hidden' }, ...things(12), { id: 'pic', image: 'img' }];
  const bag = { items, missed: ['hidden', 'other', 'other', '0', '  '] };
  const trip = M.passport(run, { nodes, bag }), book = M.contents(trip), wanted = [];
  wants(trip, (urls) => wanted.push(...urls));
  assert.deepEqual(wanted, ['img']);
  assert.equal(trip.items.length, 15);
  assert.doesNotMatch(JSON.stringify(trip), /hidden|other/);
  assert.ok(trip.items.slice(13).every((q) => q.missed && !q.name && !q.url));
  assert.equal(M.passport(run, { nodes, bag, open: true }).items.length, 13);
  const only = rows(book)[12], img = {};
  assert.ok(only.name);
  assert.deepEqual(M.late(book, trip, () => img), [2]);
  assert.equal(rows(book)[12], only); assert.equal(only.image, img);
  assert.deepEqual(M.late(book, trip, () => img), []);
});

test('路线卡晚到仍在清点之前，只刷新图变了的跨页，翻过以后不再插卡', () => {
  const items = things(25); items[1].image = 'item';
  const trip = M.passport(run, { nodes, bag: { items }, card: { url: 'card' } });
  const book = M.contents(trip), tail = book.tail, first = tail[0], got = (url) => url;
  assert.deepEqual(M.late(book, trip, got, false), [1]);
  assert.equal(tail[0], first); assert.equal(first.up.data.items[1].image, 'item');
  M.late(book, trip, got); M.late(book, trip, got);
  assert.equal(book.tail, tail); assert.equal(tail[1], first);
  assert.deepEqual(tail.map((p) => p.kind), ['card', 'bag', 'bag']);
  assert.deepEqual(rows(book).map((q) => q.id), items.map((q) => q.id));
});

test('插页时清掉旧页号，正在备的旧页也不能被翻出来', async () => {
  let resume;
  const dropped = [], stock = createStock({
    sheets: 0, load: (i) => i === 2 ? new Promise((ok) => { resume = ok; }) : null,
    drop: (i) => dropped.push(i),
  }, () => {}, () => 3);
  stock.tick(0, 1); await beat(); stock.tick(0, 1); await beat();
  assert.ok(stock.ready(1)); stock.insert(1); resume(); await beat();
  assert.deepEqual(dropped, [1, 2]); assert.ok(!stock.ready(1) && !stock.ready(2));
  stock.tick(0, 1); await beat(); assert.ok(stock.ready(1));
});

function canvas(width, height) {
  let font = 10;
  const x = new Proxy({
    set font(v) { font = parseFloat(v.match(/[\d.]+px/)[0]); },
    measureText: (s) => ({ width: [...s].length * font }),
    getImageData: (a, b, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
  }, { get: (o, k) => k in o ? o[k] : () => ({ addColorStop() {} }) });
  return { width, height, getContext: () => x };
}

for (const look of ['city', 'paper', 'stardust', 'survival']) test(look + ' 续页两面有墨，实物可拿起，浅印拿不起来', async () => {
  const bag = { items: things(4), missed: things(20).map((v) => 'hidden' + v.id) };
  const trip = M.passport(run, { nodes, bag }), content = M.contents(trip), [spread] = content.tail;
  const Z = measure(320, 568), book = { Z, F: fit(Z, FOOT), sheets: 0 };
  const paint = onto(read(look + '-sum.js'), 'grey');
  let traces = 0;
  for (const face of [spread.up, spread.down]) {
    const x = canvas(Z.W, Z.H).getContext(), before = traces;
    x.setLineDash = (a) => { if (a.length === 2 && x.globalAlpha === .4) traces += 1; };
    await paint(x, Z, face, face === spread.up, { note: noted(face), k: 1, seed: 9, make: canvas, rest: async () => {} });
    assert.equal(face.spots.length + traces - before, 6);
    for (const q of face.spots) assert.ok(q.x >= 0 && q.y >= 0 && q.x + q.w <= Z.W && q.y + q.h <= Z.H);
  }
  assert.equal(traces, 8);
  assert.equal(sayTail(spread.down), bag.items.map((v) => v.name).join('、'));
  const list = pick.list({ look, book, trip, content, at: 1, end: 2 });
  assert.deepEqual(list.map((s) => s.facts[0]), bag.items.map((v) => v.name));
  assert.ok(list.every((s) => s.facts.includes('路上得到的')));
});

let component;
global.Behavior = (b) => b;
global.Component = (c) => { component = c; };
read('index.js');
const methods = component.methods;

test('离线导出失败释放画布，复试成功复用同一张盖章图，动画恢复', async () => {
  const images = [], sent = [], events = [];
  global.wx = {
    getWindowInfo: () => ({ windowWidth: 320, windowHeight: 568 }),
    createOffscreenCanvas: ({ width, height }) => canvas(width, height),
    canvasToTempFilePath(o) {
      images.push(o.canvas);
      if (images.length === 1) o.fail(new Error('offline')); else o.success({ tempFilePath: 'wxfile://ok.jpg' });
    },
  };
  const trip = M.passport(run, { nodes, bag: { items: things(25) } });
  const job = { all: M.faces([trip]), box: { pw: 300, ph: 184 }, seal: canvas(32, 32), film: {
    hand: { busy: false }, pause: () => events.push('pause'), run: () => events.push('run'),
  } };
  const c = { ...methods, _job: job, data: { look: 'paper', pal: 'default' },
    setData(d) { Object.assign(this.data, d); }, fireAct: (type, p) => sent.push([type, p.path]) };
  for (const type of ['save', 'save', 'share']) { await c._share(job, type); assert.equal(c.data.busy, false); }
  assert.deepEqual(sent, [['share-failed', undefined], ['save', 'wxfile://ok.jpg'], ['share', 'wxfile://ok.jpg']]);
  assert.equal(images.length, 2); assert.ok(images.every((im) => im.width === 1 && im.height === 1));
  assert.deepEqual(events, ['pause', 'run', 'pause', 'run']);
});

test('离线停在已合的封面，能发起重试，分包就绪后撤掉等待', () => {
  const road = { ok: false }, sent = [];
  const c = { ...methods, _job: { held: true }, data: { data: { road } }, setData(d) { Object.assign(this.data, d); },
    fireFeel() {}, fireAct: (v) => sent.push(v) };
  c._hold(); assert.ok(c.data.hold); c.onAgain(); assert.deepEqual(sent, []);
  road.again = true; c._hold(); c.onAgain(); assert.deepEqual(sent, ['wallet-again']);
  road.again = false; road.ok = true; c._hold(); assert.ok(!c.data.hold && !c.data.again);
});

test('经过总控 dress 再开书，纸本能拿起末页字母编号的物品，城市和星尘按全书实物计数', () => {
  const { dress } = require('../../pages/playrun/components/run-stage/engine/dress.js');
  const items = things(13); items[12] = { id: 'run:12', name: '叶子', at: '样例站' };
  const page = { passport: { play: { nodes, bag: { items, missed: ['hidden'] } } } };
  const data = dress({ name: 'run-passport', data: {} }, run, page);
  global.wx = { getWindowInfo: () => ({ windowWidth: 320, windowHeight: 568 }), createOffscreenCanvas: () => canvas(1, 1) };
  const c = { ...methods, _ready: true, data: { show: true, look: 'paper', data, run },
    setData() {} };
  c._open();
  const { trips: [trip], books: [content] } = c._job, Z = measure(320, 568);
  assert.equal(trip.items.length, 14);
  const book = { Z, things: [{ id: 'itemrun:12' }, { id: 'itemmissed0' }] };
  const list = pick.list({ look: 'paper', book, trip, content, at: 2, end: 2 });
  assert.deepEqual(list.map((s) => s.facts.slice(0, 2)), [['叶子', '样例站']]);
  for (const look of ['city', 'stardust']) {
    const { title } = read(look + '-bag.js').layout({ trip, stops: [], items: content.items }, Z, 5);
    const labels = Array.from({ length: 250 }, (_, i) => title(i * 10));
    assert.ok(labels.some((s) => /^13 件/.test(s))); assert.ok(!labels.some((s) => /^14 件/.test(s)));
  }
  c._close();
});

test('纸本末页 12 张小邮票，40 字名称完整落在图片下方', async () => {
  const name = '长名称'.repeat(13) + '末', image = { width: 80, height: 80 }, labels = [];
  const make = (w, h) => {
    const c = canvas(w, h), x = c.getContext();
    let bottom, clip;
    x.rect = (a, b, width, height) => { clip = b + height; };
    x.drawImage = (im) => { if (im === image) bottom = clip; };
    x.fillText = (s, a, b) => {
      if (bottom === undefined) return;
      assert.ok(b - x.measureText('字').width * .8 >= bottom, '名字压图');
      labels.push(s);
    };
    return c;
  };
  const Z = measure(320, 568);
  const opts = { Z, make, rest: async () => {}, lap() {}, S: 1.5, seed: 3 };
  await read('paper-bag.js').pack(opts, { items: things(12).map((q) => ({ ...q, image, name })) }, 0);
  assert.equal(labels.join(''), name.repeat(12));
});

const scope = { doneOnly: true, sessionId: run.sessionId, done: 1 };
const visited = { url: 'visited', title: 'hidden', routeCardScope: scope };
const half = { open: true, topicName: '样例', ending: 'hidden', card: visited,
  nodes: [...nodes, { name: 'hidden-skip', done: true, skipped: true, picUrl: 'hidden-skip-photo' }, { name: 'hidden', done: false, imgUrl: 'hidden-photo', picUrl: 'hidden-mine' }] };

test('故事页保留跳过标记，经过 dress 后只用实际到站数校验卡片', () => {
  const { playOf } = require('../../pages/playrun/story/passport-play.js');
  const { dress } = require('../../pages/playrun/components/run-stage/engine/dress.js');
  const play = playOf({ ...half, dice: {} }, run);
  assert.deepEqual(play.nodes.map((n) => n.skipped), [false, true, false]);
  const open = (done) => dress({ name: 'run-passport', data: { open: true } }, { ...run, card: null },
    { passport: { play: { ...play, card: { ...visited, routeCardScope: { ...scope, done } } } } }).trips[0];
  const trip = open(1), book = M.contents(trip, (u) => u);
  assert.deepEqual([trip.id, trip.done, trip.total, book.card.image], [run.sessionId, 1, 2, 'visited']);
  assert.equal(open(2).card, null);
  assert.doesNotMatch(JSON.stringify([trip, book, source.trail({ ...play, open: true }, () => '')]), /hidden/);
  const finished = source.passport(run, play);
  assert.deepEqual([finished.done, finished.total, finished.photos.length], [1, 2, 0]);
});

test('中途只取已到站，标题、图、读屏、背包来源均不带未到站内容', () => {
  const play = { ...half, bag: { items: [{ id: 'i', name: '物品', at: 'hidden' }], missed: ['hidden'] } };
  const { dress } = require('../../pages/playrun/components/run-stage/engine/dress.js');
  const [trip] = dress({ name: 'run-passport', data: { open: true } }, { ...run, card: null, echo: [{ text: 'hidden' }] },
    { passport: { play } }).trips;
  const urls = [], book = M.contents(trip, (u) => { urls.push(u); return { width: 400, height: 440 }; });
  wants(trip, (a) => urls.push(...a));
  assert.deepEqual(urls, ['visited']);
  assert.deepEqual([trip.id, trip.done, trip.total], [run.sessionId, 1, 2]);
  assert.deepEqual(trip.card, { url: 'visited', title: '样例', routeCardScope: scope });
  assert.deepEqual(book.tail.map((p) => p.kind), ['blank', 'card']);
  assert.equal(sayTail(book.tail[1].down), '样例');
  assert.equal(book.here.down.stops[0].name, '样例站');
  const trail = source.trail(play, () => '');
  assert.equal(trail.all.length, 1);
  assert.doesNotMatch(JSON.stringify([trip, trail, book, M.faces([trip], [book])]), /hidden/);
});

test('无到站、全程图、异局或不同进度，一律不读中途图片', () => {
  const card = (values) => M.passport(run, { ...half, ...values }).card;
  assert.equal(card({ nodes: half.nodes.slice(1) }), null);
  assert.equal(M.contents(M.passport(run, half), () => ({ spots: [{}, {}] })).card, null);
  const wrong = [{ doneOnly: false }, { doneOnly: 1 }, { done: 2 }, { done: '1' }, { sessionId: 'old' }, { sessionId: '' }];
  for (const forged of [{ url: 'full' }, { url: 'legacy', ...scope }, { ...visited, url: ' ' },
    ...wrong.map((q) => ({ ...visited, routeCardScope: { ...scope, ...q } }))]) {
    assert.equal(card({ card: forged }), null);
    assert.equal(M.contents({ ...M.passport(run, half), card: forged }, () => assert.fail('不应读图')).card, null);
  }
  assert.equal(M.passport(run, { ...half, sessionId: 'old' }), null);
  const bag = { sessionId: 'old', items: things(13), clues: ['hidden'], missed: ['hidden'] };
  for (const t of [M.passport(run, { nodes, bag }), tripOf({ nodes, themeBag: bag }, { id: run.sessionId })]) {
    assert.deepEqual([t.items, t.clues], [[], []]);
  }
  assert.deepEqual(M.passport(run, { ...half, open: false, card: { url: 'full', title: '完成' } }).card,
    { url: 'full', title: '完成' });
});

test('两入口用本局稳定 ID 的字符串，排除跳过项，不能拿卡内自报的 ID 补本局', () => {
  const card = { ...visited, routeCardScope: { ...scope, sessionId: '42' } };
  const dice = source.passport({ sessionId: 42 }, { ...half, card });
  const plain = tripOf(half, { id: 42, half: true });
  for (const trip of [dice, { ...plain, card }]) {
    assert.deepEqual([trip.id, trip.done, trip.total], ['42', 1, 2]);
    assert.deepEqual(M.contents(trip, (u) => u).card, { image: 'visited', said: '', title: '样例' });
    const invalid = { ...card, routeCardScope: { ...scope, sessionId: 42 } };
    assert.equal(M.contents({ ...trip, card: invalid }, () => assert.fail('ID 必须是字符串')).card, null);
  }
  for (const id of [undefined, null, '', ' ']) {
    const invalid = { ...card, routeCardScope: { ...scope, sessionId: String(id) } };
    assert.equal(source.passport({ sessionId: id }, { ...half, card: invalid }).card, null);
    const t = tripOf(half, { id, half: true });
    assert.equal(M.contents({ ...t, card: invalid }, () => assert.fail('缺少局号')).card, null);
  }
  assert.equal(tripOf({ nodes: half.nodes.slice(1) }, { id: 42, half: true }), null);
});

test('中途卡晚到时不重开，不跨局取图，不显示完成态分享动作', async () => {
  const mine = M.passport(run, { ...half, card: null, bag: { items: things(13) } });
  const next = { ...mine, card: visited }, book = M.contents(mine), wanted = [];
  const job = { open: true, trips: [mine], books: [book], book: createBook(M.faces([mine]).length, 1),
    pics: { want: (urls) => wanted.push(...urls), get: () => null } };
  const c = { ...methods, _job: job, data: { data: { trips: [next] } }, fireAct: () => assert.fail('不应分享') };
  next.id = 'old'; c._card(job);
  next.id = mine.id; next.card = { url: 'full' }; c._card(job);
  c._card({ ...job }); assert.deepEqual(wanted, []);
  next.card = visited; c._card(job); c._card(job);
  assert.deepEqual(wanted, ['visited']);
  job.pics.get = (url) => url === 'visited' ? { width: 400, height: 440 } : null;
  c._fill(job); c._fill(job);
  assert.deepEqual(book.tail.map((p) => p.kind), ['blank', 'card', 'bag']);
  assert.equal(rows(book).length, 13);
  assert.equal(job.all.filter((f) => f && f.page && f.page.kind === 'card').length, 2);
  await c._share(job, 'save');
  let reopened = 0;
  c._open = () => { reopened += 1; };
  next.card = { url: visited.url };
  c._card(job);
  assert.equal(reopened, 1);
});

test('上屏等待有界，地图盖着时只通知一次，上一屏连点不快进', async () => {
  let time = 0, calls = 0;
  const job = { clock: { now: () => time, wait: async (ms) => { time += ms; } }, pics: { done: false },
    end: new Promise(() => {}), all: [null, { trip: { photos: [] } }] };
  const c = { ...methods, _job: job, data: { data: { wait: true, cover: true, hit: Date.now() } },
    _fill(j) { assert.equal(j, job); }, fireAct(type) { assert.equal(type, 'shown'); calls += 1; } };
  await c._extra(job, 0);
  assert.ok(time >= 500 && time < 516);
  c._shown(job); c._shown(job); assert.equal(calls, 1);
  assert.equal(c._streak(job), true);
  job.leaving = true; job.film = { calm: false };
  const before = time; await c._calm(job); assert.equal(time - before, 1);
});

test('合好等票夹，静止时不重复画，放行下一帧继续，收尾只触发一次', () => {
  const { createFilm } = read('film.js'), T = read('times.js'), { fakeClock } = read('lib/core/clock.js');
  for (const still of [false, true]) {
    const clock = fakeClock(), Z = measure(320, 568), frames = [], waits = [];
    let ok = false, done = 0;
    const book = { Z, F: fit(Z, FOOT), ms: T.long('paper', still), pace() {}, scene: (_, t) => frames.push(t) };
    const f = createFilm({ book, clock, still, at: { i: still ? 2 : 3 }, gate: () => ok,
      on: { wait: (v) => waits.push(v), frame() {}, button() {}, title() {}, wallet() {}, feel() {}, time() {}, done() { done += 1; } } });
    f.run(); clock.adv(16 + T.home.wait);
    const n = frames.length, stopped = frames[n - 1];
    clock.adv(1600);
    assert.equal(stopped, still ? 0 : T.home.wait);
    assert.equal(frames.length - n, still ? 0 : 20);
    assert.equal(f.tap(), false);
    ok = true; clock.adv(16); assert.ok(frames.at(-1) > stopped);
    clock.adv(book.ms.home - stopped - 17); assert.equal(done, 0);
    clock.adv(1); assert.deepEqual(waits, [true, false]); assert.equal(done, 1);
    f.off();
  }
});

test('合上取消排队图片，手动重试期间停止调帧，分包成功后继续', async () => {
  const loaded = [], pics = read('pics.js').createPics({ canvas: { createImage() {
    return { set src(v) { if (v) loaded.push(v); } };
  } } });
  const jobs = things(30).map((q) => pics.want([q.name]));
  pics.stop(); await Promise.all(jobs); pics.off();
  assert.equal(loaded.length, 2);
  const clock = read('lib/core/clock.js').fakeClock(), T = read('times.js'), Z = measure(320, 568);
  let checks = 0, done = 0;
  const job = {}, road = { ok: false, again: true };
  const c = { ...methods, _job: job, data: { data: { road } }, setData(d) { Object.assign(this.data, d); } };
  job.film = read('film.js').createFilm({ clock, at: { i: 3 }, gate: () => { checks += 1; return road.ok; },
    park: () => road.again, book: { Z, F: fit(Z, FOOT), ms: T.long('paper'), pace() {}, scene() {} },
    on: { frame() {}, button() {}, title() {}, wallet() {}, feel() {}, time() {}, done() { done += 1; },
      wait(v) { job.held = v; c._hold(); } } });
  job.film.run(); clock.adv(16 + T.home.wait);
  const n = checks; clock.adv(5000);
  assert.equal(checks, n); assert.equal(done, 0); assert.ok(c.data.again);
  road.ok = true; road.again = false; c._hold(); clock.adv(T.home.ms - T.home.wait - 1);
  assert.equal(done, 0); clock.adv(1);
  assert.equal(done, 1); assert.equal(c.data.hold, false); job.film.off();
});

test('有卡的书换平页复用图片，卡图暂时读不到时续页仍能补图', () => {
  const items = things(25); items[10].image = 'item';
  const trip = M.passport(run, { nodes, bag: { items }, card: { url: 'card' } });
  const book = M.contents(trip, (u) => u === 'card' ? u : null);
  const pics = { off: () => assert.fail('不能清空在用的图') }, job = { all: M.faces([trip], [book]), pics };
  methods._pics(job, []);
  assert.equal(job.pics, pics);
  assert.deepEqual(M.late(book, trip, (u) => u === 'item' ? u : null), [3]);
  assert.equal(rows(book)[10].image, 'item');
  assert.equal(book.card.image, 'card');
  assert.deepEqual(book.tail.map((p) => p.kind), ['card', 'bag', 'bag']);
  const single = M.passport(run, { nodes, card: { url: 'card' } });
  assert.deepEqual(M.late(M.contents(single, (u) => u), single, () => null), []);
});
