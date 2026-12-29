'use strict';
// 护照的外壳：取数、翻页的数、组件从打开到收掉。画面还没搬，这里不看长什么样
module.exports = (part, of) => {
let turn = 0; const every = require('node:test'), test = (...a) => { if (turn++ % of === part) every(...a); };   // 画面都是真画的，一份跑不进一分钟：分几份，一条不少
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const DIR = path.resolve(__dirname, '../../subpackagePass/run-passport');
const M = require(path.join(DIR, 'lib/model.js'));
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
  assert.deepEqual(p.dice.map((d) => d.n), [whole.start.n, whole.mid.total, whole.end.total]);
  assert.equal(p.serial, whole.card.serial);
  assert.equal(p.said, whole.echo.filter((e) => e.stop !== 0).pop().text);
  assert.equal(p.km, '', '没给公里数就不写，不自己算'); assert.equal(M.passport(whole, { ...play, sum: { km: 3.24 } }).km, '3.2'); assert.equal(M.kmOf(play), '2.2');
});

test('照片只收玩家自己拍的，站点图留给各站那几面', () => {
  const nodes = [stop(1, { imgUrl: 'site.jpg' }), stop(2, { picUrl: 'mine.jpg', imgUrl: 'x.jpg' })];
  const p = M.passport(whole, { ...play, nodes });
  assert.deepEqual(p.photos, [{ url: 'mine.jpg', mine: true }]);
  assert.deepEqual(p.stops.map((s) => s.pics.map((q) => q.url)), [['site.jpg'], ['mine.jpg', 'x.jpg']]);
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
function fakeGl(log, canvas) {
  const count = () => { log.draws += 1; if (!log.off && log.view === canvas.width * canvas.height) log.full += 1; };   // full：往整屏上画的
  return new Proxy({ canvas, isContextLost: () => false, getShaderParameter: () => true, getProgramParameter: () => true, getAttribLocation: () => 0, getActiveUniform: () => ({ name: 'uB', type: 1 }),
    drawArrays: () => count(), drawElements: () => count(), viewport: (x, y, w, h) => { log.view = w * h; }, bindFramebuffer: (t, f) => { log.off = !!f; }, createTexture: () => { log.made += 1; return {}; }, compileShader: () => { log.shaders += 1; }, texImage2D: (...a) => { log.loads += 1; if (a.length > 7 ? a[8] && a[3] * a[4] > 4 : true) log.big += 1; }, deleteTexture: () => { log.freed += 1; } },
  { get: (t, k) => (k in t ? t[k] : /^[A-Z_0-9]+$/.test(String(k)) ? 1 : () => ({})) });
}

// 照手机的规矩：WebGL 画布建的图（gl）画到二维画布上是空的，读回来全透明；blank 是取到了但解不开的
const pen = (log = {}, c = {}) => new Proxy({ drawImage: (im) => { if (im.kind ? im.kind !== 'gl' && !im.blank : im.inked) c.inked = true; }, measureText: (s) => ({ width: s.length * 10 }), createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }), createPattern: () => ({}), createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), getImageData: (x, y, w, h) => (log.reads += 1, { data: new Uint8ClampedArray(w * h * 4).fill(c.inked ? 255 : 0) }) }, { get: (t, k) => (k in t ? t[k] : () => {}), set: () => true });

function mount({ gl = true, reduced = false, look = 'stardust', film = look === 'cyber', data = {} } = {}) {
  const log = { made: 0, images: 0, shaders: 0, reads: 0, big: 0, fat: 0, heavy: () => [log.images, log.shaders, log.reads, log.big, log.fat], draws: 0, full: 0, loads: 0, freed: 0, events: [], open: [] };
  const queue = [];
  const canvas = (type) => {
    const c = { width: 300, height: 150, createImage: () => (log.images += 1, { kind: type || '2d', blank: log.blank, width: 40, height: 30, set src(v) { setImmediate(() => this.onload()); } }), getContext: (k) => (k === 'webgl' ? (gl ? fakeGl(log, c) : null) : pen(log, c)) };
    if (type === 'gl') { c.requestAnimationFrame = (fn) => queue.push(fn); c.cancelAnimationFrame = () => {}; }
    log.open.push(c);
    return c;
  };
  const nodes = { '#up': canvas(), '#down': canvas(), '#turn': canvas('gl'), ...(film ? { '#scene': canvas('gl') } : {}) };
  const was = { wx: global.wx, Component: global.Component, Behavior: global.Behavior, now: Date.now };
  let now = 1000;
  Date.now = () => now;
  let cfg;
  global.Behavior = (b) => b;
  global.Component = (c) => { cfg = c; };
  global.wx = { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 3 }), createOffscreenCanvas: (o) => { now += 10; const c = canvas(o && o.type === 'webgl' ? 'gl' : undefined); if (o) Object.assign(c, { width: o.width, height: o.height }); return c; } }; // 画一张算 10 毫秒：备书时一帧干不满 8 毫秒不让帧
  const file = path.join(DIR, 'index.js');
  delete require.cache[file];
  require(file);
  const vm = { ...cfg.behaviors[0].methods, ...cfg.methods, data: { ...structuredClone(cfg.data), reduced, look, show: true, data: { trips: [M.passport(whole, play)], ...data } },
    setData(p, cb) { if (JSON.stringify(p).length > 2048) log.fat += 1; Object.assign(this.data, p); if (cb) cb(); },
    triggerEvent(name, detail) { log.events.push([name, detail]); },
    createSelectorQuery: () => { let id; const q = { select: (s) => { id = s; return q; }, fields: () => q, exec: (fn) => fn([nodes[id] ? { node: nodes[id], width: 1, height: 1 } : null]) }; return q; } };
  cfg.lifetimes.attached.call(vm);
  const beat = () => new Promise((r) => setImmediate(r));
  const run = async (ms) => { for (let t = 0; t < ms; t += 16) { now += 16; queue.splice(0).forEach((f) => f()); await beat(); } };
  const y = (n) => vm.data.box.top + vm.data.box.mid + vm.data.shift + n * vm.data.box.ph;
  const touch = (type, n) => { const t = { clientX: 100, clientY: y(n) }; vm[type]({ touches: type === 'onUp' ? [] : [t], changedTouches: [t] }); };
  const go = () => { vm.data.data = { ...vm.data.data, wait: false }; watch(); };
  const life = (n) => cfg.pageLifetimes[n].call(vm), watch = () => cfg.observers['show, data'].call(vm, vm.data.show, vm.data.data);
  return { vm, log, nodes, run, beat, touch, watch, go, hide: () => life('hide'), show: () => life('show'), end() { cfg.lifetimes.detached.call(vm); Object.assign(global, { wx: was.wx, Component: was.Component, Behavior: was.Behavior }); Date.now = was.now; } };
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
    assert.equal(m.vm.data.say, '第1处 08:00，第2处 08:00', '封面后面是第一站，不是空的');
    const paint = m.log.events.filter(([n, d]) => n === 'time' && d.step === 'paint').map(([, d]) => d.face);
    assert.deepEqual(paint.sort(), ['cover', 'down', 'stop', 'stop', 'up'], '一面只画一次，前后各备一页');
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
      for (let i = 0; i < 100 && m.vm._job.book.at !== 1; i += 1) { await m.run(200); await new Promise((r) => setTimeout(r, 20)); }
      assert.equal(m.vm._job.book.at, 1);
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

