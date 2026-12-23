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
require('../../pages/playkit/components/route-fly/parts.js').take(RF, require('../../pages/play/utils/fly-video.js'));   // 组件在 playkit 分包,这两份由页面递进去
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
  const css = read('pages/playkit/components/route-fly/index.wxss');
  assert.match(css, /\.m3 \{[^}]*perspective:var\(--pd, 1266px\); perspective-origin:50% 60%;/);
  assert.match(css, /\.is-leg \.m3__cam \{ top:52%; \} \.is-leg \.m3 \{ perspective-origin:50% 52%; \}/);
  assert.doesNotMatch(css, /perspective:820px/);
});

function mount(scale) {
  let def;
  global.Component = (d) => { def = d; };
  global.getApp = () => ({ globalData: { motionScale: scale } });
  global.wx = { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }), nextTick: (f) => f(), vibrateShort() {} };
  delete require.cache[require.resolve('../../pages/playkit/components/route-fly/index.js')];
  require('../../pages/playkit/components/route-fly/index.js');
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

test('路线样式对原型 vmStyle:光晕总宽 16(6 + 2×5 模糊,不外扩);走完白光是「透明 → 主色 → 白头」渐变,不是整段白', () => {
  const css = read('pages/playkit/components/route-fly/index.wxss');
  assert.match(css, /\.seg__in \{[^}]*box-shadow:0 0 calc\(5px \/ var\(--s\)\) 0 var\(--glowa/);
  // perf 第二轮:每段是裁切框,里面一条光带(宽 = 路线 7%)按时间线排好的延时从段头扫到段尾
  const sweep = css.split('\n').find((l) => l.startsWith('.sw__in'));
  assert.match(sweep, /linear-gradient\(90deg, rgba\(255,255,255,0\) 0, var\(--glow\) 86%, #ffffff 100%\)/);
  assert.match(sweep, /width:var\(--bw, 40px\)/);
  assert.doesNotMatch(sweep, /background:#ffffff/);
  assert.match(css, /\.m3__sw\.go \.sw \.sw__in \{ transform:translateX\(calc\(var\(--len\) \* 1px\)\); transition:transform var\(--st\) linear; \}/);   // perf 第五轮:只有白光经过的几段挂 sw
  // 底线(未走的虚点)全程都在(原型矢量版 route-base 常显;栅格版 .m3--draw 那套不适用)
  assert.doesNotMatch(read('pages/playkit/components/route-fly/index.wxml'), /seg--base[^"]*\{\{/);
});

test('飞越期间没有返回钮(原型开场 / 章间只有胶囊);预览返回钮与章节门同一套淡出', () => {
  const wxml = read('pages/play/index.wxml');
  assert.match(wxml, /class="preview-back cyb cyb--at \{\{lookClass\}\} \{\{\(chapterFull && chapterGate\.show\) \|\| routeFly\.show \? 'cyb--gate' : ''\}\}"/);
  assert.match(read('pages/play/index.wxss'), /\.preview-back\.cyb--gate \{ opacity: 0; pointer-events: none;/);
  // 正式版返回钮 z-index 106,压在飞越层(133)下面
  assert.match(wxml, /<cy-route-fly id="routeFly" class="route-fly" style="z-index:133"/);
  assert.match(read('pages/play/index.wxss'), /\.rd-back \{ position: fixed; z-index: 106; \}/);
});
