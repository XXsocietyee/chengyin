'use strict';
// 残笔的逻辑自测：node tests/playrun/spell-2/stub.test.js。画布是假的，但轮廓真的填（奇偶），字是一个「十」。
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { fakeCanvas } = require('../m5-1/fake-canvas.js');

/** 在假画布上加一支会填多边形的笔 */
function canvas(w, h) {
  const cv = fakeCanvas(w, h), old = cv.getContext('2d');
  if (!old) return cv;
  let rings = [], on = null;
  const c = Object.assign({}, old, {
    beginPath() { rings = []; }, moveTo(x, y) { rings.push([[x, y]]); }, lineTo(x, y) { if (rings.length) rings[rings.length - 1].push([x, y]); }, closePath() {},
    fill(rule) { assert.equal(rule, 'evenodd'); on = rings; },
    getImageData(x, y, W, H) {
      if (!on) return old.getImageData(x, y, W, H);
      const d = new Uint8ClampedArray(W * H * 4);
      for (let j = 0; j < H; j++) { const X = []; on.forEach((r) => r.forEach((p, i) => { const q = r[(i + 1) % r.length], Y = j + 0.5; if (p[1] > Y !== q[1] > Y) X.push(p[0] + (Y - p[1]) / (q[1] - p[1]) * (q[0] - p[0])); })); X.sort((a, b) => a - b); for (let k = 0; k + 1 < X.length; k += 2) for (let i = Math.max(0, Math.round(X[k])); i < Math.min(W, X[k + 1]); i++) d[(j * W + i) * 4 + 3] = 255; }
      return { data: d, width: W, height: H };
    },
  });
  cv.getContext = (t) => (t === '2d' ? c : null);
  return cv;
}
global.wx = { createOffscreenCanvas: (o) => canvas(o.width, o.height), canvasToTempFilePath: (o) => o.success({ tempFilePath: 'tmp://a.png' }) };

const C = path.resolve(__dirname, '../../../pages/playrun/components');
const contract = require(path.join(C, 'q-shell/contract.js')), judge = require('../m5/fake-judge.js');
const { Clock } = require(path.join(C, 'q-kit/clock.js')), { Play } = require(path.join(C, 'q-spell/draw.js')), { Model } = require(path.join(C, 'q-spell/model.js')), demo = require(path.join(C, 'q-spell/demo.js'));
const AREA = { w: 390, h: 844, top: 230, bottom: 804, dpr: 2 }, RUN = { run: { enabled: true, judge: null }, stop: 2 };
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'];

function open(kit, look, extra) {
  const ex = extra || RUN, data = contract.question(kit, look, ex), log = [], clock = Clock();
  const play = Play({ canvas: canvas(10, 10), webgl: false, data, area: AREA, look, pal: 'default', reduced: false, clock, out: { set() {}, fire: (n, d) => log.push([n, d]) } });
  play.apply('play', contract.receipt(kit, data, ex));
  const S = play.state(), W = S.B.RW, t = { play, data, clock, S, answers: () => log.filter((e) => e[0] === 'answer') };
  t.pick = (ch) => play.tiles.tap(play.model.tiles.findIndex((b) => b.t === ch && !b.v));
  /** 一格里的墨：[缺口里, 缺口外] */
  t.ink = (n) => { const v = play.model.vs[n], r = [0, 0]; for (let y = 0; y < S.B.ch; y++) for (let x = 0; x < S.B.cw; x++) { const i = (v.y + y) * W + v.x + x; r[S.m.v[i] < 0 ? 0 : 1] += S.m.g[i] > 0.3 ? 1 : 0; } return r; };
  t.outer = (n) => { const v = play.model.vs[n]; let s = ''; for (let y = 0; y < S.B.ch; y += 2) for (let x = 0; x < S.B.cw; x += 2) { const i = (v.y + y) * W + v.x + x; if (S.m.v[i] >= 0) s += S.m.g[i] > 0.3 ? 1 : 0; } return s; };
  let s = ex;
  t.judge = () => { s = judge.check(s, contract.submit(data, t.answers().at(-1)[1].answer).payload, '渡口'); const r = contract.receipt(kit, data, s); play.apply(r.all ? 'right' : 'wrong', r); return r; };
  return t;
}