/* ---------- 城市那本：掀开、插照片、盖章 ---------- */
const City = require(path.join(DIR, 'city-gl.js'));
const Kit = require(path.join(DIR, 'kit.js'));

test('城市三拍按顺序来，最后停的样子和静止那张一样', () => {
  const { at, rest, LONG, HIT } = City;
  assert.equal(at(0).q, 0);
  near(at(1330).q, 1);
  assert.deepEqual(at(1280).show, [0, 0], '没掀到底，照片还没来');
  assert.ok(at(1400).show[0] > 0.99 && at(1400).show[1] === 0, '一张先一张后');
  assert.deepEqual([at(HIT - 1).seal, at(HIT).seal], [0, 1]);
  assert.ok(at(HIT - 200).high > 40 && at(HIT + 1).high < 1, '章从上面压到纸上');
  assert.ok(at(HIT + 10).wet > 0.99 && at(HIT + 800).wet === 0, '墨先湿后干');
  const end = at(LONG);
  ['q', 'v', 'dy', 'shine', 'seal', 'wet', 'tool'].forEach((k) => near(end[k], rest[k], 0.001));
  assert.deepEqual([end.show, end.slip], [rest.show, rest.slip]);
});

test('机读码放得下三次两位的点数，最后一位不丢', () => {
  const seen = [];
  const x = new Proxy({}, { get: (t, k) => (/To$/.test(String(k)) ? (...a) => seen.push(a) : () => {}), set: () => true });
  const trip = { date: '2026.12.23', done: 9, km: '2.4', dice: [{ n: 12 }, { n: 20 }, { n: 17 }] };
  const W = 400; const H = W / 1.63; const k = W * 0.022 / 6;
  Kit.code(x, W, H, trip, '');
  near(seen.pop()[0], W * 0.955 - 4 * k + 1.6 * k, 0.01); // 「7」那一撇收笔的地方
});

test('一页宽和两页高在大屏小屏都放得下', () => {
  [[390, 844], [320, 568], [430, 932], [768, 1024]].forEach(([w, h]) => {
    const Z = Kit.measure(w, h); const f = Kit.fit(Z);
    assert.ok(f.s > 0 && Z.W * f.s <= w && Z.H * 2 * f.s <= h, `${w}×${h}`);
  });
});

/* 12-24 新定稿：打开以后不是演一段停住，是一条连着走到票夹，中间停两次等按钮。原来「演完停在盖好的那一帧」换成下面这几条 */
const feels = (m) => m.log.events.filter(([n]) => n === 'feel').map(([, d]) => d.name);
// 画不出来的那一套用平页自己的真钟，假钟推不动它
const real = async (m, ok) => { for (let i = 0; i < 120 && !ok(); i += 1) { await m.run(16); await new Promise((r) => setTimeout(r, 17)); } assert.ok(ok(), '平页的按钮没出来'); };
const until = async (m, ok, what, max = 9000) => { for (let t = 0; t < max; t += 160) { if (ok()) return; await m.run(160); } assert.fail(`等不到${what}`); };
// 业主 12-24：合上到回票夹 1.6 到 2.2 秒，比定稿快。按正在播放的同一只钟走到最后一帧，后台时间不算。
const { home } = require(path.join(DIR, 'times.js'));
const finishHome = async (m, done) => {
  const { film, sceneBook } = m.vm._job, end = sceneBook.ms.home;
  assert.equal(m.vm.data.leaving, true);
  const left = end - film.place.t;
  assert.ok(left > 0);
  await m.run(left - 16);
  assert.ok(!done(), '最后一帧之前已离开');
  await m.run(16);
  assert.equal(film.place.t, end);
  assert.ok(done(), '合好未离开');
};

const ticket = { image: 'cover.jpg', title: '最后一件失物', sub: '城市定向', tag: '已通关', go: '查看记录' };
for (const look of ['survival', 'paper', 'stardust', 'cyber']) {
  test(`${look}：一条走到票夹，停两次；画它的画布都收了，离开贴图放干净`, async () => {
    const m = mount({ look, film: true, data: { ticket, wait: true } }), d = m.vm.data;
    try {
      await until(m, () => m.vm._job.sceneBook, '备好'); m.go(); await until(m, () => d.ready, '第一格');
      assert.ok(m.log.open.slice(4).filter((c) => c.width > 1 && c !== m.vm._job.sticker).length <= 2, '贴图传完，画它的画布都收了，只留各站缩小的图和贴纸');
      assert.deepEqual([d.scene, d.btn, d.wallet], [true, '', false]);
      await until(m, () => d.btn === '盖章', '盖章'); assert.equal(d.headOn, true); assert.deepEqual(d.head.map((v) => v.t), ['第3处', '12月23日']);
      assert.ok(feels(m).includes('slam') && feels(m).includes('snap'));
      const n = feels(m).length; await m.run(1500); assert.equal(d.btn, '盖章', '不按就一直等'); assert.equal(feels(m).length, n, '等着的时候不震');
      m.vm.onButton(); m.vm.onButton(); assert.equal(d.btn, '', '连点只算一下');
      await until(m, () => d.btn === '回到票夹', '回到票夹'); assert.equal(m.log.events.some(([e]) => e === 'done'), false);
      m.vm.onButton(); await until(m, () => m.log.events.some(([e]) => e === 'done'), '演完');
      assert.deepEqual([d.wallet, d.go, d.headOn], [true, '查看记录', false]); assert.equal(m.log.events.filter(([e]) => e === 'done').length, 1);
      const { draws } = m.log; await m.run(300); assert.equal(m.log.draws, draws, '停在最后一格就不再画');
    } finally { m.end(); }
    assert.equal(m.vm._job, null); assert.ok(m.log.freed < m.log.made, '换页的动画里最后一格还看得见，先不放');
    await new Promise((r) => { setTimeout(r, 1050); });
    assert.ok(m.log.freed > 0); assert.equal(m.log.freed, m.log.made, '走完了放干净');
  });
}

for (const look of ['survival', 'paper', 'stardust', 'cyber']) test(`${look}：先在底下备好；动起来以后不解图、不烘图、不编着色器、不传大图、不发大的 setData；每一段有打点`, async () => {
  const m = mount({ look, film: true, data: { ticket, wait: true } }), d = m.vm.data, moving = () => m.vm._job.film;
  try {
    await until(m, () => m.vm._job.sceneBook, '备好'); await m.run(400); assert.deepEqual([d.wait, d.ready, d.btn, !!moving()], [true, false, '', false], '还没轮到就露面了'); assert.ok(m.log.heavy().slice(0, 4).every((n) => n > 0), `计数没接上 ${m.log.heavy()}`);
    const idle = async () => { const { stock } = moving(); for (let i = 0; i < 40; i += 1) { await m.run(48); if (!stock.busy && i > 3) return; } assert.fail('停着的时候备页备不完'); }, same = (was, what) => assert.deepEqual(m.log.heavy(), was, `${what} [解图, 着色器, getImageData, 传大图, 大 setData]`);
    let was = m.log.heavy(); m.go(); await m.run(48); assert.deepEqual([d.wait, d.ready], [false, true], '备好了却没马上演');
    while (d.btn !== '盖章') { same(was, '出现'); await m.run(16); } await idle(); was = m.log.heavy(); // 前面各站的页只在停着的时候备
    m.vm.onButton(); while (d.btn !== '回到票夹') { same(was, '盖章、清点'); await m.run(16); } await idle(); was = m.log.heavy();
    for (const d of [-1, 1, 1]) { m.vm._job.film.hand.go(d); await m.run(16); while (moving().hand.busy) { same(was, '手翻'); await m.run(16); } await idle(); was = m.log.heavy(); } m.vm.onButton(); await until(m, () => m.log.events.some(([e]) => e === 'done'), '演完');
    same(was, '合上'); assert.deepEqual([...new Set(m.vm.marks().map((q) => q.name))], ['pass', 'press', 'hand', 'home']); assert.ok(m.vm.marks().every((q) => q.to > q.from && q.worst < 40));
  } finally { m.end(); }
});

