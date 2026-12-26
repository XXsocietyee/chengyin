'use strict';
// 末世进场：交接两半一样、减弱动态和没开掷骰不走这里、不碰 wx、颜色跟掷骰屏对得上。像素级的比对在 artifacts-enter/surv/tools/measure.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const DIR = path.join(__dirname, '../../subpackagePass/enter');
const S = require(path.join(DIR, 'survival.js'));
const { skin, PALS } = { ...require('../../pages/playrun/skins/index.js'), ...require('../../pages/playrun/core/look.js') };

// 假显卡：不画，只把画的时候叫过什么记下来
function fake({ deriv = true, units = 32 } = {}) {
  const log = [], live = new Set(); let id = 0;
  const base = {
    drawingBufferWidth: 585, drawingBufferHeight: 1266, canvas: {},
    getExtension: (n) => (n === 'OES_standard_derivatives' && !deriv ? null : {}), getShaderParameter: () => true, getProgramParameter: (p, k) => (k === 'LINK_STATUS' ? true : p.names.length),
    getParameter: (k) => (k === 'MAX_TEXTURE_SIZE' ? 4096 : units), checkFramebufferStatus: () => 'FRAMEBUFFER_COMPLETE', getShaderInfoLog: () => '', getProgramInfoLog: () => '',
    createShader: () => ({}), shaderSource: (s, t) => { s.t = t; }, attachShader: (p, s) => { p.names = [...new Set([...(p.names || []), ...[...s.t.matchAll(/uniform\s+(?:highp\s+|mediump\s+)?\w+\s+([^;]+);/g)].flatMap((m) => m[1].split(',').map((x) => x.trim().replace(/\[.*/, '')))])]; },
    getActiveUniform: (p, i) => ({ name: p.names[i] }), getUniformLocation: (p, n) => n, getActiveAttrib: () => null,
  };
  ['Texture', 'Buffer', 'Program', 'Framebuffer', 'Renderbuffer'].forEach((k) => {
    base['create' + k] = () => { const o = { id: (id += 1), k }; live.add(o); return o; };
    base['delete' + k] = (o) => { live.delete(o); };
  });
  const gl = new Proxy(base, { get: (o, k) => (k in o ? o[k] : /^[A-Z0-9_]+$/.test(String(k)) ? k : (...a) => { log.push([k, ...a.map((v) => (typeof v === 'string' ? v : v && v.length ? Array.from(v) : v && v.id ? v.k : v))]); }) });
  return { gl, log, live };
}
const ctx = () => new Proxy({}, { get: (o, k) => (k === 'getImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : k === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => {}), set: () => true });
const make = (w, h) => ({ width: w, height: h, getContext: ctx });
const maps = () => Object.fromEntries(S.MAPS.front.map((n) => [n, { width: 4, height: 4 }]));
const opts = (f, more) => ({ gl: f.gl, w: 390, h: 844, dpr: 1.5, make, maps: maps(), rest: () => new Promise((r) => { setImmediate(r); }), page: { canvas: make(585, 1266), boxes: [{ id: 'card0', x: 45, y: 207, w: 300, h: 450 }] }, buddy: { draw: () => 1 }, ...more });
const draws = (f, fn) => { f.log.length = 0; fn(); return JSON.stringify(f.log); };

test('钟：交接在 2640，总长 4910，顺序不乱', () => {
  assert.equal(S.HAND, 2640); assert.equal(S.MS, 4910);
  assert.ok(S.HAND < S.HOLD && S.HOLD < S.LAND && S.LAND < S.SHOW && S.SHOW < S.MS);
});

test('交接两格一样：前半最后一格和后半第一格叫显卡做的事一字不差，画的是路，不是一张纸', async () => {
  for (const pal of [undefined, 'red']) {
    const a = fake(), b = fake(), F = await S.front(opts(a, { pal })), B = await S.back(opts(b, { pal }));
    const x = draws(a, () => F.draw(S.HAND)), y = draws(b, () => B.draw(S.HAND));
    assert.equal(x, y);
    assert.ok(JSON.parse(x).filter((l) => /^draw/.test(l[0])).length > 5);
    assert.notEqual(draws(b, () => B.draw(3200)), y);
  }
});

test('交接前后没有满屏的纸：前后各半秒，每一格都在画路', async () => {
  const a = fake(), b = fake(), F = await S.front(opts(a)), B = await S.back(opts(b));
  for (let t = 2200; t <= 3100; t += 50) { const h = t < S.HAND ? [a, F] : [b, B], l = JSON.parse(draws(h[0], () => h[1].draw(t))); assert.ok(l.some((q) => q[0] === 'uniform3f' && q[1] === 'uO'), `${t}`); }
});

test('手指按着也一样：交接那一格手指不算数', async () => {
  const touch = { down: true, x: 380, y: 100 }, a = fake(), b = fake(), F = await S.front(opts(a, { touch })), B = await S.back(opts(b));
  for (let t = 0; t < S.HAND; t += 16) F.draw(t);
  assert.equal(draws(a, () => F.draw(S.HAND)), draws(b, () => B.draw(S.HAND)));
});

test('盖布：给了前半就从它那儿抄，没给就单备一套，抄完收干净；大小跟画布', async () => {
  const f = fake(), F = await S.front(opts(f)), n = f.live.size, a = await S.cover({ half: F });
  assert.deepEqual([a.width, a.height], [585, 1266]); assert.equal(f.live.size, n);
  const g = fake(), b = await S.cover(opts(g)); assert.deepEqual([b.width, b.height], [585, 1266]); assert.equal(g.live.size, 0);
});

test('同一毫秒画两次一样；倒着放也走得通', async () => {
  const f = fake(), F = await S.front(opts(f));
  F.draw(900); const one = draws(f, () => F.draw(900)); F.draw(1800); F.draw(900);
  assert.equal(draws(f, () => F.draw(900)), one);
});

test('等骰子：一直往前走，满 8 秒不再走、雨接着下，等完接着落地', async () => {
  const f = fake(), B = await S.back(opts(f)); B.draw(S.HOLD);
  const a = draws(f, () => B.wait(500)), b = draws(f, () => B.wait(1000));
  assert.notEqual(a, b);
  B.wait(8000); const c = draws(f, () => B.wait(8000));
  assert.notEqual(draws(f, () => B.wait(20000)), c, '请求慢，等过了 8 秒也不许停住');
  assert.ok(draws(f, () => B.draw(S.LAND)).length > 0);
});

test('减弱动态、没开掷骰、手机给不了：都给回 null，什么也不建', async () => {
  for (const [f, more] of [[fake(), { reduced: true }], [fake(), { diceOn: false }], [fake({ units: 8 }), {}]]) {
    for (const k of ['front', 'cover', 'back']) assert.equal(await S[k](opts(f, more)), null);
    assert.equal(f.live.size, 0);
  }
  assert.equal(await S.front({}), null);
});

test('底图从外面传进来：少一张、坏一张都报「没备好」，什么也不建；后半和盖布只要两张', async () => {
  for (const [k, names] of [['front', S.MAPS.front], ['back', S.MAPS.back], ['cover', S.MAPS.back]]) for (const n of names) for (const bad of [undefined, null, { width: 0, height: 0 }]) {
    const f = fake(), m = maps(); m[n] = bad;
    await assert.rejects(S[k](opts(f, { maps: m })), (e) => e.code === 'enter-maps' && /没备好/.test(e.message) && e.bad.join() === n);
    assert.equal(f.live.size, 0);
  }
  const f = fake(); await assert.rejects(S.front(opts(f, { maps: undefined })), (e) => e.bad.length === 6); assert.equal(f.live.size, 0);
  const m = maps(), two = Object.fromEntries(S.MAPS.back.map((n) => [n, m[n]])); assert.ok(await S.back(opts(fake(), { maps: two })));
});

const ONLINE = require('../fixtures/enter-survival-online.json').files, PICS = path.join(__dirname, '../../../artifacts-enter/surv/online');
test('线上的六张：清单和代码对得上，包里不带图', () => {
  assert.equal(ONLINE.length, 6); assert.deepEqual(Object.fromEntries(ONLINE.map((q) => [q.name, q.file])), S.FILES); assert.deepEqual(Object.keys(S.FILES).sort(), S.MAPS.front.slice().sort());
  fs.readdirSync(DIR).filter((n) => /^survival/.test(n)).forEach((n) => { assert.match(n, /\.js$/); assert.doesNotMatch(fs.readFileSync(path.join(DIR, n), 'utf8'), /base64/, n); });
});
// 原图不随包走：没有 artifacts-enter/surv/online 这个目录的地方明说跳过；目录在，就六张都要在、都要对
test('线上的六张：文件名带的短指纹就是内容的', { skip: fs.existsSync(PICS) ? false : '没有 artifacts-enter/surv/online，核不了图的内容；要核就把那个目录取下来' }, () => {
  for (const q of ONLINE) { const b = fs.readFileSync(path.join(PICS, q.file)); assert.equal(b.length, q.bytes); assert.equal(require('node:crypto').createHash('sha256').update(b).digest('hex').slice(0, 8), /-([0-9a-f]{8})\.webp$/.exec(q.file)[1]); }
});

test('省开销的开关：纸没撕开前不涂底下的路，撕开以后和全开一样', async () => {
  const f = fake(), g = fake(), A = await S.front(opts(f)), B = await S.front(opts(g, { lite: { hide: true } }));
  const on = draws(g, () => B.draw(600)); assert.match(on, /"scissor",0,0,1,1/); assert.match(on, /"disable","SCISSOR_TEST"/);
  assert.equal(draws(g, () => B.draw(1600)), draws(f, () => A.draw(1600)));
});

test('接上 run.js：前半走完换页，后半等骰子、落地、收掉；半路返回倒回票夹；连点返回只算一次', async () => {
  const run = require(path.join(DIR, 'run.js')), K = run.kit('SURVIVAL'); assert.equal(K, S);
  let clk = 0; const drive = (p, n = 2000) => { for (let i = 0; i < n && q.length; i += 1) { clk += 16; q.shift()(); } return p; }; let q = [];
  const base = { kit: K, raf: (f) => q.push(f), now: () => clk }; let how = [];
  const F = await S.front(opts(fake())), B = await S.back(opts(fake()));
  run.play({ ...base, half: F, side: 'front', onEnd: (h) => how.push(h) }); drive(); assert.deepEqual(how, ['turn']);
  how = []; q = []; let late = 0, land = 0; const p = run.play({ ...base, half: B, side: 'back', ready: () => false, shown: () => true, onLate: () => { late += 1; }, onLand: () => { land += 1; }, onEnd: (h) => how.push(h) }); drive(); assert.deepEqual([how, late, land], [['done'], 1, 1]); assert.ok(p.waited >= 8000);
  how = []; q = []; const r = run.play({ ...base, half: F, side: 'front', onEnd: (h) => how.push(h) }); drive(0, 60); assert.equal(r.back(), true); assert.equal(r.back(), true); drive(); assert.deepEqual(how, ['back']);
});

test('掉帧降档：清晰度降下来，事情照画', async () => {
  const f = fake(), F = await S.front(opts(f)); f.gl.canvas.width = 585; f.gl.canvas.height = 1266;
  F.grade(0); assert.equal(f.gl.canvas.width, 585); F.grade(1); assert.deepEqual([f.gl.canvas.width, f.gl.canvas.height], [390, 844]); F.grade(2); assert.equal(f.gl.canvas.width, 293);
  assert.ok(draws(f, () => F.draw(1600)).length > 0);
});

test('骰子、阿蓬给烤好的图也认', async () => {
  const f = fake(), img = make(64, 64), B = await S.back(opts(f, { die: [{ src: img, box: { x: 10, y: 20, w: 30, h: 40 } }, { src: { data: new Uint8Array(16), w: 2, h: 2 }, box: { x: 1, y: 2, w: 3, h: 4 } }], buddy: { src: img, cols: 8, w: 480, h: 508, frames: 32 } }));
  assert.equal(B.G.dice, true); assert.match(draws(f, () => B.draw(4000)), /"uKd",3/);
});

test('骰子用掷骰屏自己的：玩家那颗走 makeDie，叫过 seen 才是没点亮的暗刻字，颜色一个不改；两半烤出同一张', async () => {
  const { createScene } = require('../../pages/playrun/components/run-die/engine/scene.js'), { makeDie, restDie } = require('../../pages/playrun/components/run-die/engine/die.js'), seen = [];
  const keep = (k, f) => (sc, q) => { const d = f(sc, q), free = d.free; d.free = () => { const u = d.body.U; seen.push({ k, own: u.own, dimN: u.dimN, t: u.t, ink: u.ink.join(), was: ink[k] }); free(); }; ink[k] = d.body.U.ink.join(); return d; }, ink = {};
  const die = { createScene: (o) => createScene({ ...o, canvas: null }), makeDie: keep('me', makeDie), restDie: keep('pet', restDie), need: 11 };
  await S.back(opts(fake(), { die })); await S.front(opts(fake(), { die }));
  assert.deepEqual(seen.map((q) => q.k), ['pet', 'me', 'pet', 'me']);
  assert.equal(seen[1].own, 1); assert.ok(Math.abs(seen[1].dimN - 0.6) < 1e-6, String(seen[1].dimN)); assert.equal(seen[1].ink, seen[1].was); assert.equal(seen[0].own, 0);
  assert.deepEqual(seen.slice(0, 2), seen.slice(2));
});

test('落地接着打招呼：掷骰屏那只演到哪一格就画哪一格；没好、或者还在待机又对不上格，就留在自己的待机', async () => {
  let live = null; const pics = [], img = (id) => ({ id, width: 8 * 480, height: 4 * 508 }), idle = img('idle'), talk = { id: 'talk', width: 8 * 560, height: 3 * 560 };
  const x = new Proxy({}, { get: (o, k) => (k === 'drawImage' ? (...a) => pics.push(a) : () => {}), set: () => true }), mk = (w, h) => (w === 512 ? { width: w, height: h, getContext: () => x } : make(w, h));
  const f = fake(), B = await S.back(opts(f, { make: mk, buddy: { src: idle, cols: 8, w: 480, h: 508, frames: 32, now: () => live } })), draw = (t) => { pics.length = 0; B.draw(t); return pics[0]; };
  // 自己的待机在显卡里换格，不经过二维画布；取的正好是图里的一整格，两格不一样
  const cell = (t) => { f.log.length = 0; assert.equal(draw(t), undefined); const c = f.log.find((q) => q[0] === 'uniform4f' && q[1] === 'uC').slice(2), n = c[0] * 8 - .5 / 480, m = c[1] * 4 - .5 / 508; assert.ok(Math.abs(n - Math.round(n)) < 1e-6 && Math.abs(m - Math.round(m)) < 1e-6 && Math.abs((c[2] - c[0]) * 8 - 479 / 480) < 1e-6); return Math.round(m) * 8 + Math.round(n); };
  const c1 = cell(3900); assert.equal(Math.abs(cell(3900 + 1000 / 12) - c1), 1);
  live = { name: 'idle', img: idle, frame: 20, cols: 8, w: 480, h: 508 }; const a = draw(4070); assert.ok(!a || a[1] !== 4 * 480);
  live = { name: 'talk', img: talk, frame: 0, cols: 8, w: 560, h: 560 }; assert.deepEqual(draw(4300), [talk, 0, 0, 560, 560, 0, 0, 512, 512]);
  live = { ...live, frame: 9 }; assert.deepEqual(draw(4320).slice(1, 3), [560, 560]); assert.equal(draw(4330), undefined);
  live = null; assert.equal(draw(4400)[0].id, 'idle');
  // 一直没打招呼：透开前也得换过去
  live = { name: 'idle', img: idle, frame: 20, cols: 8, w: 480, h: 508 }; assert.deepEqual(draw(4760).slice(1, 3), [4 * 480, 2 * 508]);
});

test('票面那张画布只传一次：手机上隔一会儿再传是黑的', async () => {
  const f = fake(), was = f.gl.texImage2D, seen = new Map(); f.gl.texImage2D = function (...a) { const c = a[a.length - 1]; if (c && c.getContext) seen.set(c, (seen.get(c) || 0) + 1); return was && was.apply(this, a); };
  await S.front(opts(f)); assert.ok(seen.size > 0); assert.ok([...seen.values()].every((n) => n === 1), [...seen.values()].join());
});
test('走的时候收干净', async () => {
  const f = fake(), F = await S.front(opts(f)), B = await S.back(opts(f));
  assert.ok(f.live.size > 10); F.draw(100); B.draw(3000); F.off(); B.off();
  assert.equal(f.live.size, 0);
});

test('底色、字色跟掷骰那一屏的皮肤是同一份', () => {
  PALS.forEach((p) => { const c = skin('survival', p); assert.deepEqual(S.SKIN[p].slice(0, 2), [c.bg, c.ink], p); });
});

test('不碰 wx、不引别的分包', () => {
  fs.readdirSync(DIR).filter((n) => /^(survival.*|pet-cells)\.js$/.test(n)).forEach((n) => {
    const s = fs.readFileSync(path.join(DIR, n), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(s, /\bwx\s*\./, n);
    [...s.matchAll(/require\('([^']+)'\)/g)].forEach((m) => assert.match(m[1], /^\.\/(survival-|pet-cells\.js$|noder\.js$)/, n));
  });
});
