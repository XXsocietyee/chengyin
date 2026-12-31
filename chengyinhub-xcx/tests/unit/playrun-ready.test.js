'use strict';
// 骰子提前备好：真的骰子引擎，假显卡、假画布，一帧一帧推。
const test = require('node:test');
const { forget } = require('../../pages/playrun/components/run-die/engine/glyph.js');
const assert = require('node:assert/strict');
const path = require('node:path');

const at = (p) => path.resolve(__dirname, '../../pages/playrun/components', p);
const { canvas } = require(at('run-die/test/fake.js'));
const parts = require(at('run-duel/parts.js'));
const { createReady, kept } = require(at('run-stage/engine/ready.js'));

const SPEC = { look: 'stardust', pal: 'default', pet: 'mian' };
let drawn = 0; // 画了几次数字
const pen = (width, height) => ({
  width, height,
  createImage: () => ({ src: '' }),
  getContext: () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === 'measureText' ? () => ({ width: 60 }) : k === 'fillText' ? () => { drawn += 1; } : k === 'getImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4).fill(255) }) : () => 0), set: (t, k, v) => { t[k] = v; return true; } }),
});

function table(o = {}) {
  const t = { jobs: [], where: { gap: 0, moving: false }, room: true, gls: [], art: [] };
  t.r = createReady({
    parts, pen, look: () => Promise.resolve(t.where), room: () => t.room,
    gl: () => {
      const c = canvas();
      const ctx = new Proxy(c.getContext(), { get: (g, k) => (k === 'getExtension' ? () => ({ loseContext() {} }) : g[k]) });
      c.getContext = () => ctx;
      t.gls.push(c);
      return c;
    },
    art: (s) => { t.art.push(s.pet); return 'x'; },
    tick: (fn) => { t.jobs.push(fn); return () => { t.jobs = t.jobs.filter((f) => f !== fn); }; },
    ...o,
  });
  t.run = async (n) => { for (let i = 0; i < n && t.jobs.length; i += 1) { t.jobs.shift()(); await null; await null; await null; } };
  t.all = async () => { for (let i = 0; i < 900 && t.r.left; i += 1) await t.run(1); };
  return t;
}
// 点开：较量建场景，把二十个数都要一遍
function open() {
  const was = drawn;
  const S = parts.createScene({ canvas: canvas(), W: 390, H: 844, dpr: 2, look: 'stardust', pal: 'default', reduced: true, clock: { now: () => 0, raf: () => 1, caf() {} }, canvas2d: pen });
  parts.makeDie(S, {});
  S.free();
  return drawn - was;
}

test('没备就点开：当场画二十个', () => {
  kept.clear();
  table();
  assert.equal(open(), 20);
  kept.clear();
});

test('备好了点开：一个都不用再画；画布还掉了', async () => {
  const t = table();
  t.r.want(SPEC);
  await t.all();
  assert.equal(kept.size, 20);
  assert.equal(t.gls.length, 1);
  assert.deepEqual([t.gls[0].width, t.gls[0].height], [1, 1]);
  assert.deepEqual(t.art, ['mian']);
  t.r.pause();
  assert.equal(open(), 0);
  t.r.drop();
});

test('备到一半点开：备好的接着用，只补剩下的，不重做', async () => {
  forget(); // 前面几条画过的不算
  const t = table();
  t.r.want(SPEC);
  while (kept.size < 9 && t.r.left) await t.run(1);
  t.r.pause();
  assert.equal(open(), 11);
  const n = drawn;
  t.r.want(SPEC); // 退回来接着备
  await t.all();
  assert.equal(drawn, n);
  t.r.drop();
});

test('编着色器时点开：不当场还画布，过一会儿再还', async () => {
  const t = table();
  t.r.want(SPEC);
  while (!t.gls.length && t.r.left) await t.run(1);
  const [c] = t.gls;
  c.width = 5;
  t.r.pause();
  assert.equal(c.width, 5);
  await t.run(5);
  assert.equal(c.width, 1);
  t.r.drop();
});

test('备好没点开就走：全放掉，后面什么都不跑', async () => {
  const t = table();
  t.r.want(SPEC);
  await t.run(20);
  t.r.drop();
  assert.equal(kept.size, 0);
  assert.equal(t.jobs.length, 0);
  assert.equal(t.r.left, 0);
});

test('连着两次：第二次还是现成的；反复要也只备一遍', async () => {
  const t = table();
  t.r.want(SPEC);
  t.r.want({ ...SPEC });
  assert.equal(t.jobs.length, 1);
  await t.all();
  t.r.pause();
  assert.equal(open(), 0);
  t.r.want(SPEC);
  t.r.pause();
  assert.equal(open(), 0);
  assert.equal(t.gls.length, 1);
  t.r.drop();
});