for (const look of ['survival', 'paper', 'stardust', 'cyber']) test(`${look}：点「收下」到画面变化不超过 100 毫秒，备好了、没备好都是`, async () => {
  for (const hot of [true, false]) {
    const m = mount({ look, film: true, data: { ticket, wait: true } }), d = m.vm.data;
    try {
      if (hot) await until(m, () => m.vm._job.set, '热好'); else await m.beat();
      assert.deepEqual([d.wait, d.ready, d.shut], [true, false, null]); m.go();
      if (hot) { await m.run(96); assert.equal(d.ready, true, '早备好了，一百毫秒内就该露'); } else if (look === 'stardust') await until(m, () => d.ready, '备好'); else { assert.ok(d.shut && !d.ready, '没备好，那本合着的没出来'); for (let i = 0; i < 6; i += 1) { await m.run(16); await new Promise((r) => setTimeout(r, 17)); } assert.ok(d.ready || /is-in/.test(d.near), '没动起来'); await until(m, () => d.ready, '备好'); assert.equal(d.shut, null); }
    } finally { m.end(); }
  }
});

// 停着 60 格一共画几次：桌面带衣服一遍画完的 60；末世铺一遍、两层水珠的窄条；城市另有一张小图、一条一个点宽的
const CALM = { paper: [60, 60], stardust: [60, 60], survival: [180, 180], cyber: [60, 180] };
for (const look of ['survival', 'paper', 'stardust', 'cyber']) test(`${look}：停住以后数 60 格，每格都画，书不重画；减弱动态一笔不画；手一碰当格照原样画`, async () => {
  for (const reduced of [false, true]) {
    const m = mount({ look, film: true, reduced, data: { ticket, wait: true } }), d = m.vm.data, sixty = async () => { const a = [m.log.full, m.log.draws]; await m.run(960); return [m.log.full - a[0], m.log.draws - a[1]]; };
    try {
      await until(m, () => m.vm._job.set, '热好'); m.go();
      if (!reduced) { await until(m, () => d.btn === '盖章', '盖章'); await m.run(320); assert.deepEqual(await sixty(), CALM[look], '等盖章：[画在屏上的, 连小图]'); m.vm.onButton(); }
      await until(m, () => d.btn === '回到票夹', '回到票夹'); const { hand } = m.vm._job.film; if (!reduced) { await until(m, () => hand.busy, '纸角掀起来'); m.vm.onDown({ touches: [{ clientX: 200, clientY: 20 }] }); m.vm.onUp({ changedTouches: [{ clientX: 200, clientY: 20 }] }); await until(m, () => !hand.busy && !m.vm._job.film.stock.busy, '落回去'); } await m.run(320); assert.deepEqual(await sixty(), reduced ? [0, 0] : CALM[look], '等回票夹');
      if (!reduced) { const { full } = m.log; hand.go(-1); await m.run(16); assert.ok(m.log.full - full > 3, '动了却还贴着旧的'); }
    } finally { m.end(); }
  }
});

test('点了才开始备、备得慢：走短版，从摊开等盖章接；备好以前不露面；画不出来的那一套也等轮到才露', async () => {
  const m = mount({ look: 'paper', film: true }), d = m.vm.data; try { await until(m, () => d.ready, '第一格'); await m.run(64); assert.equal(d.btn, '盖章'); assert.ok(!feels(m).includes('slam')); } finally { m.end(); }
  const w = mount({ look: 'paper', film: true, gl: false, data: { wait: true } }); try { await w.run(200); assert.deepEqual([w.vm.data.wait, w.vm.data.btn], [true, '']); w.go(); await real(w, () => w.vm.data.btn === '回到票夹'); } finally { w.end(); }
});

test('在底下等着的时候切后台、显卡被收走：回来重备一本，轮到了照样演', async () => {
  const m = mount({ look: 'paper', film: true, data: { ticket, wait: true } }), d = m.vm.data;
  try { await until(m, () => m.vm._job.sceneBook, '备好'); const old = m.vm._job; old.gl.isContextLost = () => true; m.hide(); m.show(); assert.notEqual(m.vm._job, old, '还拿着画不出来的那本'); await until(m, () => m.vm._job.sceneBook, '重备'); assert.equal(d.wait, true); m.go(); await until(m, () => d.ready, '第一格'); } finally { m.end(); }
});

test('按下去都应一声：按钮、盖着动画的时候点、等着按的时候点', async () => {
  const m = mount({ look: 'paper', film: true, data: { wait: true } }), d = m.vm.data, more = (f) => { const n = feels(m).length; f(); return feels(m).slice(n); }, tap = () => { m.touch('onDown', 0.5); m.touch('onUp', 0.5); };
  try { await until(m, () => m.vm._job.sceneBook, '备好'); m.go(); await m.run(48); assert.deepEqual(more(tap), ['tick']); await m.run(48); assert.deepEqual(more(tap), ['tick'], '等盖章的时候点了没回应'); assert.deepEqual(more(() => m.vm.onButton()), ['press']); } finally { m.end(); }
});

test('点一下跳到下一个要按的地方，紧跟着的第二下不把页翻走；手翻一半松手落回去；停在哪一页按回票夹就在哪一页合上', async () => {
  const m = mount({ look: 'paper', film: true }), d = m.vm.data, tap = () => { m.touch('onDown', 0.5); m.touch('onUp', 0.5); };
  try {
    await until(m, () => d.ready, '第一格'); tap(); await m.run(64); assert.equal(d.btn, '盖章');
    m.vm.onButton(); await m.run(64); tap(); tap(); await m.run(64); assert.equal(d.btn, '回到票夹');
    const hand = () => m.vm._job.film.hand, first = m.vm._job.sceneBook.sheets || 0; await m.run(700); assert.equal(hand().at, first, '连点把页翻走了'); hand().go(1); await m.run(900); assert.equal(hand().at, first + 1);
    // 从上半页往下拖一点就松手
    const F = m.vm._job.sceneBook.F, at = (y) => ({ clientX: 200, clientY: y }), ev = (y, up) => ({ touches: up ? [] : [at(y)], changedTouches: [at(y)] }), mid = 422 + F.open[1];
    m.vm.onDown(ev(mid - 120)); for (let y = mid - 120; y < mid - 80; y += 5) { m.vm.onMove(ev(y)); await m.run(32); } assert.equal(hand().busy, true); await m.run(200); m.vm.onUp(ev(mid - 80, true)); await m.run(1500); assert.deepEqual([hand().at, hand().busy], [first + 1, false]);
    m.vm.onDown(ev(mid - 8)); m.vm.onUp(ev(mid - 8, true)); await m.run(1200); assert.equal(hand().at, first, '点上半页的空处往回翻');
    m.vm.onButton(); await m.run(32); assert.equal(d.btn, '', '没有马上合上'); await m.run(300); assert.equal(hand().at, first, '先翻到别处去了'); await finishHome(m, () => m.log.events.some(([e]) => e === 'done'));
  } finally { m.end(); }
});

