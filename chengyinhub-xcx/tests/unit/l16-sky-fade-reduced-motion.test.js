'use strict';
// r17-L16 c4 P1-3 / P1-4:故事 ↔ 整屏玩法交接在 Skyline 补 worklet 淡入(WebView 仍是 this.animate);
// 「减少动态效果」开着时两端都直接切换;系统大字号且没选过时,出发前建议一次(存同一个 play_reduced_motion)。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = (rel) => fs.readFileSync(path.join(__dirname, '../..', rel), 'utf8');

const store = new Map();
const W = {
  shared: (v) => ({ value: v }),
  timing: (to, cfg) => ({ to, duration: cfg.duration }),
  Easing: { out: (f) => f, quad: 'quad' },
};
global.wx = { worklet: W, getStorageSync: (k) => (store.has(k) ? store.get(k) : ''), setStorageSync: (k, v) => store.set(k, v), getAppBaseInfo: () => ({ fontSizeSetting: 17 }) };
const sky = require('../../pages/play/utils/story-sky.js');
const shell = require('../../pages/play/utils/game-shell.js');

test('fadeUpdater 是 worklet:只读共享值写 opacity', () => {
  const src = sky.fadeUpdater.toString();
  assert.match(read('pages/play/utils/story-sky.js'), /function fadeUpdater\(op\) \{\n  return \(\) => \{\n    'worklet';\n    return \{ opacity: op\.value \};/);
  assert.deepEqual(sky.fadeUpdater({ value: 0.4 })(), { opacity: 0.4 });
  assert.ok(src.includes('opacity'));
});

function skyPage(extra) {
  const log = [];
  const p = Object.assign({ renderer: 'skyline', _sky: true, data: { chapterFull: true, reducedMotion: false },
    applyAnimatedStyle(sel, upd, cfg, cb) { log.push(['apply', sel, cfg]); cb({ styleId: log.length }); },
    clearAnimatedStyle(sel, ids) { log.push(['clear', sel, ids]); },
    animate() { log.push(['animate']); } }, sky.methods, shell.methods(), extra || {});
  return { p, log };
}

test('Skyline:回故事流 = .chfull 绑一次淡入 updater,共享值 0 → timing(1, 200ms);再来一次先清上一次的绑定', () => {
  const { p, log } = skyPage();
  p._storyCrossFade();
  assert.deepEqual(log[0], ['apply', '.chfull', { immediate: true, flush: 'async' }]);
  assert.deepEqual(p._skyOp.value, { to: 1, duration: 200 });
  p._storyCrossFade();
  assert.deepEqual(log[1], ['clear', '.chfull', [1]]);
  assert.equal(log.filter((x) => x[0] === 'animate').length, 0, 'Skyline 不走 this.animate');
});

test('减少动态效果:两端都直接切换(不绑 worklet、不 animate);不在故事流也不动', () => {
  const a = skyPage({ data: { chapterFull: true, reducedMotion: true } });
  a.p._storyCrossFade();
  assert.deepEqual(a.log, []);
  const b = skyPage({ renderer: 'webview', _sky: false, data: { chapterFull: true, reducedMotion: true } });
  b.p._storyCrossFade();
  assert.deepEqual(b.log, []);
  const c = skyPage({ data: { chapterFull: false, reducedMotion: false } });
  c.p._storyCrossFade();
  assert.deepEqual(c.log, []);
});

test('WebView 照旧 this.animate 淡入(行为不变)', () => {
  const { p, log } = skyPage({ renderer: 'webview', _sky: false });
  p._storyCrossFade();
  assert.deepEqual(log, [['animate']]);
});

function lookPage(reducedMotion) {
  const api = require('../../pages/play/utils/play-look.js').methods();
  return Object.assign({ data: { reducedMotion }, setData(p) { Object.assign(this.data, p); } }, api);
}

test('出发前大字号建议:fontSizeSetting ≥ 20 且从没选过才问一次,问过记成「关」;已开 / 已选过 / 小字号不问', () => {
  store.clear();
  wx.getAppBaseInfo = () => ({ fontSizeSetting: 17 });
  assert.equal(lookPage(false)._rmAsk(), false, '小字号不问');
  wx.getAppBaseInfo = () => ({ fontSizeSetting: 20 });
  assert.equal(lookPage(true)._rmAsk(), false, '已经开着不问');
  assert.equal(lookPage(false)._rmAsk(), true);
  assert.equal(store.get('play_reduced_motion'), false, '问过即记住');
  assert.equal(lookPage(false)._rmAsk(), false, '只问一次');
  wx.getAppBaseInfo = () => { throw new Error('old base lib'); };
  store.clear();
  assert.equal(lookPage(false)._rmAsk(), false, '读不到系统字号不问');
});

test('出发前那一行:复用游玩工具里的 toggleReducedMotion(写同一个 play_reduced_motion);行在 include 里,只在 rmAsk 时出现', () => {
  assert.match(read('pages/play/play-brief-rm.wxml'), /<view class="st-intro__rm" wx:if="\{\{storyIntro\.rmAsk\}\}" bindtap="toggleReducedMotion" aria-role="switch" aria-checked="\{\{reducedMotion\}\}"/);
  assert.match(read('pages/play/index.js'), /toggleReducedMotion\(\) \{\n\s+const reducedMotion = writeReducedMotion\(null, !this\.data\.reducedMotion\);/);
  assert.match(read('pages/play/index.wxml'), /<view class="st-intro__acts"><include src="play-brief-rm\.wxml" \/>/);
  assert.match(read('pages/play/utils/play-look.js'), /\{ rmAsk: this\._rmAsk\(\) \}\);/);
});
