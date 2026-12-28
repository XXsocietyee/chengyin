'use strict';
// 第二十二批：story-air 在 Skyline 下改用共享 worklet 时钟，停 = 取消并写回自身值，不留进行中动画与 transition。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const DIR = path.join(__dirname, '../../pages/playrun/components/story-air');
const M = require(path.join(DIR, 'model.js'));
const { pose } = require(path.join(DIR, 'engine.js'));
const sky = require(path.join(DIR, 'sky.js'));

function makeWorkletMock() {
  const log = { cancelled: [], timings: [] };
  const W = {
    shared(v) { return { value: v }; },
    Easing: { linear: 'linear' },
    timing(to, opts) {
      const anim = { __timing: true, to, opts };
      log.timings.push(anim);
      return anim;
    },
    cancelAnimation(v) {
      log.cancelled.push(v);
      if (v && v.value && v.value.__timing) v.value = v._frozen != null ? v._frozen : 0;
    },
  };
  return { W, log };
}

test('姿势对照：drift / neb / star / rays / motes 与 engine.js pose() 误差 < 0.5px', () => {
  const air = {
    k: 'star', W: 390, H: 844, star: '255,255,255',
    neb: { w: 400, h: 400, u: 'neb.png' }, stars: ['s0.png', 's1.png'],
  };
  const built = M.build(air, 'over');
  const clock = { value: 0 }, rest = { value: 0 };

  // neb
  const nebUp = sky.updaterFor(air, 'neb', clock, rest);
  for (const t of [0, 3.5, 12.2]) {
    clock.value = t;
    const g = built.tracks.neb(0);
    const exp = pose(g, t * 1000).r;
    const got = Number(/rotate\(([-0-9.]+)deg\)/.exec(nebUp().transform)[1]);
    assert.ok(Math.abs(got - exp) < 0.01, `neb t=${t}: ${got} vs ${exp}`);
  }

  // star s0
  const s0Up = sky.updaterFor(air, 's0', clock, rest);
  const seg0 = M.star(0);
  for (const ms of [0, 2000, 5000, 9000]) {
    clock.value = ms / 1000;
    const exp = pose(seg0, ms);
    const got = s0Up();
    const gotS = Number(/scale\(([0-9.]+)\)/.exec(got.transform)[1]);
    assert.ok(Math.abs(gotS - exp.s) < 0.01, `s0 scale ms=${ms}: ${gotS} vs ${exp.s}`);
    assert.ok(Math.abs(got.opacity - exp.o) < 0.01, `s0 opacity ms=${ms}: ${got.opacity} vs ${exp.o}`);
  }

  // drift far
  const farAir = { k: 'cloud', W: 390, H: 844, far: { y: 0, h: 100, u: 'f.png' } };
  const farUp = sky.updaterFor(farAir, 'far', clock, rest);
  const span = 390 * M.TILE.far.n;
  for (const t of [0, 4.2, 15.8]) {
    clock.value = t;
    const exp = -(((t + M.FROM) * M.TILE.far.v) % span);
    const got = Number(/translate\(([-0-9.]+)px/.exec(farUp().transform)[1]);
    assert.ok(Math.abs(got - exp) < 0.5, `far t=${t}: ${got} vs ${exp}`);
  }

  // rays + motes
  const raysUp = sky.raysUpdater(clock);
  clock.value = 6.3;
  assert.ok(Math.abs(Number(/rotate\(([-0-9.]+)deg\)/.exec(raysUp().transform)[1]) - (((6.3 + M.FROM) * 0.02 * 180 / Math.PI) % 360)) < 0.01);
  const motesUp = sky.motesUpdater(clock, 36, 200);
  assert.ok(Math.abs(Number(/translate\(([-0-9.]+)px/.exec(motesUp().transform)[1]) - (((6.3 + M.FROM) * 36) % 200)) < 0.5);
});

test('停下后流星收掉、时钟写回自身且不留动画；再走从停处接上；两份共用一只钟', () => {
  sky.resetForTest();
  const { W, log } = makeWorkletMock();
  const prevWx = global.wx;
  global.wx = { worklet: W };
  try {
    const a = { id: 'under' }, b = { id: 'over' };
    const { clock, rest } = sky.ensure();
    sky.go(a);
    sky.go(b);
    assert.equal(log.timings.length, 1, '两份应共用一只钟、只起一次 timing');
    // 模拟时钟走到 5.3 秒（流星正在飞）
    clock._frozen = 5.3;
    clock.value = 5.3;
    const metUp = sky.meteorUpdater(clock, rest, 390, 844, -26.565);
    assert.ok(metUp().opacity > 0, '飞行中流星应可见');

    // 先停一份，钟仍走
    sky.hold(a);
    assert.equal(log.cancelled.length, 0);
    // 全部停下，取消动画、写回自身、流星收掉
    sky.hold(b);
    assert.equal(log.cancelled.length, 1);
    assert.equal(clock.value, 5.3, '停后时钟值保持不变');
    assert.equal(typeof clock.value, 'number', '不应残留 timing 动画对象');
    assert.equal(rest.value, 1);
    assert.equal(metUp().opacity, 0, '停下后流星必须收掉');

    // 再走：从 5.3 接上，不回 0
    sky.go(a);
    assert.equal(log.timings.length, 2);
    assert.equal(log.timings[1].to, 5.3 + 1e6, '再走必须从停的那一刻接上');
    assert.equal(rest.value, 0);
    sky.hold(a);
  } finally {
    sky.resetForTest();
    global.wx = prevWx;
  }
});

test('组件卸载与换外观解绑 applyAnimatedStyle；stop=true 不启动时钟；CSS 关闭 transition', () => {
  sky.resetForTest();
  const { W, log } = makeWorkletMock();
  const prevWx = global.wx, prevComp = global.Component;
  global.wx = { worklet: W };
  let def = null;
  global.Component = (d) => { def = d; };
  try {
    const file = path.join(DIR, 'index.js');
    delete require.cache[require.resolve(file)];
    require(file);
  } finally {
    global.Component = prevComp;
  }
  try {
    const applied = [], cleared = [];
    const air = { k: 'star', W: 390, H: 844, star: '255,255,255', neb: { w: 400, h: 400, u: 'neb.png' }, stars: ['s0.png', 's1.png'] };
    const inst = Object.assign({
      renderer: 'skyline',
      data: Object.assign({}, def.data, { air, stop: true, part: 'over' }),
      setData(p, cb) { Object.assign(this.data, p); if (cb) cb(); },
      applyAnimatedStyle(sel, up) { applied.push([sel, up]); },
      clearAnimatedStyle(sel) { cleared.push(sel); },
    }, def.methods);
    def.lifetimes.attached.call(inst);
    assert.equal(inst.data.sky, true);
    assert.equal(log.timings.length, 0, 'stop=true/减弱动态时不启动时钟');
    assert.ok(applied.length >= 3, '应绑定 neb/s0/s1/met');
    def.lifetimes.detached.call(inst);
    assert.equal(cleared.length, applied.length, '卸载应全部解绑');

    const wxss = fs.readFileSync(path.join(DIR, 'index.wxss'), 'utf8');
    assert.match(wxss, /\.sa\.is-sky \.sa__o--go,\s*\.sa\.is-sky \.sa__o--star\s*\{\s*transition:\s*none;\s*\}/);
  } finally {
    sky.resetForTest();
    global.wx = prevWx;
  }
});