test('切后台停在那一刻，回来接着走；显卡被收走了从那一刻重备；备到一半走人放干净', async () => {
  const m = mount({ look: 'cyber' }), d = m.vm.data;
  try {
    await until(m, () => d.ready, '第一格'); await m.run(800); m.vm.onCancel(); m.hide(); const was = m.vm._job.film.place, { draws } = m.log;
    await m.run(3000); assert.equal(m.log.draws, draws, '后台还在画'); m.show(); await m.run(32); const now = m.vm._job.film.place; assert.ok(now.t - was.t < 120, `跳了 ${now.t - was.t}`);
    m.hide(); m.vm._job.gl.isContextLost = () => true; const kept = m.vm._job.film.place; m.show(); assert.equal(d.ready, false); await until(m, () => d.ready, '重备'); assert.ok(m.vm._job.film.place.t - kept.t < 200);
  } finally { m.end(); }
  const w = mount({ look: 'stardust', film: true }); await w.beat(); await w.run(300); assert.equal(w.vm.data.ready, false); w.end(); for (let i = 0; i < 20; i += 1) await w.beat(); assert.equal(w.log.freed, w.log.made, '贴图没放干净');
});

test('减弱动态：没有「盖章」，直接是盖好的；一样能翻、能回票夹', async () => {
  const m = mount({ look: 'cyber', reduced: true, data: { ticket } }), d = m.vm.data;
  try {
    await until(m, () => d.btn, '按钮'); assert.equal(d.btn, '回到票夹'); assert.equal(feels(m).length, 0);
    m.vm.onButton(); await until(m, () => m.log.events.some(([e]) => e === 'done'), '演完', 1500); assert.equal(d.go, '查看记录');
  } finally { m.end(); }
});

test('票上的字晚到，不从头演', async () => {
  const m = mount({ look: 'paper', film: true });
  try { await until(m, () => m.vm.data.ready, '第一格'); const job = m.vm._job; m.vm.data.data = { ...m.vm.data.data, ticket }; m.watch(); assert.equal(m.vm._job, job); } finally { m.end(); }
});

for (const look of ['stardust', 'cyber']) test(`${look} 没有 WebGL：换成能翻的那一套，底下有「回到票夹」，按了照样算演完`, async () => {
  const m = mount({ look, film: true, gl: false });
  try {
    await m.beat(); await m.run(100);
    assert.equal(m.vm.data.scene, false);
    assert.ok(m.vm._job.flat[0] && m.vm._job.flat[1]);
    await real(m, () => m.vm.data.btn === '回到票夹'); m.vm.onButton(); m.vm.onButton(); assert.equal(m.log.events.filter(([e]) => e === 'done').length, 1);
  } finally { m.end(); }
});

/* 看过的再进来 */
const seen = { seen: true, actions: [{ type: 'share', text: '分享' }, { type: 'again', text: '再走一条线' }, { type: 'record', text: '这一趟的记录' }] };
for (const look of ['survival', 'paper', 'stardust', 'cyber']) for (const reduced of [false, true]) test(`${look}${reduced ? ' 减弱动态' : ''}：看过的再进来，第一格就是盖好章的那一页，不重演，手能翻，三个入口都在`, async () => {
  const m = mount({ look, reduced, film: true, data: { ...seen, ticket } }), d = m.vm.data;
  try {
    await m.beat(); assert.ok(d.blank && !d.ready, '还没备好先出空页'); await until(m, () => d.ready, '第一格'); const { film, sceneBook } = m.vm._job, n = sceneBook.sheets || 0; // 盖章那一页排在各站后面
    assert.deepEqual([film.hand.at, d.btn, d.wallet, d.acts.length], [n, '', false, 3]); await m.run(3000); assert.deepEqual([film.hand.at, d.btn, m.log.events.some(([e]) => e === 'done')], [n, '', false], '自己往下演了'); assert.equal(feels(m).length, 0);
    const slide = async (a, b) => { const ev = (x, up) => ({ touches: up ? [] : [{ clientX: x, clientY: 500 }], changedTouches: [{ clientX: x, clientY: 500 }] }); m.vm.onDown(ev(a)); for (let k = 1; k <= 6; k += 1) { m.vm.onMove(ev(a + (b - a) * k / 6)); await m.run(16); } m.vm.onUp(ev(b, true)); await m.run(1200); };
    await slide(300, 180); assert.equal(film.hand.at, n + 1, '往左滑没翻'); await slide(120, 240); assert.equal(film.hand.at, n, '往右滑没翻回来'); film.hand.go(1); await m.run(1200); assert.equal(film.hand.at, n + 1); film.hand.go(-1); await m.run(1200); assert.equal(film.hand.at, n);
    for (let k = n - 1; k >= 0; k -= 1) { film.hand.go(-1); await until(m, () => film.hand.at === k && !film.hand.busy, `翻回第 ${k} 页`); }
    const act = (type) => m.vm.onAct({ currentTarget: { dataset: { type } } }), acts = () => m.log.events.filter(([e]) => e === 'act').map(([, q]) => q.type); act('again'); act('record'); act('back'); await m.run(48); assert.deepEqual([acts(), d.leaving, d.acts], [['again', 'record'], true, []], '左上返回：先合上'); await finishHome(m, () => acts().length === 3); assert.deepEqual([acts()[2], m.log.events.some(([e]) => e === 'done')], ['back', false]);
  } finally { m.end(); }
  await new Promise((r) => { setTimeout(r, 1050); }); assert.equal(m.log.freed, m.log.made, '合好再走的，换页的动画走完才放');
});

