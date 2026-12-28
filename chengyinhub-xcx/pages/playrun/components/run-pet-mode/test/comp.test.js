/* 把真组件装进假的小程序里从头走一遍：node test/comp.test.js。
   假的小程序是验收组（M4-v）写的，在 tests/playrun/pet/lib/；还没合进来时用 PET_LIB=<目录> 指过去。 */
const assert = require('assert'), path = require('path'), fs = require('fs');
const XCX = path.resolve(__dirname, '../../../../..'), LIB = process.env.PET_LIB || path.join(XCX, 'tests/playrun/pet/lib');
if (!fs.existsSync(path.join(LIB, 'host.js'))) { console.log('没跑：还没有 ' + LIB); process.exit(0); }
const { createEnv } = require(path.join(LIB, 'host.js')), { LEG } = require('./mode.test.js'), DIR = 'pages/playrun/components/run-pet-mode/index';
const RUN = { v: 1, enabled: true, stat: { hp: 4, sta: 6, luck: 2 }, deeds: [], gifts: [], pet: 'mian' };
const leg = (play, o) => Object.assign({ play, stop: 3, m: 300, m0: 300 }, LEG[play], { carry: 'card' }, o);
function open(p, o) { const e = createEnv(Object.assign({ root: XCX }, o)); const i = e.make(DIR, Object.assign({ show: true, look: 'paper', run: RUN, data: { leg: leg('strike'), anchor: { ch: 1, y: 42 }, seed: 5, art: { base: 'x' } } }, p)); const x = { e, i, sets: 0, drawn: [] }, tell = i.self.tell; i.self.tell = function (m, a, ...r) { if (m === 'things') x.drawn = a; return tell.call(this, m, a, ...r); }; return Object.assign(x, { acts: t => i.events.filter(q => q.n === 'act' && (!t || q.d.type === t)), cls: c => i.find(n => String(n.at.class || '').split(/\s+/).includes(c)), said: () => i.said }); }
const clean = x => assert(!x.e.errors.length, x.e.errors.map(q => q.stack || q).join('\n'));
const stage = x => x.cls('rm__touch')[0];
async function hear(x) { const g = x.i.self.speak; x.i.said = []; x.i.self.speak = function (l) { x.i.said.push(...l); return g.call(this, l); }; }
/* 数到站那一下欢呼（2800 毫秒的） */
const cheers = x => { const t = x.i.self.tell; x.cheer = 0; x.i.self.tell = function (m, ...a) { if (m === 'act' && a[0] === 'cheer' && a[1] === 2800) x.cheer++; return t.call(this, m, ...a); }; };
const list = []; const it = (n, f) => list.push([n, f]);
const arrive = o => ({ leg: leg('strike', Object.assign({ m: 0, arrived: true, got: true }, o)), anchor: 'A', seed: 5, art: { base: 'x' } });
/* 打赢一局正点：指针到顶上就敲 */
async function win(x) { for (let i = 0; i < 1500 && x.i.self.gs; i++) { const s = x.i.self.g.view(x.i.self.gs); if (s.dial && s.dial.hot && x.i.self.gs.wait <= 0) x.i.fire(stage(x), 'touchstart', { x: 200, y: 300 }); await x.e.clock.tick(33); } await x.e.clock.wait(1200); }
async function lose(x) { for (let i = 0; i < 1500 && x.i.self.gs; i++) { const s = x.i.self.g.view(x.i.self.gs); if (s.dial && !s.dial.hot && x.i.self.gs.wait <= 0) x.i.fire(stage(x), 'touchstart', { x: 200, y: 300 }); await x.e.clock.tick(33); } await x.e.clock.wait(1200); }

