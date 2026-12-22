'use strict';
// sky-r2 sky-c(components/cy/**):pages/play 切 Skyline 时共用组件的改法,WebView 看起来不变。
// 官方:https://developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/wxss.html(mask-image 单张;无 em;overflow 只能 hidden/visible,滚动只能 scroll-view)
// 实测(docs/delivery/skyline-evidence/sky-c-1220-probe.md):Skyline 上元素自己只要带 animation-* 声明 mask 就失效成实心方块;
// app.wxss 的 prefers-reduced-motion 块在 Skyline 上无条件生效,给每个 view 写 animation-duration —— 所以取形挪到 ::before(view 选择器不命中伪元素)。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const rule = (css, sel) => { const i = css.indexOf(sel + ' {'); assert.ok(i >= 0, sel); return css.slice(i, css.indexOf('}', i)); };

test('cy-icon:遮罩与取色在 .cyi::before 上,.cyi 自己不带 mask(否则 Skyline 上被全局 animation-duration 打成方块)', () => {
  const css = read('components/cy/icon/index.wxss').replace(/\/\*[\s\S]*?\*\//g, '');
  const host = rule(css, '.cyi');
  assert.doesNotMatch(host, /mask|background-color/);
  const before = rule(css, '.cyi::before');
  assert.match(before, /content: "";/);
  assert.match(before, /display: block; width: 100%; height: 100%;/);
  // 1222:Skyline 取色是居中 92% 纯色渐变(填色区四边不受遮罩,方框);WebView 由文件末 @supports 还原 background-color
  assert.match(before, /background-image: linear-gradient\(currentColor, currentColor\);/);
  assert.match(css, /@supports \(display: block\) \{ \.cyi::before \{ background-image: none; background-color: currentColor; \} \}/);
  // Skyline 读不带前缀的展开属性(官方表只有 mask-image 等,无简写);WebView 读 -webkit-mask 简写,四项同值
  assert.match(before, /-webkit-mask: var\(--cyi-m\) center \/ contain no-repeat;/);
  assert.match(before, /mask-image: var\(--cyi-m\); mask-repeat: no-repeat; mask-position: center; mask-size: contain;/);
});

test('cy-sheet 正文:滚动只交给 scroll-view,样式里不再写 overflow-y:auto', () => {
  const css = read('components/cy/sheet/index.wxss');
  assert.doesNotMatch(css, /overflow-y\s*:\s*auto/);
  assert.match(read('components/cy/sheet/index.wxml'), /<scroll-view class="sh__body" scroll-y\b[^>]*type="list"/);
});

test('loading-mask 字距:em 换成按本规则字号折算(Skyline 无 em)', () => {
  const css = read('components/cy/loading-mask/index.wxss');
  assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ''), /\d(?:\.\d+)?em\b/);
  assert.match(css, /font-size: var\(--cy-font-body\);\n  letter-spacing: calc\(var\(--cy-font-body\) \* \.04\);/);
});

test('转圈:四边异色的 border 在 Skyline 上丢 border-radius → 只在 _sky 时挂 sk,半高裁切盒 + ::before 同色整圆;WebView 不挂', () => {
  for (const [c, sel] of [['btn', 'btn__spinner'], ['modal', 'mo__spinner'], ['loading-mask', 'lm__spinner']]) {
    assert.match(read(`components/cy/${c}/index.wxml`), new RegExp(`class="${sel} \\{\\{_sky \\? 'sk' : ''\\}\\}"`), c);
    const css = read(`components/cy/${c}/index.wxss`);
    assert.match(css, new RegExp(`\\.${sel}\\.sk \\{ height: calc\\((?:var\\([^)]+\\)|\\w+) / 2\\); margin-bottom: calc\\((?:var\\([^)]+\\)|\\w+) / 2\\); border: 0; border-radius: 0; overflow: hidden; transform-origin: 50% 100%; \\}`), c);
    assert.match(css, new RegExp(`\\.${sel}\\.sk::before \\{ content: ""; display: block; height: [^;]+; box-sizing: border-box; border: \\S+ solid [^;]+; border-radius: 50%; \\}`), c);
  }
  assert.match(read('behaviors/reduced-motion.js'), /if \(this\.renderer === 'skyline'\) this\.setData\(\{ _sky: true \}\)/);
});

test('app.wxss 系统减弱动效块:包一层 @supports,Skyline 整块丢弃(不再把动效打成瞬时、遮罩图标打成方块),WebView 照旧', () => {
  const css = read('app.wxss');
  const at = css.indexOf('@media (prefers-reduced-motion: reduce) {');
  assert.ok(at >= 0);
  const block = css.slice(at, css.indexOf('\n}\n', at) + 2).replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(block, /^@media \(prefers-reduced-motion: reduce\) \{\s*@supports \(display: block\) \{\s*view, button, image, text, scroll-view, swiper, cover-view, movable-view \{/);
  // 原来的三条声明一字不改(WebView 系统减弱动效用户仍是近瞬时)
  for (const d of ['animation-duration: 0.01ms !important;', 'animation-iteration-count: 1 !important;', 'transition-duration: 0.01ms !important;']) assert.ok(block.includes(d), d);
  // 全文件里没有别的、不带 @supports 的系统减弱动效块
  assert.equal((css.match(/prefers-reduced-motion/g) || []).length, 1);
});

