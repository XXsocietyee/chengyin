'use strict';
// r16-perf-skyline WP-C(动画 / 画布):pages/play 切 Skyline 时 WP-C 文件的改法,WebView 保持原样。
// 官方:https://developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/wxss.html(display 只有 none/flex/block;不支持 overflow-x/y 单设)
//       https://developers.weixin.qq.com/miniprogram/dev/component/scroll-view.html(Skyline 需显式 type)
//       https://developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/worklet.html(worklet 动画仅 Skyline)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const strip = (s) => s.replace(/<!--[\s\S]*?-->/g, '');

test('WP-C 的 scroll-view 都写了 type(Skyline 必填;WebView 不认这个属性)', () => {
  for (const f of ['pages/playkit/components/carol-end/index.wxml', 'pages/playkit/components/chapter-flip/index.wxml', 'pages/playkit/components/xmas-finale/index.wxml', 'pages/play/play-stage.wxml']) {
    const tags = strip(read(f)).match(/<scroll-view\b[^>]*>/g) || [];
    assert.ok(tags.length, f);
    tags.forEach((t) => assert.match(t, /\btype="list"/, f + ': ' + t));
  }
});

test('岔路弹窗卡体用 scroll-view 滚,不再靠 overflow-y:auto', () => {
  const css = read('pages/play/play-stage.wxss');
  assert.doesNotMatch(css, /\.bp__b \{[^}]*overflow-y/);
  assert.match(strip(read('pages/play/play-stage.wxml')), /<scroll-view type="list" scroll-y enhanced show-scrollbar="\{\{false\}\}" class="bp__b /);
});

test('WP-C 组件不再用 display:grid / inline-block(Skyline 只有 none / flex / block)', () => {
  for (const f of ['pages/playkit/components/carol-end/index.wxss', 'pages/playkit/components/medal-screen/index.wxss', 'pages/playkit/components/chapter-flip/index.wxss', 'pages/play/components/cy-illus/index.wxss', 'pages/play/components/route-fly/index.wxss']) {
    const css = read(f).replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(css, /display\s*:\s*(grid|inline-block)\b/, f);
  }
  // 等分列换成 flex 换行后,每格宽 = (100% - 列间距合计) / 列数
  assert.match(read('pages/playkit/components/carol-end/index.wxss'), /\.ce-grid \.ce-c \{ flex: none; width: calc\(\(100% - 38rpx\) \/ 3\)/);
  assert.match(read('pages/playkit/components/medal-screen/index.wxss'), /\.mg \.mg__c \{ flex: none; width: calc\(\(100% - 19rpx\) \/ 2\)/);
  assert.match(read('pages/playkit/components/chapter-flip/index.wxss'), /\.cfs__st \{[^}]*width: calc\(\(100% - 36rpx\) \/ 4\)/);
});

// ---- 陪伴角色:Skyline 用 worklet,曲线与 hop.wxs 一致 ----
function loadWxs() {
  const src = read('pages/play/components/play-companion/hop.wxs');
  const box = { module: { exports: {} }, getDate: () => new Date(), Math };
  vm.runInNewContext(src + '\nmodule.exports.__ = { blinkY, tailDeg, pendDeg, earDeg, spinDeg, needleDeg, eqScale, nodTf };', box);
  return box.module.exports;
}

test('hop-sky.js 各部件公式与 hop.wxs 相同(同一时刻同一 transform)', () => {
  const W = loadWxs().__;
  const sky = require('../../pages/play/components/play-companion/hop-sky.js');
  const d = (v) => Math.round(v * 1000) / 1000;
  for (const t of [0, 0.37, 1.1, 2.39, 4.31, 4.36, 4.55, 4.7, 9.9, 47.3, 123.45]) {
    const cat = { kind: 'cat', happy: false, rm: false, needle: false };
    assert.equal(sky.partTf('tail', t, cat), 'rotate(' + d(W.tailDeg(t)) + 'deg)');
    assert.equal(sky.partTf('eyes', t, cat), 'scaleY(' + d(W.blinkY(t)) + ')');
    assert.equal(sky.partTf('ear', t, cat), 'rotate(' + d(W.earDeg(t)) + 'deg)');
    assert.equal(sky.partTf('bob', t, cat), sky.REST);
    const clock = { kind: 'clock', happy: false, rm: false, needle: false };
    assert.equal(sky.partTf('pend', t, clock), 'rotate(' + d(W.pendDeg(t)) + 'deg)');
    assert.equal(sky.partTf('hand-h', t, clock), 'rotate(' + d(W.spinDeg(t, 90)) + 'deg)');
    assert.equal(sky.partTf('hand-m', t, Object.assign({}, clock, { happy: true })), 'rotate(' + d(W.spinDeg(t, 1.4)) + 'deg)');
    const meter = { kind: 'meter', happy: true, rm: false, needle: true };
    assert.equal(sky.partTf('needle', t, meter), 'rotate(' + d(W.needleDeg(t, 0.25)) + 'deg)');
    assert.equal(sky.partTf('eq2', t, meter), 'scaleY(' + d(W.eqScale(t, 0.12)) + ')');
    assert.equal(sky.partTf('bob', t, { kind: 'postman', happy: false, rm: false, needle: false }), W.nodTf(t));
    assert.equal(sky.partTf('bob', t, { kind: 'meter', happy: false, rm: false, needle: false }), W.nodTf(t));
    assert.equal(sky.partTf('tail', t, Object.assign({}, cat, { rm: true })), sky.REST);
  }
});

test('被戳的冲量与 hop.wxs 一致(第 1 / 2 / 3–4 / 5+ 连戳)', () => {
  const sky = require('../../pages/play/components/play-companion/hop-sky.js');
  assert.deepEqual(sky.pokeImpulse(9), { vy: -520, vs: -1.6, vr: 0 });
  assert.deepEqual(sky.pokeImpulse(10), { vy: -640, vs: -1.2, vr: 260 });
  assert.deepEqual(sky.pokeImpulse(19), { vy: -300, vs: 0, vr: -520 });
  assert.deepEqual(sky.pokeImpulse(13), { vy: -200, vs: 0, vr: 0 });
});

test('非 Skyline 时 hop-sky 不建共享变量(WebView 照旧 hop.wxs);Skyline 时 hop.wxs 见 data-sky=1 就不起 rAF', () => {
  const sky = require('../../pages/play/components/play-companion/hop-sky.js');
  assert.equal(sky.create({ renderer: 'webview', applyAnimatedStyle() {} }), null);
  const wxml = read('pages/play/components/play-companion/index.wxml');
  assert.match(wxml, /data-sky="\{\{sky \? 1 : 0\}\}"/);
  const wxs = read('pages/play/components/play-companion/hop.wxs');
  assert.match(wxs, /if \(ds\.rm == 1\) return;\n  if \(ds\.sky == 1\) return;/);
  assert.match(wxs, /if \(ds\.sky == 1\) \{ st\.idling = false; return; \}/);
});

test('Skyline 下 hop-sky 起一个无限循环的线性时间值 + 三根弹簧(刚度 300 / 阻尼 20)', () => {
  const calls = [];
  const shared = (v) => ({ value: v });
  global.wx = { worklet: {
    shared,
    timing: (to, o) => ({ kind: 'timing', to, o }),
    repeat: (a, n, rev) => ({ kind: 'repeat', a, n, rev }),
    spring: (to, o) => ({ kind: 'spring', to, o }),
    cancelAnimation: () => calls.push('cancel'),
    Easing: { linear: 'linear' },
  } };
  try {
    const sky = require('../../pages/play/components/play-companion/hop-sky.js');
    const comp = { renderer: 'skyline', applyAnimatedStyle: (sel, fn, cfg, cb) => { calls.push(sel); cb({ styleId: calls.length }); }, clearAnimatedStyle: (sel) => calls.push('clear ' + sel) };
    const h = sky.create(comp);
    assert.ok(h);
    sky.bind(comp, h);
    assert.ok(calls.includes('.cpn__actor') && calls.includes('.cpn__bob') && calls.includes('.cpn__piv--needle'));
    sky.bind(comp, h);
    assert.ok(calls.includes('clear .cpn__actor'), '重绑先清旧样式');
    sky.startIdle(h);
    assert.equal(h.t.value.kind, 'repeat');
    assert.equal(h.t.value.n, -1);
    assert.equal(h.t.value.a.o.easing, 'linear');
    sky.poke(h, 9);
    assert.deepEqual(h.y.value.o, { stiffness: 300, damping: 20, mass: 1, velocity: -520 });
    sky.setState(h, { rm: true });
    h.y.value = 0;
    sky.poke(h, 9);
    assert.equal(h.y.value, 0, '减少动态效果不起跳');
    sky.stopIdle(h);
    assert.ok(calls.includes('cancel'));
  } finally { delete global.wx; }
});