for (const look of LOOKS) {
  test(`${look}：残笔在外、放的字在里；判错不变；拿回来残笔还在；对了换成整个字`, () => {
    const t = open(demo.PORT, look);
    t.clock.adv(1);
    const was = [t.outer(0), t.outer(1)];
    [0, 1].forEach((n) => { assert.equal(t.ink(n)[0], 0, '缺口里是空的'); assert.ok(t.ink(n)[1] > 200, '外面有残笔'); });
    assert.deepEqual(t.play.model.vs.map((v) => v.o), demo.PORT.slots.map((s) => s.stub.o), '偏向用服务器给的');
    t.pick('渡'); t.pick('头');
    assert.ok(t.ink(1)[0] > 200);
    assert.deepEqual([t.outer(0), t.outer(1)], was, '放了字外面还是残笔');
    t.play.tapGap(0); t.clock.adv(2);
    const lit = () => t.S.m.co.filter((c) => c.t0 >= 0).length, n0 = lit();
    assert.deepEqual(t.judge().wrong, ['1']);
    t.clock.adv(3);
    assert.deepEqual([t.outer(0), t.outer(1)], was);
    if (look === 'cyber') assert.ok(n0 > 0 && lit() === n0, '灯不灭');
    t.play.tapGap(1);
    assert.equal(t.ink(1)[0], 0);
    assert.equal(t.outer(1), was[1], '拿回来残笔还在');
    t.pick('口'); t.play.tapGap(1); t.clock.adv(2);
    assert.ok(t.judge().all);
    assert.notEqual(t.outer(1), was[1], '对了以后换成整个字');
    t.play.free();
  });
  test(`${look}：没有残笔的老题，缺口看得见，照样做得完`, () => {
    const t = open(demo.KIT, look);
    t.clock.adv(1);
    if (look === 'cyber') assert.ok(t.S.m.co.length >= 2, '灯牌上每个空有一圈没亮的管子');
    t.pick('渡'); t.pick('口'); t.play.tapGap(0); t.clock.adv(2);
    assert.equal(t.answers().length, 1);
    assert.ok(t.judge().all);
    t.play.free();
  });
}

test('缺口的边和网页同一条；毛边缩进椭圆里的那一条，露着的笔画顺着续进去，不露白', () => {
  for (const kit of [demo.PORT, demo.BOARD2]) {
    const t = open(kit, 'paper'), { B, m } = t.S, { fb } = require(path.join(C, 'q-kit/u.js'));
    let thin = 0, ink = 0;
    t.play.model.vs.forEach((v) => {
      for (let y = 0; y < B.ch; y++) for (let x = 0; x < B.cw; x++) {
        const X = v.x + x, Y = v.y + y, dx = x / B.cw - 0.5 - v.o[0], dy = y / B.ch - 0.5 - v.o[1], e = Math.sqrt(dx * dx / 0.152 + dy * dy / 0.14), i = Y * B.RW + X;
        const web = e + (fb(X * 1.1 + v.i * 97, Y * 1.1) - 0.5) * 0.62;   // 原型 kinds/spell/kind.js 的 dist
        assert.equal(m.v[i] < 0, web < 1);
        if (e < 0.93 && web >= 1) { thin += 1; if (m.g[i] > 0.3) ink += 1; }
      }
    });
    assert.ok(thin > 500 && ink > 30, `${thin} ${ink}`);
    t.play.free();
  }
});
test('续的笔画只从露着的那几笔来：同样的残笔，里面本来是什么字都续得一样；没露着的地方不添', () => {
  const { stub } = require(path.join(C, 'q-spell/mat.js')), q = { box: [0, -900, 900, 0], o: [0, 0] }, w = 200, h = 200;
  const bar = [420, -900, 480, -900, 480, -780, 420, -780];   // 顶上露着一小截竖
  const a = stub(Object.assign({ d: [bar] }, q), w, h, 0, q.o);
  const at = (x, y) => a[y * w + x];
  let deep = 0; for (let y = 0; y < h; y++) if (at(100, y) > 0.3) deep = y;
  const cut = 100 - 0.96 * Math.sqrt(0.14) * h;
  assert.ok(deep > cut + 4 && deep < 100, `续到 ${deep}，断口在 ${cut}`);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (at(x, y) > 0.3) assert.ok(Math.abs(x - 100) < 24 && y < 100, `${x},${y} 凭空多了一笔`);
});

test('坏的残笔当没有；提示揭开以后不再画残笔', () => {
  const q = (slots) => contract.question(Object.assign({}, demo.PORT, { slots }), 'paper', RUN), s = demo.PORT.slots;
  assert.equal(Model(q([Object.assign({}, s[0], { stub: { box: [0, 0, 0, 0], o: [0, 0], d: [] } }), s[1]])).vs[0].stub, null);
  assert.equal(Model(q([Object.assign({}, s[0], { stub: { o: [0, 0] } }), s[1]])).vs[0].stub, null);
  const m = Model(q(s));
  assert.ok(m.vs[0].stub);
  m.sync(q([{ i: 0, kind: 'FILLED', ch: '渡' }, s[1]]));
  assert.equal(m.vs[0].stub, null);
  assert.ok(m.vs[1].stub);
});

test('支线（第 0 站）也带残笔', () => {
  const t = open(demo.PORT, 'stardust', { run: { enabled: true, judges: {} }, stop: 0 });
  assert.ok(t.ink(0)[1] > 200);
  t.play.free();
});
