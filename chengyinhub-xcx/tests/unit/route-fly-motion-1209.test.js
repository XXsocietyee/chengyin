'use strict';
// 开场飞越的动作对原型(lane GATES motion):
//  · 时间线事件时刻对原型实测(虚拟时钟 + MutationObserver,旧物罢工 9914301,docs/handoff/proto-parity-1208/GATES-motion.md):
//    黑幕退 412ms、第 1 关 2418、终点旗 5730、路线卡 7760(从 showRoute 起算)。小程序同一份烘图布局,允许 ±50ms。
//  · 投影:原型走 MapLibre 相机(视场 36.87° → 透视 1.5×屏高,消失点 = 跟随点),不是 820px / 30% 的栅格版。
//  · 慢放:getApp().globalData.motionScale。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const RF = require('../../pages/play/utils/route-fly.js');
const L = RF.layoutFromManifest(JSON.parse(fs.readFileSync(path.join(ROOT, '../assets/xfer-20261207/maps/9914301.json'), 'utf8')));

test('开场事件时刻与原型实测相差 ≤ 50ms', () => {
  const tl = RF.timeline(L, { W: 390, H: 844 });
  const first = (pred) => { for (let t = 0; t <= 12000; t += 2) if (pred(tl.frameAt(t))) return t; return null; };
  const near = (a, b, k) => assert.ok(Math.abs(a - b) <= 50, k + ': mp ' + a + ' vs proto ' + b);
  near(first((f) => f.black < 1), 412, '黑幕退');
  near(first((f) => f.lvN >= 1), 2418, '第 1 关');
  near(first((f) => f.flag), 5730, '终点旗');
  near(first((f) => !!f.card), 7760, '路线卡');
});

test('投影:透视 1.5×屏高,消失点 = 跟随点(开场 60%、章间 52%)', () => {
  const css = read('pages/play/components/route-fly/index.wxss');
  assert.match(css, /\.m3 \{[^}]*perspective:var\(--pd, 1266px\); perspective-origin:50% 60%;/);
  assert.match(css, /\.is-leg \.m3__cam \{ top:52%; \} \.is-leg \.m3 \{ perspective-origin:50% 52%; \}/);
  assert.doesNotMatch(css, /perspective:820px/);
});

function mount(scale) {
  let def;
  global.Component = (d) => { def = d; };
  global.getApp = () => ({ globalData: { motionScale: scale } });
  global.wx = { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }), nextTick: (f) => f(), vibrateShort() {} };
  delete require.cache[require.resolve('../../pages/play/components/route-fly/index.js')];
  require('../../pages/play/components/route-fly/index.js');
  const inst = {
    data: Object.assign({}, def.data, { layout: L, img: '', kind: 'dark', glow: '#5AB8FF', me: '我', card: { city: '上海', name: 'x', stats: [], chs: [] }, look: 'cyber', pal: 'default', reducedMotion: false }),
    setData(o, cb) { Object.assign(this.data, o); if (cb) cb(); },
    createSelectorQuery() { return { select() { return { boundingClientRect() { return { exec() {} }; } }; } }; },
    triggerEvent() {},
  };
  Object.assign(inst, def.methods); inst._autoplay = false; inst._sp = Promise.resolve({ bake: () => '' });
  const si = global.setInterval; global.setInterval = () => 0;
  try { def.lifetimes.attached.call(inst); } finally { global.setInterval = si; }
  return inst;
}

test('透视距离按屏高写进 --pd;慢放倍数拉长时间线', () => {
  const fly = mount(4);
  assert.match(fly.data.persp, /--pd:1266px;/);
  fly._ms = 4; fly._seekTo(1000);
  const t = fly._now();
  assert.ok(t >= 999 && t <= 1001, 'seek 1000 → now ' + t);
  fly._t0 -= 400;   // 真实时间过去 400ms → 时间线只走 100ms
  assert.ok(Math.abs(fly._now() - 1100) <= 2);
  delete global.getApp;
});