test('在滚、还远：不动手；滑开两屏：放掉，回来重新备', async () => {
  const t = table();
  t.where = { gap: 0, moving: true };
  t.r.want(SPEC);
  const n = t.r.left;
  await t.run(10);
  assert.equal(t.r.left, n);
  t.where = { gap: 1.5, moving: false };
  await t.run(10);
  assert.equal(t.r.left, n);
  t.where = { gap: 1, moving: false };
  await t.all();
  assert.equal(kept.size, 20);
  t.where = { gap: 2.5, moving: false };
  await t.run(3);
  assert.equal(kept.size, 0);
  t.where = { gap: 0, moving: false };
  await t.run(3);
  await t.all();
  assert.equal(kept.size, 20);
  t.r.drop();
});

test('屏上已经两块画布：不再多开；没有画布的手机照样走完', async () => {
  const t = table();
  t.room = false;
  t.r.want(SPEC);
  await t.all();
  assert.equal(t.gls.length, 0);
  t.r.drop();
  const none = table({ pen: () => null, gl: () => { throw new Error('没有'); } });
  none.r.want(SPEC);
  await none.all();
  assert.equal(none.r.left, 0);
  none.r.drop();
});

test('换了主题：旧的放掉，按新的备', async () => {
  const t = table();
  t.r.want(SPEC);
  await t.all();
  t.r.want({ ...SPEC, look: 'paper' });
  assert.equal(kept.size, 0);
  await t.all();
  assert.ok([...kept.keys()].every((k) => k.startsWith('g1|')));
  t.r.drop();
});

// 换个主题名当钥匙，免得和上一条用过的那块混
const stuck = (gls, o = {}) => () => {
  const c = canvas();
  const raw = c.getContext();
  const x = { made: 0, lost: false };
  const ctx = new Proxy(raw, { get: (g, k) => (k === 'getExtension' ? (n) => (n === 'WEBGL_lose_context' ? null : {}) : k === 'isContextLost' ? () => x.lost : k === 'createProgram' ? () => { x.made += 1; return g.createProgram(); } : g[k]) });
  c.getContext = () => ctx;
  gls.push(Object.assign(x, { c }, o));
  return c;
};

test('还不掉画布的手机：进几次页都只有一块，编过的那套不再编', async () => {
  const gls = [];
  for (let i = 0; i < 4; i += 1) {
    const t = table({ gl: stuck(gls) });
    t.r.want(SPEC);
    await t.all();
    t.r.drop();
  }
  assert.equal(gls.length, 1);
  assert.equal(gls[0].made, 6);
  const t = table({ gl: stuck(gls) });
  t.r.want({ ...SPEC, look: 'paper' });
  await t.all();
  t.r.drop();
  assert.equal(gls.length, 1);
  assert.equal(gls[0].made, 12);
  gls[0].lost = true; // 系统收走了：另开一块，从头编
  const again = table({ gl: stuck(gls) });
  again.r.want(SPEC);
  await again.all();
  again.r.drop();
  assert.equal(gls.length, 2);
  assert.equal(gls[1].made, 6);
});

test('备好的大档待机图在离开时取消订阅，只还一次', async () => {
  const done = [];
  const t = table({ take: () => release => done.push(release) });
  t.r.want(SPEC);
  await t.run(4);
  t.r.drop();
  t.r.drop();
  assert.deepEqual(done, [true]);
});

test('总控预热只画数字，打开时回收未完成的画笔，不建第二个 GL', async (t) => {
  const old = { Component: global.Component, wx: global.wx }
  const { store } = require(at('run-pet/store.js')), warm = store.warm
  let component
  const pens = [], contexts = []
  const c = { _live: true, data: SPEC, _where: async () => ({ gap: 0, moving: false }) }
  t.after(() => { c._dice?.drop(); Object.assign(global, old); store.warm = warm })
  store.warm = () => {}
  global.wx = { createOffscreenCanvas({ type, width, height }) {
    if (type === 'webgl') { contexts.push(type); return canvas() }
    const p = pen(width, height)
    pens.push(p)
    return p
  } }
  global.Component = x => { component = x }
  require(at('run-stage/index.js'))
  const start = () => component.methods._warm.call(c)
  start()
  const until = async f => {
    for (let i = 0; i < 400 && !f(); i++) await new Promise(r => setTimeout(r, 10))
    assert.ok(f())
  }
  await until(() => pens.length > 0)
  c._v = { scene: 'open' }
  start()
  assert.equal(pens[0].height, 1)
  c._v = null
  start()
  await until(() => c._dice.left === 0)
  assert.equal(kept.size, 20)
  assert.deepEqual(contexts, [])
})
