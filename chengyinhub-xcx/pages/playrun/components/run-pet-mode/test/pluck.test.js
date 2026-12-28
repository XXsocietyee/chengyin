'use strict';
/* 摸一件：真组件装进假的小程序里点。node --test test/pluck.test.js
   服务器那份：contract/dice-run 已经带 touch 就用真的 mock-server.js（还没合进来时用 DICE_MOCK=<目录> 指过去），没有就只跳过那一条。 */
const test = require('node:test'), A = require('node:assert/strict'), fs = require('fs'), path = require('path'), X = path.resolve(__dirname, '../../../../..');
const { createEnv } = require(path.join(X, 'tests/playrun/pet/lib/host.js')), P = require('../pluck.js'), W = require('../lines.js'), demo = require('../demo.js'), DIR = 'pages/playrun/components/run-pet-mode/index';
const RUN = Object.assign({}, demo.TOUCH, { stateVersion: 5 }), LEG = { thing: 'gramo', part: 'crank', play: 'turn', stop: 3, m: 300, m0: 300, carry: 'card' };
const hit = (g, o) => Object.assign({}, RUN, { stateVersion: 6, stat: { hp: 4, sta: 6, luck: 1 }, touched: [Object.assign({ stop: 3, got: 'sta' }, g)], canTouch: false }, o);
async function open(run, o = {}) {
  const e = createEnv({ root: X, step: 1, size: o.size || { w: 390, h: 844 } }), data = Object.assign({ leg: Object.assign({}, LEG, o.leg), anchor: 1, art: { base: 'x' }, seed: 5 }, o.data), i = e.make(DIR, { show: true, look: o.look || 'paper', reduced: !!o.reduced, run: run || RUN, data }), x = { e, i, s: i.self, said: [], data };
  const sp = x.s.speak; x.s.speak = function (l, q) { x.said.push(...l); return sp.call(this, l, q); }; x.drawn = []; const tell = x.s.tell; x.acts = []; x.s.tell = function (m, a, ...r) { if (m === 'things') x.drawn = a; if (m === 'puff' || m === 'act') x.acts.push([m, a]); return tell.call(this, m, a, ...r); };
  x.node = c => i.find(n => String(n.at.class || '').split(/\s+/).includes(c))[0]; x.wait = ms => e.clock.wait(ms); x.sent = () => i.events.filter(q => q.n === 'act' && q.d.type === 'touch'); x.star = () => { const n = x.node('is-star'); return n && x.i.find(q => q.at['data-k'] === 'star')[0]; };
  x.tap = (at = { x: 160, y: 640 }) => { const n = x.star(); i.fire(n, 'touchstart', at); i.fire(n, 'touchend', at); }; x.pk = () => x.drawn.find(q => q.id === 'pk'); x.ok = () => A.deepEqual(e.errors.map(q => q.stack || q), []); await x.wait(o.wait || 3200); return x;
}