for (const [name, how, gl2] of [['星尘', { look: 'stardust' }, true], ['城市', { look: 'cyber' }, true], ['末世', { look: 'survival' }, true], ['纸本', { look: 'paper' }, true], ['另开的画布拿不到 WebGL，用平页拼', { look: 'paper' }, false], ['本来就是平页', { look: 'paper', gl: false }, true]]) test(`分享图 · ${name}：按屏幕真实倍数画一张，只画一次，屏上那块画布不碰，用完的都收`, async () => {
  const m = mount({ film: true, data: seen, ...how }), d = m.vm.data, tap = () => m.vm.onAct({ currentTarget: { dataset: { type: 'share' } } }), acts = () => m.log.events.filter(([e]) => e === 'act').map(([, q]) => q), saved = [], lost = [];
  const make = wx.createOffscreenCanvas; wx.createOffscreenCanvas = (o) => { const c = make(o), get = c.getContext; if (o.type === 'webgl') c.getContext = (k) => { if (!gl2) return null; const g = get(k); return new Proxy(g, { get: (t, n) => (n === 'isContextLost' ? () => false : n === 'getExtension' ? (x) => (x === 'WEBGL_lose_context' ? { loseContext: () => lost.push(c) } : {}) : t[n]) }); }; Object.assign(c, { width: o.width, height: o.height }); return c; };
  wx.canvasToTempFilePath = (o) => { saved.push([o.canvas.width, o.canvas.height]); setImmediate(() => o.success({ tempFilePath: `/tmp/${saved.length}.jpg` })); };
  const wait = async (ok, what) => { for (let i = 0; i < 300 && !ok(); i += 1) { await m.run(32); await new Promise((r) => setTimeout(r, 1)); } assert.ok(ok(), what); };
  try {
    await wait(() => d.ready, '第一格'); const main = m.vm._job.gl; tap(); tap(); assert.equal(d.busy, true); await wait(() => acts().length, '出图'); assert.deepEqual(acts(), [{ type: 'share', payload: { path: '/tmp/1.jpg' } }]); assert.equal(d.busy, false);
    tap(); await wait(() => acts().length === 2, '第二次'); assert.equal(saved.length, 1, '同一本画了两次'); assert.ok(saved[0][0] >= 358 * 3 && saved[0][1] > saved[0][0], `${saved[0]} 不够清楚`);
    if (how.gl !== false) { assert.equal(lost.length, gl2 ? 1 : 0); assert.equal(main, m.vm._job.gl); const { draws } = m.log; await m.run(300); assert.ok(m.log.draws > draws, '画完屏上不动了'); }
  } finally { m.end(); }
  assert.equal(m.log.freed, m.log.made); assert.ok(m.log.open.slice(4).every((c) => c.width === 1), '画布没收');
});

test('分享图上的三颗骰子：四套各是各的料，不随输赢变绿变红，数字都看得清', () => {
  const { stuff } = require(path.join(DIR, 'share.js')), { skin } = require('../../pages/playrun/skins/index.js'), { contrast } = require('../../pages/playrun/core/tint.js'), body = {};
  for (const l of ['stardust', 'paper', 'survival', 'cyber']) for (const p of ['default', 'red', 'yellow', 'blue', 'white']) { const { plain } = stuff(skin(l, p)); body[l + p] = plain.body; [plain.body, plain.face].forEach((g) => assert.ok(contrast(plain.num, g) >= 4, `${l} ${p} ${contrast(plain.num, g)}`)); }
  assert.equal(new Set(['stardust', 'paper', 'survival', 'cyber'].map((l) => body[`${l}default`])).size, 4); assert.notEqual(body.cyberdefault, body.cyberred, '配色没跟着走');
});

test('分享图没存成：说一声，按钮还能再点；画到一半走人不再说话', async () => {
  const m = mount({ look: 'paper', film: true, data: seen }), d = m.vm.data, tap = () => m.vm.onAct({ currentTarget: { dataset: { type: 'share' } } }), acts = () => m.log.events.filter(([e]) => e === 'act').map(([, q]) => q.type);
  wx.canvasToTempFilePath = (o) => setImmediate(() => o.fail(new Error('x')));
  await until(m, () => d.ready, '第一格'); tap(); await until(m, () => acts().length, '回话'); assert.deepEqual([acts(), d.busy], [['share-failed'], false]); tap(); assert.equal(d.busy, true); m.end(); for (let i = 0; i < 40; i += 1) await m.beat(); assert.equal(acts().length, 1);
});

test('照片画进书里以前不放掉', async () => {
  const pics = [], m = mount({ look: 'paper', film: true, data: { ...seen, trips: [M.passport(whole, play)] } }), { from } = m.vm._job, make = from.createImage; from.createImage = () => { const im = { kind: '2d', width: 40, height: 30, url: '', get src() { return this.url; }, set src(v) { this.url = v; if (v) setImmediate(() => this.onload()); } }; pics.push(im); return im; };
  const P = require(path.join(DIR, 'paper.js')), { open } = P, had = []; P.open = (o) => { had.push(...o.photos.map((p) => p.src)); return open(o); };
  try { await until(m, () => m.vm.data.ready, '第一格'); assert.ok(make && had.length === 1 && had.every(Boolean), `给到书里时已经空了 ${JSON.stringify(had)}`); assert.ok(pics.every((p) => !p.src), '备好了没放'); } finally { P.open = open; m.end(); }
});

/* ---------- 手机上图和画布的规矩 ---------- */
const LOOKS = ['survival', 'paper', 'stardust', 'cyber'], sites = () => ({ ...seen, trips: [M.passport(whole, { ...play, cover: 'cover.jpg', nodes: play.nodes.map((n, i) => ({ ...n, picUrl: '', imgUrl: `site-${i}.jpg` })) })].map((t) => ({ ...t, photos: [{ url: 'mine.jpg' }] })), ticket: { ...ticket, image: 'cover.jpg' } });
const peep = (m, look) => { const P = require(path.join(DIR, `${look === 'cyber' ? 'city' : look}.js`)), { open } = P, got = {}; P.open = (o) => { Object.assign(got, o); return open(o); }; return { got, back: () => { P.open = open; } }; };
for (const look of LOOKS) for (const blank of [false, true]) test(`${look}：${blank ? '图取到了但画出来是空的：退回没图的画法，报一行，不带地址' : '图不许由 WebGL 画布建：手机上画到二维画布是空的。站图、照片、票都有东西'}`, async () => {
  const lines = [], { warn } = console; console.warn = (s) => lines.push(s); const m = mount({ look, film: true, data: sites() }), { got, back } = peep(m, look); m.log.blank = blank;
  try {
    await until(m, () => m.vm.data.ready && m.vm._job.pics.done, '备好'); const job = m.vm._job, stops = got.pages.flatMap((p) => [p.up, p.down]).flatMap((f) => f.stops || []); assert.ok(stops.length);
    if (blank) { stops.forEach((s) => assert.equal(s.image, null)); assert.deepEqual([got.photos.length, got.trip.photos.length, got.ticket.image], [0, 0, null]); assert.ok(lines.includes('[passport-pic] 站图或背包图画出来是空的') && lines.includes('[passport-pic] 票或照片画出来是空的'), lines.join()); assert.doesNotMatch(lines.join(), /jpg/); return; }
    assert.ok(stops.some((s) => s.image)); stops.forEach((s) => assert.ok(!s.image || s.image.inked, `${s.name} 是空的`)); assert.ok(job.pics.get('site-0.jpg')); assert.deepEqual([got.photos.map((p) => p.kind), got.ticket.image.kind, lines], [['2d'], '2d', []]);
  } finally { console.warn = warn; back(); m.end(); }
});

test('看过的，画布画不出来：平页也是翻开、盖好章的那一页，底下不是「回到票夹」', async () => {
  const m = mount({ look: 'paper', film: true, gl: false, data: seen }), d = m.vm.data;
  try { await m.beat(); for (let i = 0; i < 40 && !d.ready; i += 1) { await m.run(32); await new Promise((r) => setTimeout(r, 5)); } assert.equal(d.ready, true); assert.deepEqual([d.scene, d.btn, m.vm._job.book.at, d.acts.length, !!m.vm._job.seal], [false, '', 2, 3, true]); m.touch('onDown', -0.5); m.touch('onUp', -0.5); await new Promise((r) => setTimeout(r, 1)); for (let i = 0; i < 80 && m.vm._job.book.at === 2; i += 1) { await m.run(32); await new Promise((r) => setTimeout(r, 5)); } assert.equal(m.vm._job.book.at, 1, '能翻'); } finally { m.end(); }
});

