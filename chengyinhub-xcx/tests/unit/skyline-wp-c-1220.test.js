'use strict';
// r16-perf-skyline WP-C(动画 / 画布):pages/play 切 Skyline 时 WP-C 文件的改法,WebView 保持原样。
// 官方:https://developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/wxss.html(display 只有 none/flex/block;不支持 overflow-x/y 单设)
//       https://developers.weixin.qq.com/miniprogram/dev/component/scroll-view.html(Skyline 需显式 type)
//       https://developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/worklet.html(worklet 动画仅 Skyline)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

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
  assert.match(strip(read('pages/play/play-stage.wxml')), /<scroll-view type="list" scroll-y enhanced show-scrollbar="\{\{false\}\}" class="bp__b [^>]*hover-class="none"/);
});

test('WP-C 组件不再用 display:grid / inline-block(Skyline 只有 none / flex / block)', () => {
  for (const f of ['pages/playkit/components/carol-end/index.wxss', 'pages/playkit/components/medal-screen/index.wxss', 'pages/playkit/components/chapter-flip/index.wxss', 'pages/play/components/cy-illus/index.wxss', 'pages/play/components/route-fly/index.wxss']) {
    const css = read(f).replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(css, /display\s*:\s*(grid|inline-block)\b/, f);
  }
  // 等分列换成 flex 换行后,每格宽 = (100% - 列间距合计) / 列数
  assert.match(read('pages/playkit/components/carol-end/index.wxss'), /\.ce-grid \.ce-c \{ width: calc\(\(100% - 38rpx\) \/ 3\)/);
  assert.match(read('pages/playkit/components/medal-screen/index.wxss'), /\.mg \.mg__c \{ width: calc\(\(100% - 19rpx\) \/ 2\)/);
  assert.match(read('pages/playkit/components/chapter-flip/index.wxss'), /\.cfs__st \{[^}]*width: calc\(\(100% - 36rpx\) \/ 4\)/);
});

test('路线飞越:Skyline 下 this.animate 不可用(仅 WebView),与减弱动效同样直接落终帧出卡;开场视频照旧先播', () => {
  const js = read('pages/play/components/route-fly/index.js');
  assert.match(js, /if \(this\.data\.reducedMotion \|\| this\.renderer === 'skyline'\) \{ this\._litD\(\); this\._render\(this\._tl\.frameAt\(this\._tl\.T_END\)\); return; \}/);
  assert.match(js, /if \(v && v\.srcs && v\.srcs\.length && !\(this\.data\.card && this\.data\.card\.leg\)\) \{ this\._vid = v; this\._vStart\(0\); \}/);
});
