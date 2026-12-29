'use strict';
// sky-d 1220(业主:游戏太卡 → Skyline):路线飞越在 Skyline 上由 worklet 在 UI 线程驱动相机与标记(fly-sky.js),
//   飞行中逻辑层不再逐帧 setData 相机 / 标记(z32 真机:飞越 28% 掉帧、p99 42ms,原因是每 150ms 一次 cam + mvars 全量写)。
//   WebView 走原来的 this.animate,一行不变;没有 wx.worklet 的 Skyline 退回逐帧 setData + .m3--sky 过渡补间。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const RF = require('../helpers/route-fly.js');
const MAN = JSON.parse(fs.readFileSync(path.join(ROOT, '../assets/xfer-20261207/maps/9914301.json'), 'utf8'));

/** 假 wx.worklet:shared 是普通对象,timing 记下参数,applyAnimatedStyle 记下 selector → updater */
function fakeWorklet() {
  const log = { timing: [], cancel: 0 };
  return { log, api: { shared: (v) => ({ value: v }), timing: (to, cfg) => { log.timing.push({ to, cfg }); return { anim: to }; }, Easing: { linear: 'linear' }, cancelAnimation: () => { log.cancel++; } } };
}

function mount(props, opts) {
  let def;
  global.Component = (d) => { def = d; };
  global.getApp = () => ({ globalData: {} });
  global.wx = { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }), nextTick: (f) => f(), vibrateShort() {} };
  if (opts.worklet) global.wx.worklet = opts.worklet;
  for (const m of ['../../pages/playkit/components/route-fly/index.js', '../../pages/playkit/components/route-fly/fly-sky.js']) delete require.cache[require.resolve(m)];
  require('../../pages/playkit/components/route-fly/index.js');
  const sets = []; const styles = {}; const animated = [];
  const inst = {
    renderer: opts.renderer,
    data: Object.assign({}, def.data, { layout: null, img: '', kind: 'dark', glow: '#5AB8FF', me: '我', card: { city: '', name: 'x', stats: [], chs: [] }, look: 'cyber', pal: 'default', reducedMotion: false }, props),
    setData(o, cb) { sets.push(o); Object.assign(this.data, o); if (cb) cb(); },
    createSelectorQuery() { return { select() { return { boundingClientRect() { return { exec() {} }; } }; }, selectAll() { return { fields() { return { exec() {} }; } }; } }; },
    triggerEvent() {},
  };
  if (opts.worklet) inst.applyAnimatedStyle = (sel, fn) => { styles[sel] = fn; };
  if (opts.animate) { inst.animate = (sel) => { animated.push(sel); }; inst.clearAnimation = () => {}; }
  Object.assign(inst, def.methods); inst._autoplay = false; inst._sp = Promise.resolve({ bake: () => '' }); inst._fxDone = true;
  const si = global.setInterval; global.setInterval = () => 0;
  try { def.lifetimes.attached.call(inst); } finally { global.setInterval = si; }
  return { inst, sets, styles, animated, detach: () => def.lifetimes.detached.call(inst) };
}

/** 虚拟时钟跑完整段飞越(每拍推进 ms),返回飞行中写过 cam / mvars 的次数 */
function fly(m, step) {
  const timers = []; const realST = global.setTimeout; global.setTimeout = (fn) => { timers.push(fn); return timers.length; };
  const realNow = Date.now; let vnow = realNow(); Date.now = () => vnow;
  let camWrites = 0;
  try {
    m.inst.play();
    const from = m.sets.length;
    for (let k = 0; k < 4000 && m.inst._timer; k++) { const fn = timers.shift(); if (!fn) break; vnow += step; const before = m.sets.length; fn(); if (m.inst._timer) for (const o of m.sets.slice(before)) if ('cam' in o || 'mvars' in o) camWrites++; }
    return { camWrites, sets: m.sets.slice(from) };
  } finally { global.setTimeout = realST; Date.now = realNow; }
}

test('Skyline + worklet:起跑绑相机 / 起点 / 终点 / 我 / 站钉 / 光圈 / 旗布,p 用 timing 线性走完 (T_END − T_LOAD) × 慢放;飞行中零 cam / mvars setData', () => {
  const W = fakeWorklet(); const L = RF.layoutFromManifest(MAN);
  const m = mount({ layout: L }, { renderer: 'skyline', worklet: W.api });
  assert.equal(m.inst.data.wk, true, 'worklet 驱动时不挂 .m3--sky 的 150ms 过渡');
  const r = fly(m, 50);
  const pins = m.inst.data.pins.length;
  const want = ['.m3__cam', '#mks', '#mkf', '#mkm', '#mkfc'].concat(Array.from({ length: pins }, (x, i) => '#mk' + i), Array.from({ length: pins }, (x, i) => '#mkr' + i));
  assert.deepEqual(Object.keys(m.styles).sort(), want.sort());
  assert.equal(W.log.timing.length, 1);
  assert.deepEqual([W.log.timing[0].to, W.log.timing[0].cfg.easing, Math.round(W.log.timing[0].cfg.duration)], [1, 'linear', Math.round(m.inst._tl.T_END - RF.T_LOAD)]);
  assert.equal(r.camWrites, 0, '飞行中相机 / 标记不走 setData');
  // 跑完:timing 停住、p 落到 1,静态终帧照写(截图 / 卡片),站点全亮
  assert.equal(W.log.cancel, 1); assert.equal(m.inst._wk, null);
  assert.ok(m.inst.data.cardOn); assert.ok(m.inst.data.cam.startsWith('transform:'));
  // 读数跳动是 this.animate,Skyline 不支持:worklet 路径不调
  assert.match(read('pages/playkit/components/route-fly/index.js'), /if \(this\._anim && !this\._wk && this\._lastLv\) this\._bump\(\);/);
});

