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
  for (const f of ['pages/playkit/components/carol-end/index.wxss', 'pages/playkit/components/medal-screen/index.wxss', 'pages/playkit/components/chapter-flip/index.wxss', 'pages/playkit/components/cy-illus/index.wxss', 'pages/playkit/components/route-fly/index.wxss']) {
    const css = read(f).replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(css, /display\s*:\s*(grid|inline-block)\b/, f);
  }
  // 等分列换成 flex 换行后,每格宽 = (100% - 列间距合计) / 列数
  assert.match(read('pages/playkit/components/carol-end/index.wxss'), /\.ce-grid \.ce-c \{ width: calc\(\(100% - 38rpx\) \/ 3\)/);
  assert.match(read('pages/playkit/components/medal-screen/index.wxss'), /\.mg \.mg__c \{ width: calc\(\(100% - 19rpx\) \/ 2\)/);
  assert.match(read('pages/playkit/components/chapter-flip/index.wxss'), /\.cfs__st \{[^}]*width: calc\(\(100% - 36rpx\) \/ 4\)/);
});

test('路线飞越:Skyline 不支持组件 animate(migration/compatibility.html),改每 150ms 写一帧 + CSS transition 补间;开场视频照旧先播', () => {
  const js = read('pages/playkit/components/route-fly/index.js');
  assert.match(js, /if \(this\.data\.reducedMotion\) \{ this\._litD\(\); this\._render\(this\._tl\.frameAt\(this\._tl\.T_END\)\); return; \}/);
  // sky-d 1220:Skyline 改由 worklet 驱动(fly-sky.js);_animate(this.animate)仍只在非 Skyline 走到,worklet 不可用才退回 150ms 逐帧
  assert.match(js, /this\._wk = sky \? FS\.start\(this, t0\) : null;\n        this\._anim = sky \? !!this\._wk : typeof this\.animate === 'function' && this\._animate\(t0\);/);
  assert.match(js, /setTimeout\(loop, this\._anim \? \(this\.data\.lite \? STATE_MS_LITE : STATE_MS\) : sky \? SKY : TICK\)/);
  assert.match(read('pages/playkit/components/route-fly/index.wxss'), /\.m3--sky \.m3__cam, \.m3--sky \.mk \{ transition:transform \.15s linear; \}/);
  assert.match(js, /if \(v && v\.srcs && v\.srcs\.length && !\(this\.data\.card && this\.data\.card\.leg\)\) \{ if \(this\.data\.hold\) this\._vLater = v; else \{ this\._vid = v; this\._vStart\(0\); \} \}/);
});

test('pages/play + pages/playkit 每处 animate 调用都先判 Skyline(真机 z23:unimplemented: ComponentInstance#animate 抛错卡死章首)', () => {
  const walk = (d) => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(d + '/' + e.name) : /\.js$/.test(e.name) ? [d + '/' + e.name] : []));
  const files = walk('pages/play').concat(walk('pages/playkit')).filter((f) => /\b\w+\.animate\(/.test(read(f).replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '')));
  assert.ok(files.length >= 10, files.join());
  // route-fly 的 _animate / _bump 只在 this._anim(非 Skyline 才置真)时走到
  files.forEach((f) => assert.match(read(f), /renderer [!=]== 'skyline'|noAnim\(/, f));
  assert.match(read('pages/playkit/utils/motion-scale.js'), /const noAnim = \(c\) => typeof c\.animate !== 'function' \|\| c\.renderer === 'skyline';/);
  const ms = require(path.join(ROOT, 'pages/playkit/utils/motion-scale.js'));
  assert.equal(ms.noAnim({ animate() {}, renderer: 'skyline' }), true);
  assert.equal(ms.noAnim({ animate() {}, renderer: 'webview' }), false);
  assert.equal(ms.noAnim({}), true);
});
