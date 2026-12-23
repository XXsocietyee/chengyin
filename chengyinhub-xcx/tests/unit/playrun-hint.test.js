'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const RUN = path.resolve(__dirname, '../../pages/playrun');
const DIR = path.join(RUN, 'components/run-hint');
const { LOOKS, PALS } = require(path.join(RUN, 'core/look.js'));
const { skin, contrast } = require(path.join(RUN, 'skins/index.js'));
const { KINDS, LENGTH, plan, frame, still } = require(path.join(DIR, 'engine/draw.js'));

const opts = (kind, look = 'stardust', more = {}) => ({
  kind, from: { x: 100, y: 300 }, to: { x: 260, y: 180 }, skin: skin(look, 'default'), ...more,
});
const hidden = (list) => list.every((css) => /opacity:0$/.test(css));
const spot = (o, moves, id) => {
  const css = moves[plan(o).findIndex((x) => x.id === id)];
  const m = /translate\((-?[\d.]+)px,(-?[\d.]+)px\)/.exec(css);
  return m && [Number(m[1]), Number(m[2])];
};

test('八种手势 × 四个主题：头尾看不见，中间看得见，没有坏数', () => {
  assert.deepEqual(KINDS, ['tap', 'drag', 'link', 'swipe', 'hold', 'tilt', 'shake', 'throw']);
  for (const look of LOOKS) {
    for (const kind of KINDS) {
      const o = opts(kind, look);
      const size = plan(o).length;
      assert.ok(hidden(frame(o, 0)) && hidden(frame(o, 1)), `${kind} 头尾`);
      for (let p = 0.02; p < 1; p += 0.02) {
        const f = frame(o, p);
        assert.equal(f.length, size);
        assert.doesNotMatch(f.join(), /NaN|undefined|Infinity/, `${kind} ${p}`);
      }
      assert.ok(!hidden(frame(o, 0.5)), `${kind} 中间`);
      assert.ok(!hidden(still(o)), `${kind} 不动的样子`);
      assert.doesNotMatch(plan(o).map((x) => x.css).concat(still(o)).join(), /NaN|undefined/);
      assert.doesNotMatch(plan(o).map((x) => x.css).join(), /clip-path|blend|filter/);
      assert.ok(LENGTH[kind]);
    }
  }
});

test('拖、连、滑从起点走到终点；没给终点也走得动', () => {
  for (const kind of ['drag', 'link', 'swipe']) {
    const o = opts(kind);
    assert.deepEqual(spot(o, frame(o, 0.15), 'tip'), [100, 300]);
    assert.deepEqual(spot(o, frame(o, 0.8), 'tip'), [260, 180]);
    const far = opts(kind, 'paper', { to: null });
    assert.notDeepEqual(spot(far, frame(far, 0.8), 'tip'), [100, 300]);
  }
  const same = opts('link', 'cyber', { to: { x: 100, y: 300 } });
  assert.doesNotMatch(plan(same).map((x) => x.css).concat(frame(same, 0.5), still(same)).join(), /NaN|Infinity/);
});

test('二十套颜色：手势对底至少 3:1', () => {
  for (const look of LOOKS) {
    for (const pal of PALS) {
      const s = skin(look, pal);
      assert.ok(contrast(s.acc, s.bg) >= 3, `${look} ${pal} ${contrast(s.acc, s.bg)}`);
    }
  }
});

// 按小程序的样子把组件跑起来：属性、setData、生命周期
function mount(t, props) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  let def;
  const keep = { Component: global.Component, Behavior: global.Behavior };
  global.Component = (d) => { def = d; };
  global.Behavior = (d) => d;
  for (const f of ['components/run-hint/index.js', 'core/base-behavior.js']) delete require.cache[path.join(RUN, f)];
  require(path.join(DIR, 'index.js'));
  Object.assign(global, keep);
  const base = def.behaviors[0];
  const c = { data: { ...def.data }, properties: {}, events: [], sets: 0, ...base.methods, ...def.methods };
  for (const [k, v] of Object.entries({ ...base.properties, ...def.properties })) c.properties[k] = v.value;
  Object.assign(c.properties, props);
  c.triggerEvent = (name) => c.events.push(name);
  c.setData = (d, cb) => {
    c.sets += 1;
    Object.assign(c.data, d);
    if (cb && !c.stuck) cb();
  };
  const [changed] = Object.values(def.observers);
  c.set = (p) => {
    Object.assign(c.properties, p);
    changed.call(c);
  };
  c.leave = () => def.lifetimes.detached.call(c);
  c.hide = () => def.pageLifetimes.hide.call(c);
  c.back = () => def.pageLifetimes.show.call(c);
  c.adv = (ms) => { for (let i = 0; i < ms; i += 16) t.mock.timers.tick(16); };
  changed.call(c);
  assert.equal(c.sets, 0, '挂上之前不画');
  def.lifetimes.attached.call(c);
  return c;
}
const AT = { from: { x: 10, y: 20 }, to: { x: 90, y: 20 } };

