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
    drawingBufferWidth: 585, drawingBufferHeight: 1266, canvas: { createImage: () => { const i = { width: 4, height: 4 }; setTimeout(() => i.onload(), 0); return i; } },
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
const opts = (f, more) => ({ gl: f.gl, w: 390, h: 844, dpr: 1.5, make, rest: () => new Promise((r) => { setImmediate(r); }), page: { canvas: make(585, 1266), boxes: [{ id: 'card1', x: 45, y: 207, w: 300, h: 450 }] }, buddy: { draw: () => 1 }, ...more });
const draws = (f, fn) => { f.log.length = 0; fn(); return JSON.stringify(f.log); };

test('钟：交接在 2640，总长 4910，顺序不乱', () => {
  assert.equal(S.HAND, 2640); assert.equal(S.MS, 4910);
  assert.ok(S.HAND < S.WAIT && S.WAIT < S.OPEN && S.OPEN < S.LAND && S.LAND < S.MS);
});

test('交接两格一样：前半最后一格和后半第一格叫显卡做的事一字不差，都是湿纸，没画别的', async () => {
  const a = fake(), b = fake(), F = await S.front(opts(a)), B = await S.back(opts(b));
  const x = draws(a, () => F.draw(S.HAND)), y = draws(b, () => B.draw(S.HAND));
  assert.equal(x, y);
  assert.equal(JSON.parse(x).filter((l) => /^draw/.test(l[0])).length, 1);
  assert.notEqual(draws(b, () => B.draw(3200)), y);
  // 配色不同，盖布也是同一张
  const c = fake(), R = await S.front(opts(c, { pal: 'red' }));
  assert.equal(draws(c, () => R.draw(S.HAND)), x);
});

test('盖布也是这一格，大小照 dpr', async () => {
  const cv = await S.cover(opts(fake()));
  assert.deepEqual([cv.width, cv.height], [585, 1266]);
});

test('同一毫秒画两次一样；倒着放也走得通', async () => {
  const f = fake(), F = await S.front(opts(f));
  F.draw(900); const one = draws(f, () => F.draw(900)); F.draw(1800); F.draw(900);
  assert.equal(draws(f, () => F.draw(900)), one);
});

test('等骰子：一直往前走，满 8 秒不再加，等完接着落地', async () => {
  const f = fake(), B = await S.back(opts(f)); B.draw(S.WAIT);
  const a = draws(f, () => B.wait(500)), b = draws(f, () => B.wait(1000));
  assert.notEqual(a, b);
  B.wait(8000); const c = draws(f, () => B.wait(8000));
  assert.equal(draws(f, () => B.wait(20000)), c);
  assert.ok(draws(f, () => B.draw(S.LAND)).length > 0);
});

test('减弱动态、没开掷骰、手机给不了：都给回 null，什么也不建', async () => {
  for (const [f, more] of [[fake(), { reduced: true }], [fake(), { diceOn: false }], [fake({ deriv: false }), {}], [fake({ units: 8 }), {}]]) {
    for (const k of ['front', 'cover', 'back']) assert.equal(await S[k](opts(f, more)), null);
    assert.equal(f.live.size, 0);
  }
  assert.equal(await S.front({}), null);
});

test('省开销的开关：纸没撕开前不涂底下的路，撕开以后和全开一样', async () => {
  const f = fake(), g = fake(), A = await S.front(opts(f)), B = await S.front(opts(g, { lite: { hide: true } }));
  const on = draws(g, () => B.draw(600)); assert.match(on, /"scissor",0,0,1,1/); assert.match(on, /"disable","SCISSOR_TEST"/);
  assert.equal(draws(g, () => B.draw(1600)), draws(f, () => A.draw(1600)));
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
  fs.readdirSync(DIR).filter((n) => /^survival.*\.js$/.test(n)).forEach((n) => {
    const s = fs.readFileSync(path.join(DIR, n), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(s, /\bwx\s*\./, n);
    [...s.matchAll(/require\('([^']+)'\)/g)].forEach((m) => assert.match(m[1], /^\.\/survival-/, n));
  });
});