it('玩完：盖了章的纸停在举起的手上面，矮屏也不盖住它；路牌整块在正中', async () => {
  for (const [w, h] of [[390, 844], [320, 568]]) {
    const x = open({ data: Object.assign(arrive(), { leg: leg('strike', { m: 0, arrived: true, got: true, thing: 'sign' }) }) }, { size: { w, h } }); await x.e.clock.wait(2500); x.cls('rm__part').forEach(q => x.i.tap(q)); x.i.self.over({ win: true }); await x.e.clock.wait(3000);
    const c = x.i.self.cam(), q = x.drawn.find(d => d.id === 'paper'), t = c.tall * q.near, low = c.hor + (c.foot - c.hor) * q.near - q.up * t; assert.strictEqual(c.h, h); const b = x.i.self.body(), hand = b.top - c.tall * .07; /* 各只高矮不一，按它自己的头顶量 */ assert(low <= hand + .01 && low > hand - c.tall * .1, w + ' 纸的下沿 ' + low + '，手在 ' + hand); const p = x.i.self.pr; assert(Math.abs(p.x + 2.9) < .01, '路牌偏右 ' + p.x); clean(x);
  }
});
it('二十面骰头一回进：没掷以前不报停稳，示范圈留着，五秒再示范一次', async () => {
  const x = open({ data: { leg: leg('d20', { m: 0, arrived: true, got: true, thing: 'safe' }), anchor: 'A', seed: 5, art: { base: 'x' } } }); await x.e.clock.wait(2500); x.cls('rm__part').forEach(q => x.i.tap(q)); assert(x.i.self.gs, '没开始'); let n = 0, on = 0;
  for (let t = 0; t < 9000; t += 100) { await x.e.clock.wait(100); const c = x.i.self.data.btn.cls, k = /is-hint/.test(c) && !/is-rest/.test(c) ? 1 : 0; assert(/is-hint/.test(c), t + ' 示范没了'); if (k && !on) n++; on = k; } assert.strictEqual(n, 2); assert.strictEqual(x.i.self.gs.touched, 0); clean(x);
});
it('走一段路：聊一句、刨出来、嗅、到了，各一次；拿走那块只报一次', async () => {
  const x = open(); await hear(x); cheers(x); await x.e.clock.wait(1500); for (let m = 300; m >= 0; m -= 5) { x.i.props({ data: { leg: leg('strike', { m }), anchor: 'A' } }); await x.e.clock.wait(260); } await x.e.clock.wait(9000);
  const n = k => x.i.said.filter(t => k.includes(t)).length, S = require('../lines.js').SAY; assert.strictEqual(n(S.chat), 1, 'chat ' + x.i.said); assert.strictEqual(n(S.dig), 1, 'dig'); assert.strictEqual(n(S.here), 0, 'here'); assert(!x.i.self.selectComponent('#pet').data.line, '到了气泡没收'); assert.strictEqual(n(['好大一口钟。']), 1, 'near');
  assert(x.cls('rm__held').length, '没顶在头上'); for (let i = 0; i < 10; i++) x.cls('rm__held').forEach(q => x.i.tap(q)); assert.strictEqual(x.acts('pet.take').length, 1); { const q = x.acts('pet.take')[0].d.payload; assert.strictEqual(q.stop + q.part, '3hand'); assert(/hand/.test(q.art)); }; assert.strictEqual(x.cheer, 1, '到了没欢呼（手里举着东西，收下才跳）'); assert(x.cls('rm__part')[0].at.class.includes('is-now')); clean(x);
});
it('赢一局：只发一次 pet.play，等着，回来两次只演一次，自己不加幸运', async () => {
  const x = open({ data: arrive() }); await x.e.clock.wait(2500); for (let i = 0; i < 5; i++) x.cls('rm__part').forEach(q => x.i.tap(q)); assert(x.i.self.gs, '没开始'); await win(x);
  const a = x.acts('pet.play'); assert.strictEqual(a.length, 1); assert.deepStrictEqual(a[0].d.payload, { play: 'strike', win: true, stop: 3 }); assert.strictEqual(x.i.self.data.gift.st, 'wait'); for (let i = 0; i < 10; i++) x.cls('rm__gift').forEach(q => x.i.tap(q)); assert.strictEqual(x.acts('pet.play').length, 1, '连点多发了'); assert(!/幸运/.test(x.i.text()), '没回来就说加了');
  const r = Object.assign({}, RUN, { stat: { hp: 4, sta: 6, luck: 3 }, deeds: [3], gifts: [{ stop: 3, k: 'luck', n: 1 }] }); const n0 = x.i.events.filter(q => q.n === 'feel' && q.d.name === 'win').length, feels = () => x.i.events.filter(q => q.n === 'feel' && q.d.name === 'win').length - n0; x.i.props({ run: r }); await x.e.clock.wait(50); assert(/幸运 \+1/.test(x.i.text())); assert.strictEqual(feels(), 1); x.i.props({ run: Object.assign({ again: 1 }, r) }); await x.e.clock.wait(50); assert.strictEqual(feels(), 1, '演了两次');
  x.i.tap(x.cls('rm__btn')[0]); await x.e.clock.wait(100); assert(x.i.self.gs, '再来没开始'); await win(x); assert.strictEqual(x.acts('pet.play').length, 1, '同一站又发'); assert(!/幸运/.test(x.i.text())); clean(x);
});
it('断网：六秒没回来能再点一次；不回来也能走', async () => {
  const x = open({ data: arrive() }); await x.e.clock.wait(2500); x.i.tap(x.cls('rm__part')[0]); await win(x); await x.e.clock.wait(6500); assert.strictEqual(x.i.self.data.gift.st, 'late'); for (let i = 0; i < 10; i++) x.cls('rm__gift').forEach(q => x.i.tap(q)); assert.strictEqual(x.acts('pet.play').length, 2);
  x.i.tap(x.cls('rm__btn')[1]); assert.strictEqual(x.i.events.filter(q => q.n === 'done').length, 1); assert.strictEqual(x.e.clock.count(), 0, '还有计时器'); clean(x);
});
it('提示、满了不加、人走开了才回来', async () => { for (const [g, re] of [[{ k: 'hint', n: 1 }, /提示 \+1/], [{ k: 'luck', n: 0 }, null]]) { const x = open({ data: arrive() }); await x.e.clock.wait(2500); x.i.tap(x.cls('rm__part')[0]); await win(x); x.i.tap(x.cls('rm__btn')[0]); await x.e.clock.wait(100); assert(x.i.self.gs); x.i.props({ run: Object.assign({}, RUN, { gifts: [Object.assign({ stop: 3 }, g)] }) }); await x.e.clock.wait(60); re ? assert(re.test(x.i.text())) : assert(!/\+\d|幸运/.test(x.i.text())); await win(x); assert.strictEqual(x.acts('pet.play').length, 1); assert(!x.i.self.data.gift); clean(x); } });
it('小游戏开关二十次，画布不越攒越多', async () => {
  const live = x => x.e.canvases.filter(c => c.width * c.height > 4), px = x => Math.round(live(x).reduce((n, c) => n + c.width * c.height, 0) / 1000);
  for (const play of ['shot', 'strike', 'hide']) { const x = open({ data: arrive(LEG[play] ? Object.assign({}, leg(play), { m: 0, arrived: true, got: true }) : {}) }), log = []; await x.e.clock.wait(2500);
    for (let i = 0; i < 20; i++) { x.i.self.start(); for (const [act, d] of [['cheer', 1], ['sad', -1]]) { x.i.self.tell('act', act, 900); x.i.self.tell('lean', d); await x.e.clock.wait(260); } await x.e.clock.wait(400); assert(x.i.self.gs, play + ' 没开始'); x.i.tap(x.cls('rm__quit')[0]); x.i.self.tell('act', 'poke', 900); x.i.self.tell('lean', 1); await x.e.clock.wait(1600); log.push([live(x).length, px(x), x.e.canvases.length]); }
    if (process.env.SHOW) console.log(play, log.map(q => q.join('/')).join(' ')); const a = log[2], b = log[19]; assert(b[0] <= a[0] && b[1] <= a[1] * 1.02 && b[2] <= a[2] + 2, play + ' 第 3 次 ' + a + '，第 20 次 ' + b); clean(x); }
});
it('输一局：说没成，不发，能再来', async () => { const x = open({ data: arrive() }); await x.e.clock.wait(2500); x.i.tap(x.cls('rm__part')[0]); await lose(x); assert.strictEqual(x.acts('pet.play').length, 0); assert(!x.i.self.data.gift && x.i.self.data.end && !x.i.self.data.end.win); assert.strictEqual(x.cls('rm__btn').length, 2); clean(x); });
it('六个小游戏都能在组件里开、退，退出不留东西', async () => {
  for (const p of Object.keys(LEG)) { const x = open({ data: { leg: leg(p, { m: 0, arrived: true, got: true }), seed: 9, art: { base: 'x' } } }); await x.e.clock.wait(2500); x.i.tap(x.cls('rm__part')[0]); await x.e.clock.wait(2500); assert(x.i.self.gs, p); assert(x.drawn.length, p + ' 没有东西交给画布'); assert(!x.cls('rm__thing').length, p + ' 东西还在 wxml 里'); assert(x.cls('rm__cue').length || p === 'code' || p === 'hide', p + ' 没有示范'); x.i.fire(stage(x), 'touchstart', { x: 150, y: 400 }); x.i.fire(stage(x), 'touchmove', { x: 220, y: 380 }); x.i.fire(stage(x), 'touchend', { x: 220, y: 300 }); await x.e.clock.wait(500); if (x.i.self.gs) x.i.tap(x.cls('rm__quit')[0]); await x.e.clock.wait(200); assert(!x.i.self.gs && !x.i.self.data.things.length && !x.i.self.data.hint && x.drawn.every(q => q.id === 'prop')); assert(x.cls('rm__part').length, p + ' 退出后不能再开'); clean(x); }
});
it('进出三十次：anchor 一样，不留计时器；游戏开着、刨到一半也能走', async () => {
  const x = open({ show: false, data: { leg: leg('strike', { m: 100 }), anchor: { ch: 2, y: 9 }, art: { base: 'x' } } });
  for (let i = 0; i < 30; i++) { if (i === 15) x.i.props({ data: Object.assign(arrive(), { anchor: { ch: 2, y: 9 } }) }); x.i.props({ show: true }); await x.e.clock.wait(i % 3 * 700 + 100); if (i > 15 && i % 2) { x.i.self.start(); await x.e.clock.wait(300); } x.i.self.tapClose(); x.i.props({ show: false }); await x.e.clock.wait(20); assert.strictEqual(x.e.clock.count(), 0, '第 ' + i + ' 次还有计时器'); assert(!x.cls('rm').length); }
  const d = x.i.events.filter(q => q.n === 'done'); assert.strictEqual(d.length, 30); d.forEach(q => assert.deepStrictEqual(q.d.anchor, { ch: 2, y: 9 })); clean(x);
});
it('返回：开着先回故事（玩着也一样），再按才轮到页面离开', async () => {
  const x = open({ show: false, data: arrive() }), done = () => x.i.events.filter(q => q.n === 'done').length; assert.strictEqual(x.i.self.back(), false);
  for (const play of [0, 1]) { x.i.props({ show: true }); await x.e.clock.wait(300); if (play) { x.i.self.start(); assert(x.i.self.gs); } const n = done(); assert.strictEqual(x.i.self.back(), true); assert.strictEqual(done(), n + 1); assert(!x.cls('rm').length); assert.strictEqual(x.i.self.back(), false); assert.strictEqual(done(), n + 1); x.i.props({ show: false }); }
  await x.e.clock.wait(20); clean(x);
});
it('刨到一半收起，再进来还会刨出来', async () => { const x = open({ data: { leg: leg('strike', { m: 100 }), anchor: 1 } }); await x.e.clock.wait(1200); assert(!x.cls('rm__held').length); x.i.self.close(); x.i.props({ show: false }); await x.e.clock.wait(50); x.i.props({ show: true }); await x.e.clock.wait(6000); assert(x.cls('rm__held').length); clean(x); });
it('四只各说各的：阿蓬专用的六句换成自己的，其余一样', async () => {
  const { OWN, SAY } = require('../../run-pet/pets.js'), L = require('../lines.js'), known = new Set([...L.all(), ...Object.values(SAY).flat()]); const at = { peng: 0, douya: 6, gudu: 6, mashu: 6, mian: 4 };
  for (const pet of Object.keys(at)) { assert.strictEqual(Object.keys(OWN[pet]).length, at[pet], pet); Object.keys(OWN[pet]).forEach(k => assert(known.has(k), '没有这句原话：' + k)); const x = open({ run: Object.assign({}, RUN, { pet }), data: { leg: null, anchor: 1 } }), heard = []; const tell = x.i.self.tell; x.i.self.tell = function (m, a, ...r) { if (m === 'say') heard.push(a); return tell.call(this, m, a, ...r); }; await x.e.clock.wait(1500);
    for (const k of ['嘿，别压角。', '等等，我头发乱不乱？', '痒！']) { x.i.self.speak([k]); assert.strictEqual(heard.at(-1), OWN[pet][k] || k, pet); } clean(x); }
});
it('宠物跑远了点饼干：手指抖了十几像素也算点，吃掉一块', async () => {
  const x = open({ data: { leg: leg('strike', { m: 300 }), anchor: 1, seed: 5, art: { base: 'x' } } }); await x.e.clock.wait(3000); x.i.self.walk(x.i.self.land(40, 6)); await x.e.clock.wait(700);
  const c = x.cls('rm__ck')[0]; x.i.fire(c, 'touchstart', { x: 100, y: 700 }); x.i.fire(c, 'touchmove', { x: 114, y: 700 }); x.i.fire(c, 'touchend', { x: 114, y: 700 }); await x.e.clock.wait(100); assert.strictEqual(x.i.self.data.snack, 2); clean(x);
});
it('球、饼干、摸、戳、拎、问答', async () => {
  const x = open({ data: { leg: null, anchor: 1 } }); await hear(x); await x.e.clock.wait(2000); assert(!x.cls('rm__part').length && !x.cls('rm__thing').length && !x.drawn.length); const S = require('../lines.js').SAY;
  const b = x.cls('rm__ball')[0]; x.i.fire(b, 'touchstart', { x: 40, y: 700 }); x.i.fire(b, 'touchend', { x: 40, y: 700 }); await x.e.clock.wait(100); assert(x.drawn.some(q => q.id === 'ball'), '球没飞'); await x.e.clock.wait(5000); assert(!x.i.self.data.ballOut); assert(!x.drawn.some(q => q.id === 'ball'), '球没收走'); assert(x.i.said.some(t => S.fetch.includes(t)));
  for (let i = 0; i < 4; i++) { const c = x.cls('rm__ck')[0]; x.i.fire(c, 'touchstart', { x: 100, y: 700 }); x.i.fire(c, 'touchend', { x: 100, y: 700 }); await x.e.clock.wait(2200); } assert.strictEqual(x.i.self.data.snack, 0); assert(x.i.said.includes(S.full[0]));
  const c = x.i.self.body(), at = k => ({ x: c.x, y: c.bottom - c.h * k }), tap = p => { x.i.fire(stage(x), 'touchstart', p); x.i.fire(stage(x), 'touchend', p); }; const gap = () => x.e.clock.wait(1700);   /* 网页里手碰出来的话 700 毫秒内只说第一句，所以隔开点；跳起来也要等它落下 */
  tap(at(.5)); assert(S.poke.includes(x.i.said.at(-1))); tap(at(.9)); assert(S.poke.includes(x.i.said.at(-1)), '太密了还换句'); await gap(); tap(at(.9)); assert(S.head.includes(x.i.said.at(-1))); await gap(); tap(at(.1)); assert(S.foot.includes(x.i.said.at(-1)));
  x.i.fire(stage(x), 'touchstart', at(.5)); await x.e.clock.wait(400); assert(S.lift.includes(x.i.said.at(-1)), '没拎起来'); await x.e.clock.wait(900); x.i.fire(stage(x), 'touchend', at(.5)); await x.e.clock.wait(1500); assert([...S.land, ...S.drop].includes(x.i.said.at(-1)));
  const all = require('../lines.js').asks(x.i.self.ctx()), seen = new Set(), id = q => q.at['data-id']; assert(all.length >= 11); for (let i = 0; i < all.length; i++) { const q = x.cls('rm__ask').find(q => !seen.has(id(q))); assert(q, '轮不到新的：' + [...seen]); seen.add(id(q)); x.i.tap(q); await x.e.clock.wait(6000); } assert(x.i.said.some(t => t === '我叫{pet}。')); clean(x);
});
it('会动的东西每一样：路上、小游戏里都交得出图和层，没有坏数；图取不到也走得完', async () => {
  const { PARTS } = require('../parts.js'), { VERB } = require('../lines.js'), bad = v => /null|NaN/.test(JSON.stringify(v, (k, q) => k === 'alpha' && q == null || k === 'img' ? 0 : q));
  for (const thing of Object.keys(PARTS)) for (const net of [undefined, () => ({ ms: 20, fail: true })]) { const x = open({ data: { leg: leg('strike', { thing, m: 60, got: true }), anchor: 1, seed: 5, art: { base: 'x' } } }, net && { net }); await x.e.clock.wait(1500); const q = x.drawn.find(q => q.id === 'prop'); assert(q && q.src.endsWith('o-' + thing + '@30.webp'), thing); assert.strictEqual(q.layers.length > 0, PARTS[thing].l.length > 0, thing + ' 的层'); q.layers.forEach(e => assert(!e.img && fs.existsSync(path.join(XCX, '../tools/run-assets/pet-props', e.src.slice(2))), thing + ' 没有这一层的图 ' + e.src)); assert(!bad(x.drawn), thing + JSON.stringify(x.drawn)); const b = x.i.self.propBox(); assert(b.w > 20 && b.h > 20, thing);
    x.i.props({ data: Object.assign(arrive({ thing }), {}) }); await x.e.clock.wait(3500); const p = x.i.self.propBox(); x.i.fire(stage(x), 'touchstart', { x: p.left + p.w / 2, y: p.top + p.h * .2 }); x.i.fire(stage(x), 'touchend', { x: p.left + p.w / 2, y: p.top + p.h * .2 }); await x.e.clock.wait(60); assert(x.i.self.gs, thing + ' 点它没开始'); await win(x); assert(x.i.self.data.end, thing + ' 没走完'); assert(!bad(x.drawn), thing); clean(x); }
});
it('开始玩就转到这个玩法的角度：先盖上新的再撤旧的，图没到就停在旧角度，减弱动态直接换', async () => {
  const tag = q => +q.src.match(/@(\d+)\.webp$/)[1], prop = x => x.drawn.find(q => q.id === 'prop'), whole = q => (q.layers || []).filter(e => e.w === 1 && e.x === .5), art = { base: 'x' };
  for (const [play, want] of [['strike', 0], ['toss', 0], ['turn', 15], ['code', 15], ['pose', 30]]) for (const reduced of [false, true]) {
    const x = open({ reduced, data: Object.assign(arrive({ thing: 'mailbox', play }), { art }) }); await x.e.clock.wait(3500); assert.strictEqual(tag(prop(x)), 30, play + ' 到站'); x.i.self.start(); let n = 0, m = 0, k = 0;
    for (let i = 0; i < 40; i++) { await x.e.clock.wait(33); const q = prop(x), o = whole(q); assert((q.alpha == null ? 1 : q.alpha) === 1 && o.length < 2, play + ' 底下那张淡了'); if (q.sk) m++; k = o.length ? k + 1 : 0; assert(k < 3, play + ' 重影拖了 ' + k + ' 帧'); if (o.length) { n++; assert(!reduced, '减弱动态不该叠'); if (tag(q) < tag(o[0])) assert(o[0].under, '旧的盖在新的上面'); } }
    assert.strictEqual(tag(prop(x)), want, play); assert(!whole(prop(x)).length, play + ' 旧的没撤'); assert(reduced || want === 30 || m > 4, play + ' 没有转的过程'); x.i.self.over({ win: true }); await x.e.clock.wait(2500); assert.strictEqual(tag(prop(x)), 0, play + ' 玩完'); clean(x);
  }
  const x = open({ data: Object.assign(arrive({ thing: 'mailbox', play: 'strike' }), { art }) }, { net: u => /@(0|15)\.webp/.test(String(u && u.url || u)) ? { ms: 20, fail: true } : { ms: 20 } }); await x.e.clock.wait(3500); x.i.self.start(); await x.e.clock.wait(1500); assert.strictEqual(tag(prop(x)), 30, '图没到就换了'); assert(!whole(prop(x)).length); clean(x);
});
it('掉了图的时候十四个小游戏都不报错', async () => { const X = require('./extra-demo.js').LEG; for (const p of Object.keys(LEG).concat(Object.keys(X))) for (const reduced of [false, true]) { const x = open({ reduced, data: { leg: Object.assign({ play: p, stop: 3, m: 0, m0: 300, arrived: true, got: true, carry: 'card' }, LEG[p] || X[p]), seed: 4, art: null } }, { net: () => ({ ms: 20, fail: true }) }); await x.e.clock.wait(1500); x.i.self.start(); await x.e.clock.wait(4000); clean(x); x.i.self.shut(); assert.strictEqual(x.e.clock.count(), 0, p); } });
it('页面藏起来：钟停住，回来接着走', async () => { const x = open({ data: arrive() }); await x.e.clock.wait(2500); x.i.tap(x.cls('rm__part')[0]); await x.e.clock.wait(500); x.i.page('hide'); const t = x.i.self.gs.t; assert.strictEqual(x.e.clock.count(), 0); await x.e.clock.wait(9000); assert.strictEqual(x.i.self.gs.t, t); x.i.page('show'); await x.e.clock.wait(500); assert(x.i.self.gs.t > t + 300 && x.i.self.gs.t < t + 700); clean(x); });
it('reduced：流程不少，示范是不动的', async () => { const x = open({ reduced: true, data: { leg: leg('strike', { m: 100 }), anchor: 1 } }); await x.e.clock.wait(4000); assert(x.cls('rm__held').length); assert(x.cls('rm__held')[0].at.class.includes('is-demo')); assert(x.cls('rm--reduced').length); clean(x); });
it('五个宠物、没有 run、空 data 都不出错', async () => { for (const pet of ['peng', 'douya', 'gudu', 'mashu', 'mian', '']) { const x = open({ pet, run: null, data: null }); await x.e.clock.wait(3000); assert(x.cls('rm__asks').length); clean(x); } });
it('同屏只有一块画布，没有网络请求', async () => { const x = open({ data: arrive() }); await x.e.clock.wait(3000); assert(x.e.wmax <= 1, '画布 ' + x.e.wmax); assert(!x.e.calls.length); });
/* ---- 拎、扔、溜达、睡（M4-g） ---- */
const SAYS = require('../lines.js').SAY, road = o => ({ data: { leg: leg('strike', Object.assign({ m: 300, got: true }, o)), anchor: 1, art: { base: 'x' } } });
const mid = (x, k) => { const b = x.i.self.body(); return { x: b.x, y: b.bottom - b.h * (k == null ? .6 : k) }; }, fire = (x, t, p) => x.i.fire(stage(x), 'touch' + t, p), press = (x, p) => { fire(x, 'start', p); fire(x, 'end', p); };
async function grab(x, up) { const p = mid(x); fire(x, 'start', p); await x.e.clock.wait(400); assert(x.i.self.touch.up, '没拎起来'); for (let i = 0; i < 20; i++) { p.y -= up / 20; fire(x, 'move', Object.assign({}, p)); await x.e.clock.tick(16); } for (let i = 0; i < 8; i++) { fire(x, 'move', Object.assign({}, p)); await x.e.clock.tick(16); } return p; }
/* 记下它做过的动作和走过的地方 */
const track = x => { const l = [], t = x.i.self.tell; x.i.self.tell = function (m, ...a) { if (/^(act|pose|to|fling)$/.test(m)) l.push([m, ...a]); return t.call(this, m, ...a); }; return l; };
/* 没卡住：它可能刚好自己溜达去了，等它回来；最多等五秒 */
const free = async (x, w) => { const c = x.i.self; for (let i = 0; i < 160 && (c.air || c.playing || c.out); i++) await x.e.clock.tick(33); assert(!c.air && !c.playing && !c.touch && !c.out, (w || '') + '卡住了'); clean(x); };
it('从高处放下：难过 1.1 秒说摔疼；提到旁边放下：自己走回来', async () => {
  const x = open(road()); await hear(x); await x.e.clock.wait(2500); const l = track(x), p = await grab(x, 340); await x.e.clock.wait(800); fire(x, 'end', p); await x.e.clock.wait(1500); assert(SAYS.drop.includes(x.i.said.at(-1)), x.i.said.at(-1)); assert(l.some(q => q[1] === 'sad' && q[2] === 1100)); await free(x);
  await x.e.clock.wait(1500); const q = await grab(x, 60); for (let i = 0; i < 8; i++) { q.x += 12; fire(x, 'move', Object.assign({}, q)); await x.e.clock.tick(16); } for (let i = 0; i < 8; i++) { fire(x, 'move', Object.assign({}, q)); await x.e.clock.tick(16); } fire(x, 'end', q); await x.e.clock.wait(2500); assert(l.some(z => z[0] === 'to' && z[2].home), '没回家'); assert(Math.abs(x.i.self.tell('at').x) < .1); await free(x);
});
it('甩着松手飞出去；甩完停稳再松手直着落下（真手机停住以后不再报位置）', async () => {
  for (const [still, moves] of [[0, 0], [300, 0], [300, 1]]) { const x = open(road()); await x.e.clock.wait(2500); const l = track(x), p = await grab(x, 120); for (let i = 0; i < 8; i++) { p.x += 14; fire(x, 'move', Object.assign({}, p)); await x.e.clock.tick(16); } for (let i = 0; i < still / 16; i++) { if (moves) fire(x, 'move', Object.assign({}, p)); await x.e.clock.tick(16); }
    const at = x.i.self.tell('at').x; fire(x, 'end', p); const f = l.filter(q => q[0] === 'fling').at(-1); still ? assert.deepStrictEqual([Math.abs(f[1]), Math.abs(f[2])], [0, 0]) : assert(f[1] > 500, '没甩出去 ' + f[1]); await x.e.clock.wait(260); const d = Math.abs(x.i.self.tell('at').x - at); assert(still ? d < .06 : d > .12, still + ' 横着走了 ' + d); await free(x); }
});
it('拎着、飞着的时候：页面藏起来、取消、关掉、换主题、换宠物、戳它，都不卡住', async () => {
  for (const when of ['拎着', '飞着']) for (const what of ['hide', 'cancel', 'shut', 'look', 'pet', 'tap']) {
    const x = open(road()); await x.e.clock.wait(2500); const ends = [], t = x.i.self.tell; x.i.self.tell = function (m, ...a) { const r = t.call(this, m, ...a); if (m === 'fling') { const o = { v: 'none' }; ends.push(o); Promise.resolve(r).then(v => { o.v = v; }); } return r; };
    const p = await grab(x, 200); if (when === '飞着') { fire(x, 'end', p); await x.e.clock.wait(60); assert(x.i.self.air, '没在飞'); }
    if (what === 'hide') { x.i.page('hide'); await x.e.clock.wait(3000); x.i.page('show'); } else if (what === 'cancel') fire(x, 'cancel', p); else if (what === 'shut') { x.i.self.close(); x.i.props({ show: false }); await x.e.clock.wait(50); assert.strictEqual(x.e.clock.count(), 0, what); x.i.props({ show: true }); } else if (what === 'look') x.i.props({ look: 'stardust' }); else if (what === 'pet') x.i.props({ pet: 'mian', run: null }); else press(x, mid(x, .5));
    await x.e.clock.wait(200); if (x.i.self.touch) fire(x, 'end', p); await x.e.clock.wait(9000); ends.forEach(o => assert.notStrictEqual(o.v, 'none', when + what + ' fling 没有结果')); if (!(what === 'shut' && when === '拎着')) assert(ends.length, when + what + ' 没松手'); await free(x, when + what); const a = x.i.self.tell('at'); assert(Math.abs(a.x) < .15 && a.near > .8, when + what + ' 没回家 ' + JSON.stringify(a)); }
});
it('走着点别处马上改道；飞着点地，落地就过去；到了站点地不走', async () => {
  const x = open(road()); await x.e.clock.wait(2500); const l = track(x), tos = () => l.filter(q => q[0] === 'to'); press(x, { x: 60, y: 430 }); await x.e.clock.wait(400); assert(x.i.self.tell('at').x < -.05); press(x, { x: 330, y: 470 }); assert.strictEqual(tos().length, 2); assert(tos()[1][1].x > .3); await x.e.clock.wait(700); assert(x.i.self.tell('at').x > .1, '没改道'); await x.e.clock.wait(4000); assert.strictEqual(tos().length, 3); assert(tos()[2][2].home); await free(x);
  const p = await grab(x, 200); fire(x, 'end', p); await x.e.clock.wait(60); press(x, { x: 60, y: 440 }); const n = tos().length; await x.e.clock.wait(1200); assert(tos().length > n && tos()[n][1].x < -.3, '落地没过去'); await x.e.clock.wait(5000); await free(x);
  const y = open({ data: arrive() }); await y.e.clock.wait(5000); const k = track(y); press(y, { x: 330, y: 660 }); await y.e.clock.wait(500); assert(!k.some(q => q[0] === 'to')); clean(y);
});
it('自己溜达：闲够五秒才会，平均八秒一趟，走了就回；减弱动态不溜达', async () => {
  { let n = 0, sum = 0; const x = open(road()); await x.e.clock.wait(2500); const l = track(x); for (let i = 0; i < 60; i++) { x.i.self.last = x.i.self.k.now(); const t0 = x.i.self.last; l.length = 0; while (!l.some(q => q[0] === 'to' && !q[2].home)) { await x.e.clock.tick(33); if (x.i.self.k.now() - t0 > 90000) break; } const w = x.i.self.k.now() - t0 - 5000; assert(w > -40, '没闲够 ' + w); sum += w; n++; while (x.i.self.playing || x.i.self.out) await x.e.clock.tick(33); } const avg = sum / n / 1000; assert(avg > 5.8 && avg < 11.5, '平均 ' + avg); clean(x); }
  { const x = open(Object.assign({ reduced: true }, road())); await x.e.clock.wait(2500); const l = track(x); await x.e.clock.wait(60000); assert(!l.some(q => q[0] === 'to')); }
});
it('四十秒没人碰就睡；手按着还睡，点一下松手才醒；到了站不睡', async () => {
  const x = open(road()); await hear(x); await x.e.clock.wait(2500); const l = track(x), slept = () => l.filter(q => q[1] === 'sleep').length; await x.e.clock.wait(36000); assert.strictEqual(slept(), 0, '睡早了'); await x.e.clock.wait(4000); assert.strictEqual(slept(), 1); const n = l.length, p = mid(x, .85); fire(x, 'start', p); await x.e.clock.wait(150); assert.strictEqual(l.length, n, '手刚按下就醒'); fire(x, 'end', p); await x.e.clock.wait(60); assert.deepStrictEqual(l.at(-1).slice(0, 2), ['act', 'idle']); assert(!x.i.said.some(t => SAYS.wake.includes(t))); clean(x);
  const y = open({ data: arrive() }); await y.e.clock.wait(3000); const k = track(y); await y.e.clock.wait(45000); assert(!k.some(q => q[1] === 'sleep')); clean(y);
});
it('问一句：先想 450 毫秒再答，连点只算一次；在外面先回来再做动作', async () => {
  const x = open(road()); await hear(x); await x.e.clock.wait(3000); const l = track(x), a = () => x.cls('rm__ask').find(n => n.at['data-id'] === 'spin'); x.i.said.length = 0; x.i.tap(a()); x.i.tap(a()); assert.deepStrictEqual(x.i.said, ['…']); await x.e.clock.wait(500); assert.deepStrictEqual(x.i.said, ['…', '看好了！']); assert(l.some(q => q[1] === 'cheer' && q[2] === 1900));
  await x.e.clock.wait(3000); l.length = 0; press(x, { x: 60, y: 430 }); await x.e.clock.wait(500); assert(!a(), '问过的没换掉'); x.i.self.ask({ currentTarget: { dataset: { id: 'spin' } } }); await x.e.clock.wait(3000); const h = l.findIndex(q => q[0] === 'to' && q[2].home), c = l.findIndex(q => q[1] === 'cheer'); assert(h >= 0 && c > h, JSON.stringify(l)); await free(x);
});
/* ---- 吊牌、问话送的东西、走完一章、另外四只说的话（M4-j） ---- */
it('吊牌：手里、地上画的是同一块，按钮里转成图；转不出来就写名字', async () => {
  const name = '小铃铛', part = 'tag:' + name, x = open({ data: { leg: leg('strike', { m: 100, part }), anchor: 1, art: { base: 'x' } } }), url = c => { const s = c.i.self.sp, t = s.tag; s.tag = function (...a) { const q = t.apply(this, a); q.toDataURL = () => 'data:' + a.join(); return q; }; };
  url(x); await x.e.clock.wait(6000); const q = x.drawn.find(q => q.id === 'part'); assert(q && q.img && !q.src, '手里不是吊牌'); assert.strictEqual(q.img.width / q.img.height, 1.5); x.i.tap(x.cls('rm__held')[0]); await x.e.clock.wait(100); assert.deepStrictEqual(x.acts('pet.take')[0].d.payload, { stop: 3, part, art: 'data:' + name + ',pic' }); assert.strictEqual(x.i.self.data.part.src, 'data:' + name + ',pic'); assert.strictEqual(x.i.self.data.part.label, name); clean(x);
  const y = open({ data: { leg: leg('catch', { m: 0, arrived: true, got: true, item: part }), seed: 9, art: { base: 'x' } } }); await y.e.clock.wait(2500); y.i.self.start(); await y.e.clock.wait(2500); assert(y.drawn.some(q => q.img && q.img.width === 300), '接的不是吊牌'); assert(!y.drawn.some(q => /tag/.test(q.src || ''))); clean(y);
  const z = open({ data: arrive({ part }) }); z.i.self.sp.tagUrl = () => ''; await z.e.clock.wait(300); z.i.self.tray(); assert.strictEqual(z.i.self.data.part.src, ''); assert(z.i.text().includes(name)); clean(z);
  const w = open({ data: arrive({ thing: null, word: '剪刀', part: '' }) }); url(w); await w.e.clock.wait(300); w.i.self.tray(); assert.strictEqual(w.i.self.data.part.src, 'data:剪刀,pic'); clean(w);
});
const talkTo = (o, p) => open(Object.assign({ data: arrive(Object.assign({ play: 'ask', thing: 'radio', part: '', ask: { open: '谁？', items: [{ q: '甲', say: '一' }, { q: '坏的' }, { q: '丙', say: '三', back: [{ t: '嗯', say: '好' }] }] } }, o)) }, p));
const pickOne = async (x, i) => { /* 它想的那半秒，那排话还摆着但点了不算（同网页），等它想完再点 */ for (let n = 0; n < 200 && (!x.cls('rm__opt').length || x.i.self.gs && x.i.self.gs.st === 'think'); n++) await x.e.clock.tick(33); x.i.tap(x.cls('rm__opt')[i]); x.i.tap(x.cls('rm__opt')[i] || stage(x)); await x.e.clock.wait(100); };
it('问话：每问一句发一次 pet.ask，i 是原来第几句；反问的选项不算', async () => {
  const x = talkTo(); await x.e.clock.wait(1500); x.i.self.start(); await pickOne(x, 1); assert.deepStrictEqual(x.acts('pet.ask').map(q => q.d.payload), [{ stop: 3, i: 2 }]); await pickOne(x, 0); assert.strictEqual(x.acts('pet.ask').length, 1, '反问也发了'); await pickOne(x, 0); assert.deepStrictEqual(x.acts('pet.ask').at(-1).d.payload, { stop: 3, i: 0 });
  await pickOne(x, 0); assert.strictEqual(x.acts('pet.ask').length, 2, '「聊完了」也发了'); await x.e.clock.wait(3000); assert(x.i.self.data.end && x.i.self.data.end.win, '没有接口就聊不完'); clean(x);
  const y = talkTo({ stop: null }); await y.e.clock.wait(1500); y.i.self.start(); await pickOne(y, 0); assert.strictEqual(y.acts('pet.ask').length, 0); assert(y.i.self.gs.log.length > 1); clean(y);
});
it('问话送东西：回来演一次；别站的、答对送的不演；原来就有的不演；收起时回来的不补', async () => {
  const gift = o => ({ run: Object.assign({}, RUN, { items: [Object.assign({ stop: 3, from: 'ask', id: 'cake', in: 'bag', name: '桂花糕', stat: 'sta', d: 2 }, o)] }) }), toast = x => x.i.self.data.toast;
  const x = talkTo(); await x.e.clock.wait(1500); x.i.self.start(); await pickOne(x, 0); x.i.props(gift({ stop: 2 })); assert(!toast(x)); x.i.props(gift({ from: undefined, id: 'z' })); assert(!toast(x)); x.i.props(gift()); assert.strictEqual(toast(x), '拿到桂花糕'); await x.e.clock.wait(2600); assert(!toast(x)); x.i.props(gift({ in: 'wait' })); assert(!toast(x), '演了两次'); await pickOne(x, 0); x.i.props(gift({ d: 1 })); assert(!toast(x)); clean(x);
  const y = talkTo({}, gift()); await y.e.clock.wait(1500); y.i.self.start(); await pickOne(y, 0); y.i.props(gift({ d: 1 })); assert(!toast(y)); assert.strictEqual(y.acts('pet.ask').length, 1); clean(y);
  const z = talkTo(); await z.e.clock.wait(1500); z.i.self.start(); await pickOne(z, 0); z.i.self.close(); z.i.props(Object.assign({ show: false }, gift())); z.i.props({ show: true }); await z.e.clock.wait(500); z.i.props(gift({ d: 1 })); assert(!toast(z)); clean(z);
  const w = talkTo(); await w.e.clock.wait(1500); w.i.self.start(); await pickOne(w, 0); w.i.props(gift({ name: '一张很旧很旧的船票' })); assert.strictEqual(Array.from(toast(w)).length, 8); clean(w);
});
it('走完一章：三句都答得上，边说边做说话的动作', async () => {
  const x = open({ data: { leg: null, over: true, anchor: 1 } }); await hear(x); await x.e.clock.wait(4000); const l = track(x);
  for (const [id, t] of [['what', '这一段走完了，歇会儿？'], ['far', '这一章走完啦。'], ['where', '这一章走完啦。']]) { assert(require('../lines.js').asks(x.i.self.ctx()).some(q => q.id === id), id); l.length = 0; x.i.self.ask({ currentTarget: { dataset: { id } } }); await x.e.clock.wait(3000); assert.strictEqual(x.i.said.at(-1), t); assert(l.some(q => q[0] === 'act' && q[1] === 'talk'), id); } clean(x);
});
it('豆芽、咕嘟、麻薯、绵绵：走完全部问答和反应，不说阿蓬才有的角和长毛', async () => {
  const W = require('../lines.js'), KEEP = { mian: ['嘿，别压角。'] };   /* 绵绵这一句 pets.js 没换（业主点过头，不改），写在这里等业主再看一眼 */
  for (const pet of ['douya', 'gudu', 'mashu', 'mian']) for (const data of [{ leg: leg('strike', { m: 300, got: true }), voice: 'on' }, { leg: null, over: true }]) {
    const x = open({ run: Object.assign({}, RUN, { pet }), data: Object.assign({ anchor: 1, art: { base: 'x' } }, data) }), heard = new Set(), tell = x.i.self.tell; x.i.self.tell = function (m, a, ...r) { if (m === 'say') heard.add(a); return tell.call(this, m, a, ...r); }; await x.e.clock.wait(4000);
    for (const q of W.asks(x.i.self.ctx())) { x.i.self.ask({ currentTarget: { dataset: { id: q.id } } }); await x.e.clock.wait(6000); } const n = heard.size; assert(n > 10, pet + ' 只听到 ' + n); [...W.all(), ...Object.keys(W.SAY).flatMap(k => W.SAY[k])].forEach(t => x.i.self.speak([t])); assert(heard.size > n + 60);
    const bad = [...heard].filter(t => (pet === 'mian' ? /角|长毛|头发|梳/ : /角|毛|头发|梳/).test(t)); assert.deepStrictEqual(bad, KEEP[pet] || [], pet); assert(![...heard].some(t => /\{pet\}|\{friend\}|阿蓬/.test(t) && t !== '我记住了，回头讲给阿蓬听。'), pet)   /* 只有「讲给伙伴听」那句会提到阿蓬 */; clean(x);
  }
});
/* ---- 路上那一段（M4-n） ---- */
const told = x => { const l = [], f = x.i.self.tell; x.i.self.tell = function (m, ...a) { l.push([m, ...a, x.e.clock.now]); return f.call(this, m, ...a); }; return l; }, moving = (x, m, o) => x.i.props({ data: { leg: leg('strike', Object.assign({ m }, o)), anchor: 'A' } });
it('到站：走到左边，不是一下子放过去；站好了再欢呼', async () => {
  const x = open({ data: { leg: leg('strike', { m: 24, got: true }), anchor: 'A' } }); await x.e.clock.wait(4500); const l = told(x), x0 = x.i.self.tell('at').x; moving(x, 0, { arrived: true, got: true }); await x.e.clock.wait(60); assert(Math.abs(x.i.self.tell('at').x - x0) < .2, '跳过去了'); await x.e.clock.wait(5000);
  assert(!l.some(q => q[0] === 'put')); const go = l.find(q => q[0] === 'to'), yay = l.find(q => q[0] === 'act' && q[1] === 'cheer'); assert(go && yay && yay.at(-1) - go.at(-1) > 200, '没等走到就欢呼'); assert(Math.abs(x.i.self.tell('at').x + .42) < .06, '没站到左边'); clean(x);
});
it('一米一米地走：攒够一截才挪，不会一直原地踏步', async () => { const x = open({ data: { leg: leg('strike', { m: 300, got: true }), anchor: 'A' } }); await x.e.clock.wait(3000); const l = told(x); for (let m = 299; m > 250; m--) { moving(x, m, { got: true }); await x.e.clock.wait(60); } const n = l.filter(q => q[0] === 'to' && q[1].near < .9).length; assert(n >= 1 && n <= 3, '走了 ' + n + ' 回'); assert(!l.some(q => q[0] === 'road'), '地又往后退了'); clean(x); });
it('球：追的时候戳它一下照样叼回来；拎起来球就回托盘；减弱动态直接有结果', async () => {
  const x = open({ data: { leg: null, anchor: 1 } }), self = x.i.self; await hear(x); await x.e.clock.wait(2000); self.throwBall(0, 1.1); await x.e.clock.wait(300); fire(x, 'start', mid(x)); fire(x, 'end', mid(x)); await x.e.clock.wait(300); assert(self.data.ballOut); await x.e.clock.wait(7000); assert(!self.data.ballOut); assert(x.i.said.some(t => require('../lines.js').SAY.fetch.includes(t)), '没叼回来');
  const n = x.i.said.length; self.throwBall(0, 1.1); await x.e.clock.wait(300); fire(x, 'start', mid(x)); await x.e.clock.wait(500); assert(!self.data.ballOut && !self.bp, '拎起来球还在外面'); fire(x, 'end', mid(x)); await x.e.clock.wait(6000); assert(!x.i.said.slice(n).some(t => require('../lines.js').SAY.fetch.includes(t))); clean(x);
  const y = open({ reduced: true, data: { leg: null, anchor: 1 } }); await hear(y); await y.e.clock.wait(2000); y.i.self.throwBall(0, 1.1); await y.e.clock.wait(50); assert(!y.i.self.data.ballOut && y.i.said.some(t => require('../lines.js').SAY.fetch.includes(t))); clean(y);
});
it('点远处那样东西：说还没到，照样朝它走过去', async () => { const x = open({ data: { leg: leg('strike', { m: 60, got: true }), anchor: 'A' } }); await hear(x); await x.e.clock.wait(7000); const b = x.i.self.propBox(), l = told(x), p = { x: b.left + b.w / 2, y: b.top + b.h - 2 }; fire(x, 'start', p); fire(x, 'end', p); await x.e.clock.wait(100); assert(require('../lines.js').SAY.far.includes(x.i.said.at(-1))); assert(l.some(q => q[0] === 'halo') && l.some(q => q[0] === 'to')); clean(x); });
it('收下以后站在原地挠一下，不会马上走开', async () => { const x = open({ data: { leg: leg('strike', { m: 100 }), anchor: 'A' } }); await x.e.clock.wait(9500); assert(x.cls('rm__held').length); const l = told(x); x.i.tap(x.cls('rm__held')[0]); await x.e.clock.wait(600); assert(l.some(q => q[0] === 'act' && q[1] === 'poke') && !l.some(q => q[0] === 'act' && /^walk/.test(q[1]))); const a = x.i.self.tell('at'); await x.e.clock.wait(600); assert.deepStrictEqual(x.i.self.tell('at'), a, '走开了'); clean(x); });
it('减弱动态：刨出来、收下、到站，一步不少', async () => { const x = open({ reduced: true, data: { leg: leg('strike', { m: 100 }), anchor: 'A' } }); await hear(x); cheers(x); await x.e.clock.wait(3500); assert(x.cls('rm__held').length, '没刨出来'); x.i.tap(x.cls('rm__held')[0]); assert.strictEqual(x.acts('pet.take').length, 1); moving(x, 0, { arrived: true, got: true }); await x.e.clock.wait(1500); assert(!x.i.said.includes('就是这儿！')); assert(!x.i.self.selectComponent('#pet').data.line, '到了气泡没收'); assert.strictEqual(x.cheer, 1, '到了没欢呼'); assert(Math.abs(x.i.self.tell('at').x + .42) < .06); clean(x); });
/* ---- 按下去、读屏（M4-i） ---- */
it('整屏那一层：按到宠物、按到东西才有按下去的样子，空地没有，松手就收', async () => {
  const x = open({ data: arrive() }); await x.e.clock.wait(4000); const hv = () => stage(x).at['hover-class'], b = x.i.self.propBox(), at = { x: b.left + b.w / 2, y: b.top + b.h * .3 };
  fire(x, 'start', { x: 385, y: 830 }); assert.strictEqual(hv(), 'none'); fire(x, 'end', { x: 385, y: 830 }); fire(x, 'start', mid(x)); assert.strictEqual(hv(), 'is-press'); fire(x, 'cancel', mid(x)); assert.strictEqual(hv(), 'none');
  const tall = () => x.drawn.find(q => q.id === 'prop').sy, h0 = tall(); fire(x, 'start', at); assert.strictEqual(hv(), 'is-press'); await x.e.clock.wait(150); assert(tall() < h0 * .97, '东西没压扁'); fire(x, 'cancel', at); await x.e.clock.wait(300); assert.strictEqual(tall(), h0); clean(x);
});
it('读屏：念的是这一只自己的名字，要做的事写得出来，没有空着的', async () => {
  const lab = (x, c) => x.cls(c)[0].at['aria-label'];
  for (const [pet, name] of [['peng', '阿蓬'], ['mian', '绵绵']]) { const x = open({ run: Object.assign({}, RUN, { pet }), data: arrive() }); await x.e.clock.wait(2500); assert.strictEqual(lab(x, 'rm__poke'), '戳一下' + name); assert.strictEqual(lab(x, 'rm__part'), '把指针装上去'); assert.strictEqual(lab(x, 'rm__ck'), '喂一块饼干，还有 3 块'); x.i.find(n => n.at['aria-label'] != null).forEach(n => assert(String(n.at['aria-label']).trim() && !/undefined|null|NaN/.test(n.at['aria-label']), n.at.class)); clean(x); }
  const y = open({ data: arrive({ play: 'ask', thing: 'radio', part: '', ask: require('./extra-demo.js').ASK }) }); await y.e.clock.wait(2500); assert.strictEqual(lab(y, 'rm__part'), '跟收音机聊聊'); clean(y);
});
/* node comp.test.js 0/3：只跑三份里的第 0 份；不写就全跑。ONLY=几个字 只跑名字里有它的 */
const [PART, OF] = (process.argv[2] || '0/1').split('/').map(Number);
(async () => { let bad = 0; for (const [n, f] of list.filter((q, i) => i % OF === PART && (!process.env.ONLY || q[0].includes(process.env.ONLY)))) { try { await f(); console.log('过\t' + n); } catch (e) { bad++; console.log('没过\t' + n + '\t' + String(e.stack || e).split('\n').slice(0, 3).join(' | ')); } } process.exit(bad ? 1 : 0); })();