test('updater 与静态帧同式:取样点上相机串 = RF.camCss,标记 = RF.project 落点,站钉弹跳 / 光圈 = 时间线;样间线性', () => {
  const W = fakeWorklet(); const L = RF.layoutFromManifest(MAN);
  const m = mount({ layout: L }, { renderer: 'skyline', worklet: W.api });
  const timers = []; const realST = global.setTimeout; global.setTimeout = (fn) => { timers.push(fn); return 1; };
  try { m.inst.play(); } finally { global.setTimeout = realST; }
  const s = m.inst._wk; const tl = m.inst._tl; const pts = m.inst._pts;
  for (const t of [RF.T_LOAD, RF.T_LOAD + 1000, RF.T_LOAD + 2500, tl.rideEnd, tl.T_END]) {
    // 取样点(等距约 50ms;最后一拍是 T_END)
    const tq = t >= tl.T_END ? tl.T_END : s.t0 + Math.round((t - s.t0) / s.step) * s.step;
    s.p.value = (tq - s.t0) / s.span;
    const f = tl.frameAt(tq);
    assert.equal('transform:' + m.styles['.m3__cam']().transform, RF.camCss(f.cam), 't=' + tq);
    const p0 = RF.project(f.cam, pts[0], 390, 844, 0.6);
    const mk = m.styles['#mks']().transform.match(/translate\((-?[\d.]+)px,(-?[\d.]+)px\)/);
    assert.ok(Math.abs(+mk[1] - p0.x) < 0.11 && Math.abs(+mk[2] - p0.y) < 0.11, 't=' + tq);
    const pin = m.styles['#mk0']().transform.match(/scale\(([\d.]+)\)/);
    assert.ok(Math.abs(+pin[1] - f.pin[0].sc) < 0.001);
    const ring = m.styles['#mkr0']();
    assert.ok(Math.abs(ring.opacity - f.pin[0].ro) < 1e-9);
  }
  // 两样之间:按 p 线性插值(相机 x 落在两样之间)
  const ta = s.t0 + 20 * s.step; const a = tl.frameAt(ta).cam.x; const b = tl.frameAt(ta + s.step).cam.x;
  s.p.value = (ta + s.step / 2 - s.t0) / s.span;
  const tx = -Number(m.styles['.m3__cam']().transform.match(/translate\((-?[\d.]+)px/)[1]);
  assert.ok(Math.abs(tx - (a + b) / 2) < 0.06, tx + ' vs ' + (a + b) / 2);
});

test('点地图跳过:timing 停住、p 直接落到 1(终帧),卡照常出;对照截图 seek(t) 落到 t 的进度', () => {
  const W = fakeWorklet(); const L = RF.layoutFromManifest(MAN);
  const m = mount({ layout: L }, { renderer: 'skyline', worklet: W.api });
  const realST = global.setTimeout; global.setTimeout = () => 1;
  try { m.inst.play(); } finally { global.setTimeout = realST; }
  const s = m.inst._wk;
  m.inst.onSkip();
  assert.equal(W.log.cancel, 1); assert.equal(s.p.value, 1); assert.equal(m.inst._wk, null);
  // seek:对照截图停在 t
  const m2 = mount({ layout: L }, { renderer: 'skyline', worklet: W.api });
  global.setTimeout = () => 1;
  try { m2.inst.play(); } finally { global.setTimeout = realST; }
  const s2 = m2.inst._wk; const t = RF.T_LOAD + 2000;
  m2.inst.seek(t);
  assert.ok(Math.abs(s2.p.value - (t - RF.T_LOAD) / (m2.inst._tl.T_END - RF.T_LOAD)) < 1e-9);
});

test('章间骑行:进度条也交给 worklet(.m3eta__bar scaleX = 时间线 eta.k)', () => {
  const W = fakeWorklet(); const L = RF.layoutFromManifest(MAN);
  const m = mount({ layout: L, card: { leg: true, a: 1, b: 2, meters: 300, minutes: 4, title: '站', go: '开始' } }, { renderer: 'skyline', worklet: W.api });
  const realST = global.setTimeout; global.setTimeout = () => 1;
  try { m.inst.play(); } finally { global.setTimeout = realST; }
  const s = m.inst._wk; const tl = m.inst._tl;
  assert.ok(m.styles['.m3eta__bar']);
  const t = 1500; s.p.value = (t - s.t0) / s.span; const f = tl.frameAt(t);
  assert.equal(m.styles['.m3eta__bar']().transform, 'scaleX(' + (f.eta ? f.eta.k : 0).toFixed(4) + ')');
});

test('WebView 不变:不建 worklet、照旧 this.animate;没有 wx.worklet 的 Skyline 退回逐帧 setData + .m3--sky 过渡', () => {
  const L = RF.layoutFromManifest(MAN);
  const web = mount({ layout: L }, { renderer: 'webview', worklet: fakeWorklet().api, animate: true });
  assert.ok(!web.inst.data.wk);
  const r = fly(web, 50);
  assert.ok(web.animated.includes('.m3__cam'), 'WebView 相机仍是 this.animate');
  assert.equal(r.camWrites, 0); assert.equal(web.inst._wk, null);
  assert.deepEqual(Object.keys(web.styles), []);
  const old = mount({ layout: L }, { renderer: 'skyline' });
  assert.notEqual(old.inst.data.wk, true);
  const r2 = fly(old, 150);
  assert.ok(r2.camWrites > 10, '退路:逐帧写相机 ' + r2.camWrites);
  assert.match(read('pages/playkit/components/route-fly/index.wxml'), /<view class="m3 \{\{sky && !wk \? 'm3--sky' : ''\}\}" bindtouchend="onSkip">/);
});

test('fly-sky.js:worklet 函数带指令;at / proj 与 route-fly.js 同式', () => {
  const src = read('pages/playkit/components/route-fly/fly-sky.js');
  assert.equal((src.match(/'worklet';/g) || []).length, 6);
  delete require.cache[require.resolve('../../pages/playkit/components/route-fly/fly-sky.js')];
  const FS = require('../../pages/playkit/components/route-fly/fly-sky.js');
  assert.deepEqual(FS.at(0.5, [0, 10, 2, 20, 4, 30], 2, 3), [2, 20]);
  assert.deepEqual(FS.at(0.75, [0, 10, 2, 20, 4, 30], 2, 3), [3, 25]);
  const c = { tilt: 50, rot: 0.7, s: 1.4, x: 300, y: 200 }; const q = { x: 340, y: 180 };
  const a = FS.proj([c.tilt, c.rot, c.s, c.x, c.y], q.x, q.y, [390, 844, 0.6]); const b = RF.project(c, q, 390, 844, 0.6);
  assert.ok(Math.abs(a[0] - b.x) < 1e-9 && Math.abs(a[1] - b.y) < 1e-9);
});

const flyEvents = read('pages/playkit/components/route-fly/index.wxml').match(/class="m3__img"[^>]*bindload="(\w+)" binderror="(\w+)"/);
for (const renderer of ['skyline', 'webview']) {
  test(renderer + ' 飞越途中卸载：原有相机和标记都停掉', () => {
    const W = fakeWorklet(), cleared = [];
    const m = mount({ layout: RF.layoutFromManifest(MAN) }, { renderer, worklet: W.api, animate: true });
    m.inst.clearAnimation = s => cleared.push(s);
    m.inst.play();
    assert.ok(m.inst._anim);
    m.detach();
    if (renderer === 'skyline') {
      assert.equal(W.log.cancel, 1);
      assert.equal(m.inst._wk, null);
    } else {
      assert.ok(m.animated.length > 0);
      for (const sel of m.animated) assert.ok(cleared.includes(sel), sel);
    }
    assert.ok(!m.inst._timer && !m.inst._anim);
  });
}
for (const event of flyEvents.slice(1)) {
  test('飞越卸载以后才收到 ' + event + ' 不得重启取图或动画', () => {
    const W = fakeWorklet();
    const m = mount({ layout: RF.layoutFromManifest(MAN), img: 'wxfile://fly.jpg' }, { renderer: 'skyline', worklet: W.api });
    m.inst.play();
    assert.ok(m.inst._timer && !m.inst._begun);
    m.detach();
    const n = m.sets.length;
    try {
      m.inst[event]();
      assert.equal(W.log.timing.length, 0);
      assert.equal(m.sets.length, n);
      assert.ok(!m.inst._timer);
    } finally { clearTimeout(m.inst._timer); }
  });
}

test('卸载后才拿到街图模块不再烘图', async () => {
  const W = fakeWorklet();
  const m = mount({ layout: RF.layoutFromManifest(MAN) }, { renderer: 'skyline', worklet: W.api });
  let baked = 0;
  m.inst._sp = Promise.resolve({ bake: () => { baked++; return 'late'; } });
  m.inst._street();
  m.detach();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(baked, 0);
});