test('组件：进来示范，手一碰收起，五秒后再来，做完不再动；全程不发事件', (t) => {
  for (const kind of KINDS) {
    const c = mount(t, { show: true, kind, ...AT });
    c.adv(500);
    assert.equal(c.data.on, true, kind);
    c.touch();
    assert.equal(c.data.on, false);
    c.adv(4800);
    assert.equal(c.data.on, false);
    c.adv(700);
    assert.equal(c.data.on, true);
    c.done();
    assert.equal(c.data.on, false);
    c.adv(12000);
    assert.equal(c.data.on, false);
    c.leave();
    assert.deepEqual(c.events, []);
    t.mock.timers.reset();
  }
});

test('组件：切出去停、回来接着数，离开后不再 setData', (t) => {
  const c = mount(t, { show: true, kind: 'drag', ...AT });
  c.adv(400);
  c.hide();
  const sets = c.sets;
  c.adv(20000);
  assert.equal(c.sets, sets);
  c.back();
  c.adv(5600);
  assert.equal(c.data.on, true);
  c.leave();
  const last = c.sets;
  c.adv(8000);
  assert.equal(c.sets, last);
});

test('组件：减弱动态只摆一张不动的', (t) => {
  const c = mount(t, { show: true, kind: 'throw', reduced: true, ...AT });
  c.adv(100);
  assert.equal(c.data.on, true);
  const sets = c.sets;
  c.adv(4000);
  assert.equal(c.sets, sets);
});

test('组件：show 关掉、没有 from 都不画；再打开重新示范', (t) => {
  const c = mount(t, { show: true, kind: 'tap' });
  c.adv(500);
  assert.equal(c.data.on, false);
  c.set(AT);
  c.adv(500);
  assert.equal(c.data.on, true);
  c.set({ show: false });
  c.adv(8000);
  assert.equal(c.data.on, false);
  c.set({ show: true });
  c.adv(500);
  assert.equal(c.data.on, true);
});

test('组件：上一帧没画完就跳过，收起不受影响', (t) => {
  const c = mount(t, { show: true, kind: 'drag', ...AT });
  c.stuck = true;
  c.adv(600);
  assert.equal(c.sets, 2);
  c.touch();
  assert.equal(c.data.on, false);
});

test('组件：driven 自己不动，听外面的', (t) => {
  const c = mount(t, { show: true, kind: 'throw', driven: true, ...AT });
  c.adv(3000);
  assert.equal(c.data.on, false);
  c.play(0.5);
  assert.equal(c.data.on, true);
  c.play(0);
  assert.equal(c.data.on, false);
  c.still(true);
  assert.equal(c.data.on, true);
  c.still(false);
  assert.equal(c.data.on, false);
});

test('读屏：每种手势都有一句，能换，没在示范就不念', () => {
  const mod = { exports: {} };
  new Function('module', fs.readFileSync(path.join(DIR, 'say.wxs'), 'utf8'))(mod);
  const { say } = mod.exports;
  assert.equal(new Set(KINDS.map((kind) => say(true, AT.from, kind, ''))).size, KINDS.length);
  assert.equal(say(true, AT.from, 'tap', '点这颗骰子'), '点这颗骰子');
  assert.equal(say(false, AT.from, 'tap', ''), '');
  assert.equal(say(true, null, 'tap', ''), '');
});

test('这一层不挡触摸，也没有绑任何手势', () => {
  assert.match(fs.readFileSync(path.join(DIR, 'index.wxss'), 'utf8'), /pointer-events: none/);
  assert.doesNotMatch(fs.readFileSync(path.join(DIR, 'index.wxml'), 'utf8'), /\b(bind|catch)/);
  assert.doesNotMatch(fs.readFileSync(path.join(DIR, 'index.js'), 'utf8'), /triggerEvent|fireAct|fireDone|fireFeel/);
});
