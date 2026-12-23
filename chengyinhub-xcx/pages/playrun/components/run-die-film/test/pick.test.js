const test = require('node:test'), {assert, world, flush, DT, makeFilm, createScene, D, G} = require('./help'), {createPick, SLOW_MS, WARM, FRAMES, KEY} = require('../engine/pick'), {linkDie} = require('../engine/link'), {createPlay} = require('../engine/play');
const store = (v = {}) => ({v, get: k => v[k], set: (k, x) => { v[k] = x; }});
const scene = (o = {}) => createScene({canvas: G.canvas(), W: 390, H: 844, dpr: 2, look: 'stardust', pal: 'default', clock: G.clock(), ...o});
const pick = s => { const why = []; return {why, P: createPick({store: s, onSwap: w => why.push(w)})}; };

test('没有 WebGL、建不起来：换，并记住', () => {
  for (const canvas of [null, {getContext: () => null}, {getContext() { throw new Error('x'); }}]) { const s = store(), {P, why} = pick(s); assert.equal(P.kind, 'gl'); assert.equal(P.watch(scene({canvas}), G.clock()), 'film'); assert.deepEqual(why, ['none']); assert.equal(s.v[KEY], 'film:none'); const q = pick(s); assert.equal(q.P.kind, 'film'); assert.equal(q.P.why, 'none'); }
});
test('太慢才换；前几帧、切后台的不算；跑得动也记住，下次不量', () => {
  const run = ms => { const s = store(), c = G.clock(), {P, why} = pick(s); P.watch(scene(), c); for (let i = 0; i < WARM + 1; i++) c.run(300); for (let i = 0; i < FRAMES; i++) { c.run(ms); if (i === 9) c.run(5000); } return {s, P, why, c}; };
  const a = run(SLOW_MS + 5); assert.deepEqual(a.why, ['slow']); assert.equal(a.s.v[KEY], 'film:slow'); assert.equal(a.c.pending, 0);
  const b = run(SLOW_MS - 5); assert.deepEqual(b.why, []); assert.equal(b.s.v[KEY], 'gl'); const c = G.clock(), q = pick(b.s); q.P.watch(scene(), c); assert.equal(c.pending, 0); q.P.lost(); assert.deepEqual(q.why, ['lost']); q.P.lost(); assert.equal(q.why.length, 1);
});
test('上下文丢了、画的时候出错：换；存不了也不影响', () => {
  const cv = G.canvas(), gl = cv.getContext(); let lost = false; const g2 = new Proxy({}, {get: (o, k) => k === 'isContextLost' ? () => lost : gl[k]}); const x = pick({get() { throw 1; }, set() { throw 1; }}), S = scene({canvas: {getContext: () => g2}, onLost: () => x.P.lost()}); x.P.watch(S, G.clock()); S.tick(16); lost = true; S.tick(16); assert.deepEqual(x.why, ['lost']);
  const y = pick(store()), T = scene(); T.add({draw() { throw new Error('着色器'); }}); y.P.watch(T, G.clock()); T.tick(16); T.tick(16); assert.deepEqual(y.why, ['error']);
});
test('正在滚的时候换：点数不变，只停一次，位置接得上；没到点数也照样', async () => {
  for (let i = 0; i < 60; i++) {
    const S = scene(), W = world(), n = 1 + i % 20, ev = [], K = linkDie(D.makeDie(S)); K.on((k, d) => ev.push([k, d])); await W.tick(300); S.tick(1500); K.throw([.3, -1.3]); S.tick(200 + i * 20); let r = null;
    if (i % 2) K.land(n).then(q => { r = q; }); S.tick(i % 3 * 120); await flush(); if (r) { S.free(); continue; } const p = K.pos; K.swap(o => makeFilm(W.S, o)); S.free(); const q = K.pos; assert.ok(Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) < .3);
    if (!(i % 2)) { await W.tick(500); K.land(n).then(x => { r = x; }); } let t = 0; while (!r && t < 5000) { await W.tick(DT); t += DT; } assert.deepEqual(r, {n, face: n}); await W.tick(200); assert.equal(W.face(K.body), n); assert.equal(ev.filter(e => e[0] === 'settle').length, 1); K.free(); W.S.free();
  }
});
test('别的时候换：停好的还是那个数、那个颜色；拎着接着拎；没回的都回', async () => {
  const S = scene(), W = world(), K = linkDie(D.makeDie(S, {luck: 2}), {luck: 2}), ev = []; S.tick(1500); K.throw(); const p = K.land(14); K.skip(); await p; K.face('19'); S.tick(500); K.glow(true); K.on(k => ev.push(k)); const wait = K.luck(0, {burn: true}); K.swap(o => makeFilm(W.S, o)); assert.equal(await wait, 0); await W.tick(300); assert.equal(W.face(K.body), 14); assert.equal(K.body.drawn.text, '19'); assert.match(K.body.drawn.id, /^ok/); assert.deepEqual(ev, []); assert.equal(await K.land(14), await p);
  const S2 = scene(), W2 = world(), Q = linkDie(D.makeDie(S2)); S2.tick(1500); Q.grab(); Q.carry({x: 280, y: 500}); S2.tick(500); Q.swap(o => makeFilm(W2.S, o)); await W2.tick(600); assert.equal(Q.state, 'held'); assert.ok(Math.abs(Q.at().x - 280) < 8); Q.throw([0, -1]); assert.equal((await W2.until(Q.land(3))).r.face, 3);
});
test('单独一颗走一局：扔、问、滚着换、点数到、停；8 秒没回来收回去再问', async () => {
  const say = [], run = {enabled: true, stateVersion: 1, stat: {luck: 2}}, A = createPlay({run, data: {at: 'mid'}, say: (k, d) => say.push([k, d])}), S = scene(), W = world(); A.stage(S, D.makeDie); S.tick(1500); const c = A.die.at(); A.down(c, 0); A.move({x: c.x + 30, y: c.y - 60}, 40); A.up(); assert.deepEqual(say.find(e => e[0] === 'act')[1], {type: 'roll', payload: {at: 'mid'}});
  S.tick(300); A.stage(W.S, makeFilm); await W.tick(400); const back = {...run, stateVersion: 2, mid: {n: 11}}; A.take(back); A.take(back); await W.tick(4000); assert.deepEqual(say.filter(e => e[0] === 'done').map(e => e[1]), [{n: 11, face: 11}]); A.free();
  const s2 = [], B = createPlay({run, data: {at: 'mid'}, say: (k, d) => s2.push([k, d])}), V = world(); B.stage(V.S, makeFilm); await V.tick(1200); B.cast(); await V.tick(9000); assert.equal(B.st, 'wait'); assert.equal(s2.filter(e => e[1].type === 'refresh').length, 1); B.take(back); B.cast(); assert.equal(s2.filter(e => e[1].type === 'roll').length, 1); await V.tick(4000); assert.equal(s2.pop()[1].n || 11, 11); assert.equal(B.st, 'done'); B.free();
});
