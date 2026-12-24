'use strict';
// 护照的外壳：取数、翻页的数、组件从打开到收掉。画面还没搬，这里不看长什么样
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const DIR = path.resolve(__dirname, '../../pages/playrun/components/run-passport');
const M = require(path.join(DIR, 'model.js'));
const B = require(path.join(DIR, 'book.js'));
const { createTurn } = require(path.join(DIR, 'turn-gl.js'));
const samples = require('../../../contract/dice-run/samples.json');

const whole = samples['圆满'];
const stop = (n, more) => ({ nodeId: n, name: `${n} · 第${n}处`, latitude: 31.2 + n / 100, longitude: 121.4, done: true, doneAt: n * 1000, ...more });
const play = { topicName: '最后一件失物', nodes: [stop(1, { picUrl: 'mine.jpg' }), stop(2, { imgUrl: 'site.jpg' }), stop(3)] };

/* ---------- 取数 ---------- */
test('走完的一局：站名去掉序号，三次点数、写过的那句、编号、日期都来自服务器', () => {
  const p = M.passport(whole, play);
  assert.equal(p.from, '第1处');
  assert.equal(p.to, '第3处');
  assert.deepEqual([p.done, p.total, p.date, p.year], [3, 3, '2026.12.23', '26']);
  assert.deepEqual(p.dice.map((d) => d.n), [whole.start.n, whole.mid.n, whole.end.n]);
  assert.equal(p.serial, whole.card.serial);
  assert.equal(p.said, whole.echo.filter((e) => e.stop !== 0).pop().text);
  assert.equal(p.km, '2.2');
});

test('玩家自己拍的照片排在站点图前面', () => {
  const nodes = [stop(1, { imgUrl: 'site.jpg' }), stop(2, { picUrl: 'mine.jpg', imgUrl: 'x.jpg' })];
  assert.deepEqual(M.passport(whole, { ...play, nodes }).photos, [{ url: 'mine.jpg', mine: true }, { url: 'site.jpg', mine: false }]);
});

test('分支线按走的先后，没走的那几支不算没到', () => {
  const nodes = [stop(1), stop(2, { doneAt: 9000 }), stop(3), stop(4, { done: false, doneAt: null })];
  const p = M.passport(whole, { ...play, nodes });
  assert.deepEqual([p.from, p.to, p.done, p.total], ['第1处', '第2处', 3, 3]);
});

test('没有的就空着：缺坐标不报公里，只到过一站没有终点，没走完没有护照', () => {
  assert.equal(M.passport(whole, { ...play, nodes: [stop(1), stop(2, { latitude: null })] }).km, '');
  assert.equal(M.passport(whole, { ...play, nodes: [stop(1)] }).to, '');
  assert.deepEqual(M.passport(whole, null).photos, []);
  assert.equal(M.passport(samples['走故事'], play), null);
  assert.equal(M.passport(samples['没开掷骰'], play), null);
  assert.equal(M.passport(null, play), null);
});

test('票夹自己读：两份都成才算，有一份没成就抛出去', async () => {
  const seen = [];
  const send = (url, method, q) => { seen.push([url, method, q]); return Promise.resolve({ code: 200, data: url.endsWith('nodes') ? play : whole }); };
  assert.equal((await M.load({ send, topicId: '7' })).from, '第1处');
  assert.deepEqual(seen.map((s) => s[2]), [{ topicId: '7' }, { topicId: '7' }]);
  await assert.rejects(M.load({ send: (url) => Promise.resolve(url.endsWith('nodes') ? { code: 500 } : { code: 200, data: whole }), topicId: '7' }), (e) => e.code === 500);
});

/* ---------- 翻页 ---------- */
const near = (a, b, d = 0.01) => assert.ok(Math.abs(a - b) <= d, `${a} 不接近 ${b}`);

test('纸翻到头两边都平躺，中间不穿过下面的纸，也不拉长', () => {
  for (const stiff of [true, false]) {
    [[0, 1], [1, -1]].forEach(([p, y]) => { const e = B.leaf(p, stiff)[B.ROWS]; near(e.y, y); near(e.z, 0); });
    for (let p = 0; p <= 1; p += 0.05) {
      const rows = B.leaf(p, stiff);
      assert.ok(rows.every((r) => r.z >= -1e-9), `p=${p} 穿下去了`);
      rows.slice(1).forEach((r, i) => near(Math.hypot(r.y - rows[i].y, r.z - rows[i].z), 1 / B.ROWS, 1e-9));
    }
  }
});