test('看过的，数据还没到：先是翻开的空页，到了补上；站点晚到也补', async () => {
  const m = mount({ look: 'paper', film: true, data: { ...seen, trips: [] } }), d = m.vm.data, put = (t) => { d.data = { ...d.data, trips: [t] }; m.watch(); };
  try { await m.run(200); assert.deepEqual([d.on, d.scene, d.ready, !!d.blank, d.acts.length], [true, false, false, true, 0]); m.touch('onDown', 0.5); m.touch('onMove', 0.2); m.touch('onUp', 0.2);
    put(M.passport(whole, null)); put(M.passport(whole, play)); await until(m, () => d.ready, '补上'); assert.deepEqual([m.vm._job.all[1].trip.to, d.acts.length], ['第3处', 3]); } finally { m.end(); }
});

// 故事页是 Skyline：fixed 跳出总控那一层、整层被故事页压住；普通 view 就是定位基准，没写大小的一层高 0，里头的全没了
test('不用 fixed，也不用自己是 fixed 的组件；从外到里每一层都有大小', () => {
  const read = (n) => fs.readFileSync(path.join(DIR, n), 'utf8'), css = (fs.readFileSync(path.join(DIR, 'lib/skins/cta.wxss'), 'utf8') + read('index.wxss').replace('@import "./lib/skins/cta.wxss";', '')).replace(/\/\*[\s\S]*?\*\//g, ''), wxml = read('index.wxml').replace(/<!--[\s\S]*?-->/g, '');
  for (const n of ['index.wxss', 'index.wxml', 'index.js']) assert.doesNotMatch(read(n).replace(/\/\*[\s\S]*?\*\//g, ''), /position\s*:\s*fixed/, n);
  Object.values(JSON.parse(read('index.json')).usingComponents).forEach((p) => assert.doesNotMatch(fs.readFileSync(path.join(DIR, '../..', `${p}.wxss`), 'utf8'), /position\s*:\s*fixed/, p));
  const rules = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].map(([, k, v]) => [k.trim(), v]), sized = (c, inline) => { const all = rules.filter(([k]) => k === c).map(([, v]) => v).join(';') + inline; return /(^|[;\s])width\s*:/.test(all) && /(^|[;\s])height\s*:/.test(all); };
  assert.match(read('index.js'), /virtualHost: true/); assert.match(fs.readFileSync(path.join(DIR, '../../pages/playrun/components/run-stage/index.wxss'), 'utf8'), /\.rs \{ position: absolute; left: 0; top: 0; right: 0; bottom: 0;/, '没有外壳，铺满的靠它');
  const views = [...wxml.matchAll(/<(?:view|canvas)\b[^>]*>/g)].map(([t]) => [`.${/class="([\w-]+)/.exec(t)[1]}`, (/style="([^"]*)/.exec(t) || [0, ''])[1]]); assert.ok(views.length > 9);
  // 平页那本的高由里头两张写了高的画布撑开；小三角是边框画的
  views.filter(([c]) => !['.rp__book', '.rp__play'].includes(c)).forEach(([c, inline]) => assert.ok(sized(c, `;${inline}`), `${c} 没写大小`));
});

test('备书：零碎的几步并在一帧里，不一步让一帧；干满 8 毫秒、连着并了三步就让', async () => {
  const P = require(path.join(DIR, 'paper.js')), { open } = P, seen = {}, m = mount({ look: 'paper', film: true, data: { wait: true } }), real = global.wx.createOffscreenCanvas;
  P.open = async (o) => { let done = false; const w = Promise.all([1, 2, 3].map(() => o.rest())).then(() => { done = true; }); for (let i = 0; i < 20; i += 1) await null; seen.small = done; await w; done = false; const v = o.rest().then(() => { done = true; }); for (let i = 0; i < 20; i += 1) await null; seen.fourth = done; await v; real(); done = false; const b = o.rest().then(() => { done = true; }); for (let i = 0; i < 20; i += 1) await null; seen.big = done; await b; return open(o); };
  try { await until(m, () => m.vm._job.sceneBook, '备好'); assert.deepEqual(seen, { small: true, fourth: false, big: false }); } finally { P.open = open; m.end(); }
});

/* ---------- 盖完章：自己划到底、划回来、在哪页都能合上 ---------- */
const TAIL = ['survival', 'paper', 'stardust', 'cyber'], more = { sum: { km: 3.2, minutes: 112, steps: 6420, hp: 18 }, got: { badges: [{ name: '拾光者', image: 'badge.jpg' }], badgeTotal: 8, rewards: [{ name: '热饮券', taken: true }] } }, full = (card) => ({ trips: [M.passport(whole, { ...play, ...more, card })], ticket });
const reel = (m) => {
  const d = m.vm.data, film = () => m.vm._job.film, mid = () => 422 + m.vm._job.sceneBook.F.open[1], ev = (y, up) => ({ touches: up ? [] : [{ clientX: 200, clientY: y }], changedTouches: [{ clientX: 200, clientY: y }] }), done = () => m.log.events.some(([e]) => e === 'done'), acts = () => m.log.events.filter(([e]) => e === 'act').map(([, q]) => q.type);
  const drag = async (a, b) => { m.vm.onDown(ev(mid() + a)); for (let k = 1; k <= 8; k += 1) { m.vm.onMove(ev(mid() + a + (b - a) * k / 8)); await m.run(16); } m.vm.onUp(ev(mid() + b, true)); await m.run(64); };
  const to = async (i) => { const up = i > film().hand.at; await until(m, () => film().stock.ready(i), `备好第 ${i} 页`); await drag(up ? 150 : -150, up ? -120 : 120); await until(m, () => film().hand.at === i && !film().hand.busy, `第 ${i} 页`); await m.run(64); };
  const stamped = async () => { if (!m.vm._job.set) await until(m, () => m.vm._job.sceneBook, '备好'); if (d.wait) m.go(); await until(m, () => d.btn === '盖章', '盖章'); m.vm.onButton(); await until(m, () => d.btn === '回到票夹', '盖好'); await until(m, () => !film().stock.busy && m.vm._job.pics.done, '备页'); };
  return { d, film, drag, to, stamped, done, acts, ev, mid };
};
for (const look of TAIL) {
  test(`${look}：盖完章停住不自己翻；往上划到底、划回两页、从中间就地合上，按定稿时刻回票夹`, async () => {
    const m = mount({ look, film: true, data: { ...full({ url: 'map.jpg', title: 'x' }), wait: true } }), r = reel(m);
    try {
      await r.stamped(); const n = m.vm._job.sceneBook.sheets, { hand } = r.film(); assert.deepEqual([hand.at, hand.end], [n, n + 4]); await m.run(3000); assert.equal(hand.at, n, '自己翻了'); await until(m, () => !hand.busy, '纸角落回去'); assert.equal(r.d.pair, false);
      for (let i = n + 1; i <= n + 4; i += 1) { await r.to(i); assert.equal(!!r.d.pair, i === n + 3, `第 ${i} 页`); } assert.ok(r.d.say.length > 0); await r.to(n + 3); assert.ok(r.d.pair); wx.canvasToTempFilePath = (o) => { setImmediate(() => o.success({ tempFilePath: '/tmp/trip.jpg' })); }; m.vm.onAct({ currentTarget: { dataset: { type: 'save' } } }); for (let k = 0; k < 400 && !r.acts().length; k += 1) { await m.run(32); await new Promise((q) => setTimeout(q, 1)); } assert.deepEqual(m.log.events.filter(([e]) => e === 'act').map(([, q]) => q), [{ type: 'save', payload: { path: '/tmp/trip.jpg' } }], '保存图片没带图'); await r.to(n + 2); assert.equal(r.d.pair, false);
      const seen = [], { sceneBook } = m.vm._job, { scene } = sceneBook; sceneBook.scene = (...a) => { seen.push(a); return scene(...a); }; m.vm.onButton(); assert.equal(home.ms, 1890); assert.ok(home.ms >= 1600 && home.ms <= 2200, "业主 12-24：合上到回票夹 1.6 到 2.2 秒"); assert.deepEqual(home.side, [1242, 1436]);
      await m.run(home.side[0] - 16); assert.equal(r.d.wallet, false);
      await m.run(16); assert.equal(r.d.wallet, true);
      await finishHome(m, r.done); assert.ok(seen.every((a) => a[0] === 'home' && a[3].at === n + 2), '先翻到别处再合'); assert.equal(r.d.wallet, true);
    } finally { m.end(); }
  });
  test(`${look}：最后一页再往上划也合上；合到一半点一下快进`, async () => {
    const m = mount({ look, film: true, data: { ...full(null), wait: true } }), r = reel(m);
    try { await r.stamped(); const n = m.vm._job.sceneBook.sheets; for (let i = n + 1; i <= n + 3; i += 1) await r.to(i); await m.run(2500); await r.drag(150, -60); await until(m, () => r.d.btn === '', '合上'); assert.equal(r.d.leaving, true); await m.run(300); assert.equal(r.done(), false); m.vm.onDown(r.ev(400)); m.vm.onUp(r.ev(400, true)); await m.run(64); assert.equal(r.done(), true, '没快进'); } finally { m.end(); }
  });
  test(`${look}：看过的重开，停在盖章，划两页，左上返回先合上再走；显卡里的都放干净`, async () => {
    const m = mount({ look, film: true, data: { ...full({ url: 'map.jpg' }), ...seen } }), r = reel(m);
    try { await until(m, () => r.d.ready, '第一格'); const n = m.vm._job.sceneBook.sheets; assert.equal(r.film().hand.at, n); await until(m, () => r.film().hand.end === n + 4, '路线卡'); await r.to(n + 1); await r.to(n + 2); m.vm.onAct({ currentTarget: { dataset: { type: 'back' } } }); m.vm.onAct({ currentTarget: { dataset: { type: 'back' } } }); await finishHome(m, () => r.acts().length); assert.deepEqual([r.acts(), r.done()], [['back'], false]); } finally { m.end(); }
    await new Promise((q) => { setTimeout(q, 1050); }); assert.equal(m.log.freed, m.log.made);
  });
  test(`${look}：手里拿着纸切后台，放下；合到一半切后台，停在那一刻，回来接着合`, async () => {
    const m = mount({ look, film: true, data: { ...full(null), wait: true } }), r = reel(m);
    try {
      await r.stamped(); const n = m.vm._job.sceneBook.sheets; await until(m, () => r.film().stock.ready(n + 1), '备好'); m.vm.onDown(r.ev(r.mid() + 150)); for (let k = 1; k <= 5; k += 1) { m.vm.onMove(r.ev(r.mid() + 150 - 8 * k)); await m.run(16); } m.hide(); const { draws } = m.log; await m.run(500); assert.equal(m.log.draws, draws, '后台还在画'); m.show(); await until(m, () => !r.film().hand.busy, '放下'); assert.equal(r.film().hand.at, n);
      m.vm.onButton(); await until(m, () => r.film().place.t > 300, '合到一半'); m.hide(); const was = r.film().place.t; await m.run(3000); m.show(); await m.run(32); assert.ok(r.film().place.t - was < 120 && !r.done()); await finishHome(m, r.done);
    } finally { m.end(); }
  });
}
test('拿着东西：返回和底下那排跟着暗、点不动；手机返回手势先贴回去；贴回去再亮', async () => {
  const S = require('../playrun/passport-samples.js'), m = mount({ look: 'cyber', film: true, data: { trips: [{ ...S.sample('半路').trip, photos: [{ url: 'mine.jpg', mine: true }] }], ticket } }), r = reel(m), tap = async (x, y) => { const e = { clientX: x, clientY: y }; m.vm.onDown({ touches: [e] }); m.vm.onUp({ touches: [], changedTouches: [e] }); await m.run(64); };
  try {
    await until(m, () => r.d.ready, '第一格'); await until(m, () => m.vm._job.pics.done, '图');
    const { F, Z } = m.vm._job.sceneBook, film = r.film(), x = 195 + F.open[0] + Z.W * F.s * .25, y = r.mid() - Z.H * F.s * .5;
    await tap(x, y); await until(m, () => film.holding, '拿起来'); await m.run(800);
    m.vm.onAct({ currentTarget: { dataset: { type: 'back' } } }); m.vm.onButton(); await m.run(900);
    assert.deepEqual([!!film.holding, r.acts()], [true, []], '暗着的按钮还点得动');
    m.vm.onHeld(); await until(m, () => !film.holding, '返回手势贴回去', 700); assert.deepEqual([r.d.lifted, r.acts()], [false, []]);
  } finally { m.end(); }
  const read = (f) => require('node:fs').readFileSync(require('node:path').join(__dirname, '../../subpackagePass/run-passport', f), 'utf8'), wxml = read('index.wxml'), css = read('index.wxss');
  for (const name of ['rp__wallet', 'rp__btn ', 'rp__back--on', 'rp__acts']) assert.match(wxml, new RegExp(`class="[^"]*${name}[^"]*(\\{\\{[^}]*\\}\\}[^"]*)*\\{\\{lifted \\? 'is-lifted' : ''\\}\\}`), name);
  assert.doesNotMatch(css, /\.rp__(wallet|btn)\.is-lifted/, '没露面的那两层不许被带出来');
  assert.match(css, /\.is-lifted[^{]*\{[^}]*opacity: \.3;[^}]*pointer-events: none;/);
  assert.match(wxml, /<cy-back-guard show="\{\{lifted\}\}" bind:back="onHeld"/);
});
test('路线卡后来才补进来：书不重开、不闪；晚到的加在后面，正拿着纸到的放下再加，翻过头才到的这次没有，一直没到就没有', async () => {
  for (const [how, tail] of [['晚到', 3], ['拿着纸', 3], ['翻过头', 2], ['没到', 2], ['看过的', 3]]) {
    const again = how === '看过的', m = mount({ look: 'cyber', film: true, data: { ...full(null), ...(again ? seen : { wait: true }) } }), r = reel(m), give = () => { m.vm.data.data = { ...m.vm.data.data, trips: full({ url: 'map.jpg', title: 'x' }).trips }; m.watch(); };
    try {
      if (again) await until(m, () => r.d.ready, '第一格'); else await r.stamped(); const job = m.vm._job, n = job.sceneBook.sheets; await until(m, () => r.film().stock.ready(n + 1) && !r.film().stock.busy, '备好');
      if (how === '翻过头') await r.to(n + 1); if (how === '拿着纸') { m.vm.onDown(r.ev(r.mid() + 150)); for (let k = 1; k <= 3; k += 1) { m.vm.onMove(r.ev(r.mid() + 150 - 8 * k)); await m.run(16); } } if (how !== '没到') give(); await m.run(500);
      if (how === '拿着纸') { assert.equal(r.film().hand.end, n + 3, '手里拿着纸就加了'); m.vm.onUp(r.ev(r.mid() + 126, true)); await m.run(1500); } if (how === '翻过头') { await r.to(n); await m.run(600); }
      assert.deepEqual([m.vm._job === job, r.d.ready, r.film().hand.at, r.film().hand.end - n - 1], [true, true, n, tail], how);
    } finally { m.end(); }
  }
});
test('平页：页数、页序一样；路线卡晚到也加；停在那一页才有两颗；最后一页往上划就走', async () => {
  const m = mount({ look: 'paper', film: true, gl: false, data: full(null) }), d = m.vm.data, at = () => m.vm._job.book.at, idle = async (ok, what) => { for (let i = 0; i < 80 && !ok(); i += 1) { await m.run(32); await new Promise((q) => setTimeout(q, 5)); } assert.ok(ok(), what); }, next = async () => { const was = at(); m.touch('onDown', 0.5); m.touch('onUp', 0.5); await idle(() => at() === was + 1, `第 ${was + 1} 页`); };
  try { await idle(() => d.ready, '备好'); const n = m.vm._job.all.length; m.vm.data.data = { ...d.data, trips: full({ url: 'map.jpg' }).trips }; m.watch(); await idle(() => m.vm._job.all.length === n + 2, '路线卡'); const last = m.vm._job.all.length / 2 - 1; for (let i = 1; i <= last; i += 1) { await next(); assert.equal(!!d.pair, i === last - 1, `第 ${i} 页`); }
    m.touch('onDown', 0.6); m.touch('onMove', 0.1); m.touch('onUp', 0.1); assert.equal(m.log.events.filter(([e]) => e === 'done').length, 1); } finally { m.end(); }
});

for (const look of TAIL) for (const reduced of [false, true]) test(`${look}${reduced ? ' 减弱动态' : ''}：走到一半，直接翻开在最近走过的那一站，没有盖章的按钮；前后都能划；合上不去票夹，说 close；点照片放大再收回，不翻页`, async () => {
  const S = require('../playrun/passport-samples.js'), m = mount({ look, reduced, film: true, data: { trips: [{ ...S.sample('半路').trip, photos: [{ url: 'mine.jpg', mine: true }] }], ticket } }), r = reel(m), tap = async (x, y) => { const e = { clientX: x, clientY: y }; m.vm.onDown({ touches: [e] }); m.vm.onUp({ touches: [], changedTouches: [e] }); await m.run(64); };
  try {
    await until(m, () => r.d.ready, '第一格'); await until(m, () => m.vm._job.pics.done, '图'); const { hand } = r.film(), n = m.vm._job.sceneBook.sheets; assert.ok(!m.vm._job.sceneBook.things.some((q) => /^photo/.test(q.id)), '站页上贴了照片'); assert.deepEqual([n, hand.at, hand.end, r.d.btn, r.d.acts.length, r.d.seen], [1, 1, 4, '', 0, true]);
    const { F, Z } = m.vm._job.sceneBook, x = 195 + F.open[0] + (look === 'cyber' ? 1 : -1) * Z.W * F.s * .25, y = r.mid() - Z.H * F.s * .5; const say = r.d.say, film = r.film(); await tap(x, y); await until(m, () => film.holding, '拿起来'); assert.match(r.d.say, /自己拍的/); assert.equal(r.d.lifted, true, '标题没让开'); await m.run(800); assert.equal(hand.at, n);
    await tap(x, y); await until(m, () => !film.holding, '贴回去', 700); assert.deepEqual([hand.at, r.d.say, r.d.lifted], [n, say, false], '点照片却翻了页'); assert.ok(m.log.open.filter((c) => c.width === 1024).length === 0, '拿起来那几张画布没收');
    if (!reduced) { await r.to(n + 1); await r.to(n); await r.to(n - 1); } m.vm.onAct({ currentTarget: { dataset: { type: 'back' } } }); await until(m, () => r.acts().length, '合好', 1600); assert.deepEqual([r.acts(), r.done(), r.d.wallet], [['close'], false, false]);
  } finally { m.end(); }
  await new Promise((q) => { setTimeout(q, 1050); }); assert.equal(m.log.freed, m.log.made);
});

for (const look of TAIL) test(`${look}：路线卡晚到，清点那一页去掉重复的那句，停着的时候重排，旧的贴图放掉`, async () => {
  const said = { ...play, ...more, ending: '伞还了回去。' }, of = (card) => [M.passport(whole, { ...said, card })], m = mount({ look, film: true, data: { trips: of(null), ticket, wait: true } }), r = reel(m);
  try {
    await r.stamped(); const b = m.vm._job.sceneBook, was = [], { again } = b; const f = r.film(); b.again = async (s) => { was.push(s); const live = m.log.made - m.log.freed; await again(s); was.push(m.log.made - m.log.freed - live); };
    m.vm.data.data = { ...m.vm.data.data, trips: of({ url: 'map.jpg' }) }; m.watch(); await until(m, () => was.length === 2, '重排'); assert.equal(was[0], ''); assert.ok(was[1] <= 0, `多留了 ${was[1]} 张`); assert.equal(f.hand.end, b.sheets + 4); for (let i = b.sheets + 1; i <= b.sheets + 4; i += 1) await r.to(i); await m.run(2500);
  } finally { m.end(); }
  await new Promise((q) => { setTimeout(q, 1050); }); assert.equal(m.log.freed, m.log.made);
});
for (const look of ['stardust', 'cyber']) test(`${look}：盖完章，掀开和盖章用的整图放掉，之后照样翻、照样合；等盖章的时候最多备两页`, async () => {
  const m = mount({ look, film: true, data: { ...full(null), wait: true } }), r = reel(m);
  try { await until(m, () => m.vm._job.set, '热好'); const b = m.vm._job.sceneBook, { spent } = b; let gone = 0; b.spent = () => { const was = m.log.freed; spent(); gone += m.log.freed - was; }; m.go(); await until(m, () => r.d.btn === '盖章', '盖章'); await m.run(1200); assert.equal(gone, 0); assert.ok(r.film().stock.held.length <= 2); m.vm.onButton(); await until(m, () => r.d.btn === '回到票夹', '盖好'); await m.run(64); assert.equal(gone, look === 'cyber' ? 2 : 1); await r.to(b.sheets + 1); await r.to(b.sheets); m.vm.onButton(); await finishHome(m, r.done); } finally { m.end(); }
  await new Promise((q) => { setTimeout(q, 1050); }); assert.equal(m.log.freed, m.log.made);
});
};
