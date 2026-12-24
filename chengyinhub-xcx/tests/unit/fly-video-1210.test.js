'use strict';
// 开场飞越视频(owner 2026-12-10 方案 1):原型开场预渲染成 mp4,全屏播,播完定格,真路线卡按原型动作浮上;缺 / 慢 / 出错退回动画;减弱动效直接最后一帧 + 卡。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const FV = require('../../pages/play/utils/fly-video.js');
const RF = require('../helpers/route-fly.js');

test('片子地址:<FLY_BASE><topicId>-<外观>.mp4 → <topicId>-default.mp4;首帧图同名 .jpg', () => {
  const c = FV.clip('http://127.0.0.1:8765/oss/fly/', 9914301, { style: 'CYBER' });
  assert.deepEqual(c.srcs, ['http://127.0.0.1:8765/oss/fly/9914301-cyber.mp4', 'http://127.0.0.1:8765/oss/fly/9914301-default.mp4']);
  assert.deepEqual(c.posters, ['http://127.0.0.1:8765/oss/fly/9914301-cyber.jpg', 'http://127.0.0.1:8765/oss/fly/9914301-default.jpg']);
  assert.equal(FV.clip('http://x/fly', '1', { style: 'paper' }).srcs[0], 'http://x/fly/1-paper.mp4', '没带尾斜杠也拼对');
  assert.equal(FV.clip('', '7', { style: 'STARDUST' }).srcs[0], FV.OSS_FLY + '7-stardust.mp4', '正式 = OSS fly/');
  assert.deepEqual(FV.clip('b/', '7', {}).srcs, ['b/7-default.mp4'], '没有外观只试 default,不重复');
  assert.equal(FV.clip('b/', '', { style: 'CYBER' }), null, '没有主题 id 不播');
  assert.equal(FV.lookKey({ style: 'Survival ' }), 'survival');
});

test('等待和兜底时间：组件里那份与 fly-video.js 相同', () => {
  assert.ok(read('pages/playkit/components/route-fly/index.js').includes(`WAIT_MS: ${FV.WAIT_MS}, MAX_MS: ${FV.MAX_MS} }`));
});
test('路线卡入场曲线开场时间线与视频共用(RF.cardFrame)', () => {
  assert.deepEqual(RF.cardFrame(0), { o: 0, y: 30, sc: 0.96, blur: 8, scrim: 0 });
  const end = RF.cardFrame(5000); assert.equal(end.o, 1); assert.equal(end.y, 0); assert.equal(end.sc, 1); assert.equal(end.blur, 0);
  assert.match(read('pages/playkit/components/route-fly/timeline.js'), /st\.card = t < cardAt \? null : cardFrame\(t - cardAt\);/);
});

const L = RF.layoutFromManifest(JSON.parse(fs.readFileSync(path.join(ROOT, '../assets/xfer-20261207/maps/9914301.json'), 'utf8')));
function mount(props) {
  let def; const timers = []; const ctx = { seeks: [], paused: 0 };
  global.Component = (d) => { def = d; };
  global.getApp = () => ({ globalData: {} });
  global.wx = { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }), nextTick: (f) => f(), vibrateShort() {}, createVideoContext: () => ({ seek: (s) => ctx.seeks.push(s), pause: () => { ctx.paused++; } }) };
  const st = global.setTimeout; const si = global.setInterval;
  global.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length; }; global.clearTimeout = () => {};
  global.setInterval = () => 0;
  delete require.cache[require.resolve('../../pages/playkit/components/route-fly/index.js')];
  require('../../pages/playkit/components/route-fly/index.js');
  const inst = {
    data: Object.assign({}, def.data, { layout: L, img: '', kind: 'dark', glow: '#5AB8FF', me: '我', card: { city: '上海', name: '旧物罢工', stats: [], chs: [] }, look: 'cyber', pal: 'default', reducedMotion: false, video: FV.clip('http://f/', 9914301, { style: 'CYBER' }) }, props),
    setData(o, cb) { Object.assign(this.data, o); if (cb) cb(); },
    createSelectorQuery() { return { select() { return { boundingClientRect() { return { exec() {} }; } }; } }; },
    triggerEvent() {},
  };
  Object.assign(inst, def.methods); inst._sp = Promise.resolve({ bake: () => '' });
  let played = 0; const play = inst.play; inst.play = function () { played++; return play.call(this); };
  def.lifetimes.attached.call(inst);
  global.setTimeout = st; global.setInterval = si;
  return { inst, timers, ctx, played: () => played };
}