test('手指捏在哪，那一点就跟到哪', () => {
  for (const s of [0.5, 0.75, 1]) {
    for (const y of [0.4, 0.1, -0.2, -0.45]) near(B.leaf(B.solve(y, s, false), false)[Math.round(s * B.ROWS)].y, y, 0.02);
  }
});

const settle = (b) => { let t = 0; while (!b.step(16)) { t += 16; assert.ok(t < 1500, '停不下来'); } return t; };

test('点一下翻过去，半秒内停稳；封面不能再往前，最后一页不能再往后', () => {
  const b = B.createBook(6);
  assert.equal(b.turn(-1), false);
  assert.equal(b.turn(1), true);
  assert.equal(b.turn(1), false, '正在翻的时候不接第二下');
  assert.ok(settle(b) <= 520);
  assert.equal(b.at, 1);
  b.turn(1); settle(b);
  assert.equal(b.at, 2);
  assert.equal(b.can(1), false);
  b.turn(-1); settle(b);
  assert.equal(b.at, 1);
});

test('拖不过半落回来，拖过半翻过去，轻快一甩也翻过去', () => {
  const drag = (to, ms) => {
    const b = B.createBook(6, 1);
    b.grab(0.8, 0);
    const n = 10;
    for (let i = 1; i <= n; i += 1) b.move(0.8 + (to - 0.8) * i / n, ms * i / n);
    b.drop(); settle(b);
    return b.at;
  };
  assert.equal(drag(0.5, 2000), 1);
  assert.equal(drag(-0.6, 2000), 2);
  assert.equal(drag(0.3, 60), 2);
});

test('落到一半又按住，接着捏住那一张，不跳', () => {
  const b = B.createBook(6, 1);
  b.turn(1);
  for (let i = 0; i < 6; i += 1) b.step(16);
  const was = b.view().leaf.p;
  b.grab(0.1, 0);
  assert.equal(b.step(16), false);
  b.move(0.1, 16);
  near(b.view().leaf.p, was, 0.02);
});

test('翻的那张和底下两面对得上：封面背后是第一趟的上页', () => {
  const b = B.createBook(6);
  assert.deepEqual([b.view().up, b.view().down, b.view().open], [0, 1, 0]);
  b.turn(1); b.step(16);
  const v = b.view();
  assert.deepEqual([v.up, v.leaf.front, v.leaf.back, v.down, v.leaf.stiff], [0, 1, 2, 3, true]);
  settle(b);
  assert.deepEqual([b.view().up, b.view().down, b.view().open], [2, 3, 1]);
});

/* ---------- 组件，画布是假的 ---------- */
function fakeGl(log) {
  return new Proxy({ createTexture: () => ({}), getShaderParameter: () => true, getProgramParameter: () => true, getAttribLocation: () => 0,
    drawArrays: () => { log.draws += 1; }, texImage2D: () => { log.loads += 1; }, deleteTexture: () => { log.freed += 1; } },
  { get: (t, k) => (k in t ? t[k] : /^[A-Z_0-9]+$/.test(String(k)) ? 1 : () => ({})) });
}