test('旧后端没有 canTouch、canTouch 是假、这一站摸过了：都没有那颗星，托盘和原来一样；canTouch 是真才有，数字是手里的幸运', async () => {
  const old = Object.assign({}, RUN); delete old.canTouch; const none = await open(old), tray = x => x.i.find(n => n.at.class === 'rm__slot' || /rm__luck/.test(n.at.class || '')).length;
  A.equal(tray(none), 2); for (const r of [Object.assign({}, RUN, { canTouch: false }), hit(), Object.assign({}, hit(), { canTouch: true })]) A.equal(tray(await open(r)), 2);
  const x = await open(); A.equal(tray(x), 3); A.equal(x.s.data.star.n, 2); A.match(x.star().at['aria-label'], /还有 2 点/); x.i.props({ run: Object.assign({}, RUN, { stat: { hp: 4, sta: 6, luck: 4 } }) }); A.equal(x.s.data.star.n, 4); x.ok();
});
test('连点十下只发一次，站号是 run.road.now；马上有反应；没回来一直刨，数字不动', async () => {
  const x = await open(null, { leg: { stop: 9 } }), n = x.i.sets; for (let i = 0; i < 10; i++) x.tap(); A.ok(x.i.sets > n); A.equal(x.sent().length, 1); A.deepEqual(x.sent()[0].d.payload, { stop: 3 });
  for (let i = 0; i < 6; i++) { x.acts = []; await x.wait(1000); if (i) A.ok(x.acts.filter(q => q[0] === 'puff').length >= 3, '第 ' + i + ' 秒没在刨'); A.equal(x.s.data.star.n, 2); x.tap(); } A.equal(x.sent().length, 1); A.equal(x.s.data.got, ''); x.ok();
});
test('四样各是各的图；刨够三下才弹；数字收下才换，和服务器一样；点一下收、不点四秒后自己收；然后收起', async () => {
  for (const look of ['stardust', 'paper', 'survival', 'cyber']) for (const [g, o] of [['sta'], ['hp'], ['next'], ['item', { items: [{ stop: 3, from: 'touch', id: 'cake', in: 'bag', name: '桂花糕' }] }]]) {
    const x = await open(null, { look }), img = []; const pic = x.s.pkPic; x.s.pkPic = function (id) { img.push(id); return pic.call(this, id); }; x.tap(); const tick = x.acts.length; x.i.props({ run: hit({ got: g, id: 'cake' }, o) }); let t = 0; while (!x.s.data.got && t < 3000) { await x.wait(20); t += 20; }
    const puffs = x.acts.slice(tick).filter(q => q[0] === 'puff').length; A.ok(puffs >= 4, look + g + ' 只刨了 ' + puffs); A.ok(t < 2000, '太久 ' + t); await x.wait(700); A.equal(x.s.data.star.n, 2, '没收就换了数'); A.ok(img.includes(g)); A.ok(x.pk()); A.ok(W.SAY.dig.includes(x.said[x.said.length - 1]));
    if (g === 'hp') { await x.wait(3000); A.ok(x.s.data.got); await x.wait(1200); } else x.i.tap(x.node('rm__held')); A.equal(x.s.data.got, ''); A.equal(x.s.data.star.n, 1); await x.wait(1600); A.equal(x.s.data.star, null); A.ok(!x.pk()); x.ok();
  }
});
test('小东西的图和背包同一张；作者配了图用作者的', () => {
  const art = require(path.join(X, 'pages/play/utils/item-art.js')).itemArtFor; for (const [id, name] of [['cake', '桂花糕'], ['charm', '护身符'], ['ticket', '旧车票'], ['plaster', '创可贴'], ['tea', '凉茶']]) A.equal(P.itemOf({ items: [{ stop: 3, from: 'touch', id, name }] }, { stop: 3, id }).src, art(name));
  A.equal(P.itemOf({ items: [{ stop: 3, id: 'tea' }, { stop: 3, from: 'touch', img: 'u' }] }, { stop: 3, id: 'cake' }).src, 'u');
});
test('没成：总控说没成、canTouch 变假、十秒没回，星都回去，数字不变；能再点的还是同一站；晚到的结果接着演一次', async () => {
  { const x = await open(); x.tap(); await x.wait(500); x.i.props({ data: Object.assign({}, x.data, { touchFail: 1 }) }); await x.wait(1800); A.deepEqual(x.s.data.star, { n: 2, out: false }); A.ok(!x.s.pk); x.tap(); A.equal(x.sent().length, 2); A.deepEqual(x.sent()[1].d.payload, { stop: 3 }); x.ok(); }
  { const x = await open(); x.tap(); await x.wait(200); x.i.props({ run: Object.assign({}, RUN, { canTouch: false, stat: { hp: 4, sta: 0, luck: 2 } }) }); await x.wait(4000); A.equal(x.s.data.star, null); A.equal(x.s.data.got, ''); x.ok(); }
  { const x = await open(); x.tap(); await x.wait(P.WAIT + 1500); A.deepEqual(x.s.data.star, { n: 2, out: false }); x.i.props({ run: hit() }); await x.wait(1200); A.ok(x.s.data.got); A.equal(x.s.data.star.n, 2); await x.wait(4500); A.equal(x.sent().length, 1); A.equal(x.s.data.star.n, 1); x.ok(); }
});
test('拎起来：丢到它身上算，丢在别处星回托盘；手指收走不算', async () => {
  const x = await open(), n = x.star(), b = x.s.body(), go = (p, end) => { x.i.fire(x.star(), 'touchstart', { x: 160, y: 640 }); x.i.fire(x.star(), 'touchmove', p); A.match(x.s.data.starDrag, /translate3d/); x.i.fire(x.star(), end || 'touchend', p); }; A.ok(n);
  go({ x: 370, y: 120 }); A.equal(x.sent().length, 0); A.equal(x.s.data.starDrag, ''); go({ x: b.x, y: b.top + 40 }, 'touchcancel'); A.equal(x.sent().length, 0); go({ x: b.x, y: b.top + 40 }); A.equal(x.sent().length, 1); x.ok();
});
test('切后台、返回、关掉再进：摸到的不再演不再摸，没收的算收了，不留计时器', async () => {
  { const x = await open(); x.tap(); x.i.props({ run: hit() }); await x.wait(1800); A.ok(x.s.data.got); hide(x, 1); A.equal(x.s.data.got, ''); A.equal(x.s.data.star.n, 1); hide(x, 0); await x.wait(3000); A.equal(x.s.data.got, ''); A.equal(x.s.data.star, null); A.equal(x.sent().length, 1); x.ok(); }
  { const x = await open(); x.tap(); await x.wait(500); hide(x, 1); x.i.props({ run: hit() }); A.equal(x.s.pk, null); hide(x, 0); await x.wait(3000); A.equal(x.s.data.got, ''); A.equal(x.s.data.star, null); x.ok(); }
  { const x = await open(); x.tap(); x.i.props({ run: hit() }); await x.wait(1800); A.equal(x.s.back(), true); A.equal(x.e.clock.count(), 0, '还有计时器'); x.i.props({ show: false }); x.i.props({ show: true }); await x.wait(3200); A.equal(x.s.data.star, null); A.equal(x.s.data.got, ''); A.equal(x.sent().length, 1); x.ok(); }
  { const x = await open(); x.tap(); await x.wait(300); x.s.back(); x.i.props({ show: false }); x.i.props({ show: true }); await x.wait(500); x.i.props({ run: hit() }); await x.wait(4000); A.equal(x.s.data.got, ''); A.equal(x.s.data.star, null); x.ok(); }
});
const hide = (x, on) => x.i.page(on ? 'hide' : 'show');
test('减弱动态：点、刨、收下、没成，每一步都走得完', async () => {
  const x = await open(null, { reduced: true }); x.tap(); await x.wait(1500); A.ok(x.said.includes('…')); x.i.props({ run: hit({ got: 'hp' }) }); await x.wait(600); A.ok(x.s.data.got); x.i.tap(x.node('rm__held')); A.equal(x.s.data.star.n, 1); await x.wait(1500); A.equal(x.s.data.star, null); x.ok();
  const y = await open(null, { reduced: true }); y.tap(); y.i.props({ data: Object.assign({}, y.data, { touchFail: 1 }) }); await y.wait(1500); A.deepEqual(y.s.data.star, { n: 2, out: false }); y.ok();
});
test('摸着的时候喂饼干、扔球、问话、开小游戏、到了下一站：都不卡住，也不重刨地里那块', async () => {
  const x = await open(); x.tap(); await x.wait(700); const c = x.i.find(q => q.at['data-k'] === 'ck')[0]; x.i.fire(c, 'touchstart', { x: 104, y: 640 }); x.i.fire(c, 'touchend', { x: 104, y: 640 }); A.equal(x.s.data.snack, 2); x.i.props({ run: hit() }); await x.wait(3500); A.ok(x.s.data.got); x.s.ask({ currentTarget: { dataset: { id: 'cute' } } }); await x.wait(700); A.ok(x.said.includes('再说一遍？')); await x.wait(6000); A.equal(x.s.digging, 0); A.ok(!x.s.data.held); x.ok();
  const y = await open(null, { leg: { m: 0, arrived: true, got: true } }); y.tap(); await y.wait(600); y.i.tap(y.node('rm__part')); A.ok(y.s.gs, '小游戏开不了'); y.i.props({ run: hit() }); await y.wait(500); A.equal(y.s.data.got, ''); y.i.tap(y.node('rm__quit')); await y.wait(3000); A.equal(y.s.data.star, null); A.equal(y.s.data.got, ''); y.ok();
  const z = await open(); z.tap(); z.i.props({ run: hit(null, { road: { now: 4, over: false }, canTouch: true }), data: Object.assign({}, z.data, { leg: Object.assign({}, LEG, { stop: 4 }) }) }); await z.wait(6000); A.deepEqual(z.s.data.star, { n: 1, out: false }); z.tap(); A.deepEqual(z.sent()[1].d.payload, { stop: 4 }); z.ok();
});
test('320 宽、四样都在：放得下，可点的地方不小于 44；东西落在屏幕里、不压到托盘', async () => {
  const css = fs.readFileSync(path.join(__dirname, '../index.wxss'), 'utf8'), slot = /\.rm__slot\{[^}]*?width:(\d+)px;height:(\d+)px;margin-right:(\d+)px/.exec(css).slice(1).map(Number), hand = +/\.rm__part\{width:(\d+)px/.exec(css)[1]; A.ok(slot[0] >= 44 && slot[1] >= 44); A.ok((slot[0] + slot[2]) * 3 + hand <= 320 - 32);
  for (const [w, h] of [[320, 568], [390, 844]]) for (const at of [0, 1]) { const x = await open(null, { size: { w, h }, leg: { got: true, m: at ? 0 : 300, arrived: !!at } }); A.ok(x.node('rm__part')); x.tap(); x.i.props({ run: hit() }); await x.wait(2500); const m = /3d\((-?\d+)px,(-?\d+)px,0\)/.exec(x.s.data.got).slice(1).map(Number).concat(66); A.ok(m[2] >= 44 && m[0] >= 0 && m[0] + m[2] <= w, w + ' 出屏 ' + m); A.ok(m[1] + m[2] <= h - (h >= 700 ? 34 : 0) - 172 - (at ? 44 : 0) + 24, h + ' 压到底下 ' + m); x.ok(); }
});
test('demo：能摸、四种结果、没成、摸过了、没有幸运都有', () => { for (const k of ['能摸', '体力', '生命', '下一掷', '小东西', '没成', '摸过了', '没有幸运']) A.ok(demo.states['摸_' + k], k); });
{
  const dir = [process.env.DICE_MOCK, path.join(X, '../contract/dice-run')].find(d => d && fs.existsSync(path.join(d, 'mock-server.js')) && /'touch'/.test(fs.readFileSync(path.join(d, 'mock-server.js'), 'utf8')));
  test('接合同那边的假服务器：成了但没回、再点一次，只扣一点', { skip: dir ? false : '合同里还没有 touch' }, async () => {
    const { call } = require(path.join(dir, 'mock-server.js')), URL = { start: '/api/play/check/run/start', points: '/api/play/check/run/points', touch: '/api/play/check/run/touch' }, go = (op, p) => call('摸', 'POST', URL[op], p), dev = (op, p) => call('摸', 'GET', '/dev/' + op, p); dev('dice', { n: '12' }); go('start', { pet: 'mian' }); const r0 = go('points', { hp: 4, sta: 6, luck: 2 }).data; A.equal(r0.canTouch, true);
    const x = await open(r0, { leg: { stop: 1 } }); dev('fail', { code: 'LOST' }); x.tap(); A.ok(go('touch', x.sent()[0].d.payload).drop); x.i.props({ data: Object.assign({}, x.data, { touchFail: 1 }) }); await x.wait(2000); A.equal(x.s.data.star.n, 2); x.tap(); const r = go('touch', x.sent()[1].d.payload).data; A.equal(r.stat.luck, 1); A.equal(r.touched.length, 1); x.i.props({ run: r }); await x.wait(2000); A.ok(x.s.data.got); A.equal(x.s.data.star.n, 2); x.i.tap(x.node('rm__held')); A.equal(x.s.data.star.n, r.stat.luck); x.ok();
  });
}