test('有片子:先播片子,动画不起跑;首帧图垫着,真开播才显出视频;播完定格 + 卡片浮上', () => {
  const { inst, timers, ctx, played } = mount();
  assert.equal(inst.data.vmode, 'video');
  assert.equal(inst.data.vsrc, 'http://f/9914301-cyber.mp4');
  assert.equal(inst.data.vposter, 'http://f/9914301-cyber.jpg');
  assert.equal(inst.data.vshow, false);
  assert.equal(inst.data.ready, true, '平面照样建好(退回动画时直接用)');
  assert.equal(played(), 0, '片子在播,动画不起跑');
  assert.equal(inst.data.cardOn, false);
  assert.ok(timers.some((t) => t.ms === FV.WAIT_MS), '2.5s 等开播');
  inst.onVPlay();
  assert.equal(inst.data.vshow, true);
  inst.onVEnd();
  assert.equal(inst.data.vmode, 'end');
  assert.equal(ctx.paused, 1, '停在最后一帧');
  assert.equal(inst.data.vshow, false, 'map-open 1210:播完收起视频,露出终帧平面(原生视频停住会退回 poster:起点 + 「0 / N 关」)');
  assert.equal(inst.data.cardOn, true);
  // perf 第二轮:卡片挂上时带 pre(原型入场起点 --co:0 / --cy:30px / --cs:.96),下一拍去掉,CSS 过渡浮上(不再逐帧写卡片变量)
  assert.equal(inst.data.cardPre, true, '卡片从原型起点开始浮上');
  const css = read('pages/playkit/components/route-fly/index.wxss');
  assert.match(css, /\.op2__popw\.pre \{ --co:0; --cy:30px; --cs:\.96; --cb:8px; --cscrim:0; \}/);
  assert.match(css, /\.op2__pop \{[^}]*transition:opacity \.7s, transform \.9s var\(--cy-ease-page-rise, ease-out\), filter \.7s;/);
});

test('出错换 default,再错 / 2.5s 没开播 → 退回动画', () => {
  const a = mount();
  a.inst.onVErr();
  assert.equal(a.inst.data.vsrc, 'http://f/9914301-default.mp4');
  assert.equal(a.inst.data.vposter, 'http://f/9914301-default.jpg');
  a.inst.onVErr();
  assert.equal(a.inst.data.vmode, '');
  assert.equal(a.played(), 1, '两个都不行 → 动画起跑');
  const b = mount();
  b.timers.filter((t) => t.ms === FV.WAIT_MS).pop().fn();   // 2.5s 到了还没开播
  assert.equal(b.inst.data.vmode, '');
  assert.equal(b.played(), 1);
  const c = mount();
  c.inst.onVPlay();
  c.timers.filter((t) => t.ms === FV.WAIT_MS).forEach((t) => t.fn());   // 已经开播:超时不退
  assert.equal(c.inst.data.vmode, 'video');
  assert.equal(c.played(), 0);
});

test('减弱动效:不自动播,拿到时长就跳到最后一帧,卡片直接在位', () => {
  const { inst, ctx, played } = mount({ reducedMotion: true });
  assert.equal(inst.data.vmode, 'video');
  inst.onVMeta({ detail: { duration: 11.2 } });
  assert.equal(inst.data.vmode, 'end', 'map-open 1210:不定在原生视频上(会退回首帧图),直接露实时平面的终帧');
  void ctx;
  assert.equal(inst.data.cardOn, true);
  assert.equal(inst.data.cardPre, false, '卡片直接在位(不带 pre 起点)');
  assert.match(read('pages/playkit/components/route-fly/index.wxml'), /\{\{cardPre && !reducedMotion \? 'pre' : ''\}\}/, '减弱动效从不挂 pre');
  assert.equal(played(), 0);
  const wxml = read('pages/playkit/components/route-fly/index.wxml');
  assert.match(wxml, /autoplay="\{\{!reducedMotion\}\}"/);
});

test('章间骑行不走视频;页面只给开场传片子;截图脚本 FLY_BASE 同 MAP_BASE', () => {
  const leg = mount({ card: { leg: true, a: 1, b: 2 } });
  assert.equal(leg.inst.data.vmode, '');
  // code-perf P0-3:清单写了有片子(layout.video)才请求;16 条路线的片子都 404,不再白等 2.5s 黑幕
  assert.match(read('pages/play/utils/play-fly.js'), /video: \(L\.video && FV\.clip\(this\._flyVideoBase, this\.data\.topicId, look\)\) \|\| \{\},/);
  // 2026-12-10 lead DevTools:页面数据里有 routeFly.video,但 <cy-route-fly> 没绑 video 属性 → 组件拿到 null,一帧片子 / 首帧图都没出
  assert.match(read('pages/play/index.wxml'), /<cy-route-fly id="routeFly"[^>]* video="\{\{routeFly\.video\}\}"/);
  assert.match(read('pages/play/index.js'), /that\._flyVideoBase = d\.flyBase \|\| '';/);
  assert.match(read('scripts/_shot_states.js'), /if \(env\.FLY_BASE\) data\.flyBase = env\.FLY_BASE;/);
  const wxml = read('pages/playkit/components/route-fly/index.wxml');
  assert.match(wxml, /<video id="flyVideo" class="fv \{\{vshow \? 'on' : ''\}\}"[^>]*muted="\{\{true\}\}" controls="\{\{false\}\}" show-center-play-btn="\{\{false\}\}"[^>]*enable-progress-gesture="\{\{false\}\}" object-fit="cover"/);
  assert.doesNotMatch(wxml, /\.length/, 'WXML 不读 .length');
});