function mount({ gl = true, reduced = false } = {}) {
  const log = { draws: 0, loads: 0, freed: 0, events: [], open: [] };
  const queue = [];
  const canvas = (type) => {
    const c = { width: 300, height: 150, getContext: (k) => (k === 'webgl' ? (gl ? fakeGl(log) : null) : { scale() {}, fillRect() {}, fillText() {}, drawImage() {}, measureText: (s) => ({ width: s.length * 10 }), getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(4) }) }) };
    if (type === 'gl') { c.requestAnimationFrame = (fn) => queue.push(fn); c.cancelAnimationFrame = () => {}; }
    log.open.push(c);
    return c;
  };
  const nodes = { '#up': canvas(), '#down': canvas(), '#turn': canvas('gl') };
  const was = { wx: global.wx, Component: global.Component, Behavior: global.Behavior, now: Date.now };
  let now = 1000;
  Date.now = () => now;
  let cfg;
  global.Behavior = (b) => b;
  global.Component = (c) => { cfg = c; };
  global.wx = { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 3 }), createOffscreenCanvas: () => canvas() };
  const file = path.join(DIR, 'index.js');
  delete require.cache[file];
  require(file);
  const vm = { ...cfg.behaviors[0].methods, ...cfg.methods, data: { ...structuredClone(cfg.data), reduced, show: true, data: { trips: [M.passport(whole, play)] } },
    setData(p, cb) { Object.assign(this.data, p); if (cb) cb(); },
    triggerEvent(name, detail) { log.events.push([name, detail]); },
    createSelectorQuery: () => { let id; const q = { select: (s) => { id = s; return q; }, fields: () => q, exec: (fn) => fn([{ node: nodes[id], width: 1, height: 1 }]) }; return q; } };
  cfg.lifetimes.attached.call(vm);
  const beat = () => new Promise((r) => setImmediate(r));
  const run = async (ms) => { for (let t = 0; t < ms; t += 16) { now += 16; queue.splice(0).forEach((f) => f()); await beat(); } };
  const y = (n) => vm.data.box.top + vm.data.box.mid + vm.data.shift + n * vm.data.box.ph;
  const touch = (type, n) => { const t = { clientX: 100, clientY: y(n) }; vm[type]({ touches: type === 'onUp' ? [] : [t], changedTouches: [t] }); };
  return { vm, log, run, beat, touch, end() { cfg.lifetimes.detached.call(vm); Object.assign(global, { wx: was.wx, Component: was.Component, Behavior: was.Behavior }); Date.now = was.now; } };
}

test('打开是合着的，点下半页翻开，落稳换回二维画布；画每一面的毫秒数都报出来', async () => {
  const m = mount();
  try {
    await m.beat(); await m.run(300);
    assert.equal(m.vm._job.book.at, 0);
    assert.ok(m.vm.data.shift < 0 && !m.vm.data.up, '合着时只有一页，整本往上挪半页');
    m.touch('onDown', 0.5); m.touch('onUp', 0.5);
    await m.run(100);
    assert.equal(m.vm.data.turning, true);
    await m.run(700);
    assert.deepEqual([m.vm._job.book.at, m.vm.data.turning, m.vm.data.up, m.vm.data.shift], [1, false, true, 0]);
    assert.match(m.vm.data.say, /最后一件失物，第1处，第3处/);
    const paint = m.log.events.filter(([n, d]) => n === 'time' && d.step === 'paint').map(([, d]) => d.face);
    assert.deepEqual(paint.sort(), ['cover', 'down', 'up'], '一面只画一次');
    assert.equal(m.log.events.filter(([n]) => n === 'feel').length, 1);
  } finally { m.end(); }
});

for (const how of [{ gl: false }, { reduced: true }]) {
  test(`${how.reduced ? '减弱动态' : '没有 WebGL'}：不翻，直接换到那一页`, async () => {
    const m = mount(how);
    try {
      await m.beat(); await m.run(50);
      m.touch('onDown', 0.5); m.touch('onUp', 0.5);
      if (!how.reduced) assert.equal(m.vm.data.faded, true);
      await new Promise((r) => { const t = setInterval(() => { m.run(200).then(() => { if (m.vm._job.book.at === 1) { clearInterval(t); r(); } }); }, 20); });
      assert.deepEqual([m.vm.data.faded, m.vm.data.turning, m.log.draws], [false, false, 0]);
    } finally { m.end(); }
  });
}

test('离开以后画布和贴图全放掉，不再动', async () => {
  const m = mount();
  await m.beat(); await m.run(300);
  const { loads } = m.log;
  m.end();
  assert.ok(loads > 0);
  assert.equal(m.log.freed, loads);
  assert.ok(m.log.open.every((c) => c.width === 1 && c.height === 1));
  assert.equal(m.vm._job, null);
});

test('WebGL 编译不过要抛出来，组件才知道该淡过去', () => {
  const gl = fakeGl({});
  const broken = new Proxy(gl, { get: (t, k) => (k === 'getShaderParameter' ? () => false : t[k]) });
  assert.throws(() => createTurn(broken, { w: 1, h: 1 }, 1), /passport shader/);
});
