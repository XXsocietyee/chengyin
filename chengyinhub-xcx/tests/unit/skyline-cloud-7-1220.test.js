'use strict';
// Skyline cloud-7(2026-12-20):pages/play 切 Skyline 后 20 个玩法组件(accusation … match)的兼容修复。
// 规则来源(官方):developers.weixin.qq.com/miniprogram/dev/framework/runtime/skyline/wxss.html(display 只有 none/flex/block、
// 不支持 em / currentColor / 多背景 / 多 box-shadow、animation-fill-mode 一律 forwards)、…/skyline/component.html(没有 inline 布局,
// 内联文字只能放 text)。WebView 必须逐像素不变:Skyline 专属写法一律挂在组件自己 this.renderer === 'skyline' 置上的 is-sky 类下。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '../..');
const KIT = 'pages/playkit/components/playkit-';
const NAMES = ['accusation', 'album', 'ballshake', 'barter', 'bingo', 'blindtaste', 'branch', 'classify', 'coinflip', 'compare',
  'compass', 'countdown', 'dailysign', 'diceroll', 'diyname', 'estimate', 'hangman', 'hidden', 'journey-check', 'match'];
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const css = (n) => read(KIT + n + '/index.wxss').replace(/\/\*[\s\S]*?\*\//g, '');
const wxml = (n) => fs.readdirSync(path.join(ROOT, KIT + n)).filter((f) => f.endsWith('.wxml'))
  .map((f) => read(KIT + n + '/' + f)).join('\n').replace(/<!--[\s\S]*?-->/g, '');

test('20 个组件的样式不再有 Skyline 不认的 em / currentColor / display:contents / display:grid|table|inline-block', () => {
  for (const n of NAMES) {
    const s = css(n);
    assert.doesNotMatch(s, /\d(?:\.\d+)?em\b/, n + ' em');
    assert.doesNotMatch(s, /currentColor/i, n + ' currentColor');
    assert.doesNotMatch(s, /display\s*:\s*(contents|grid|inline-grid|table[\w-]*|inline-block)\b/, n + ' display');
  }
});

test('非 text 节点里不再有「裸文字 + 子元素」混排(Skyline 会把每段字排成单独一行)', () => {
  for (const n of NAMES) {
    const src = wxml(n).replace(/<wxs[\s\S]*?(\/>|<\/wxs>)/g, '');
    const tok = /<\/?([a-zA-Z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>|([^<]+)/g;
    const st = [{ tag: '#root', txt: false, el: false }];
    const real = () => { for (let i = st.length - 1; i >= 0; i--) if (st[i].tag !== 'block') return st[i]; return st[0]; };
    const bad = [];
    let m;
    while ((m = tok.exec(src))) {
      if (m[4] !== undefined) { if (/\S/.test(m[4].replace(/\{\{[\s\S]*?\}\}/g, 'x'))) real().txt = true; continue; }
      if (m[0][1] === '/') { const e = st.pop(); if (e.tag !== 'block' && e.txt && e.el && !/^(text|span|button)$/.test(e.tag)) bad.push(e.tag); continue; }
      if (m[1] !== 'block') real().el = true;
      if (m[3] !== '/') st.push({ tag: m[1], txt: false, el: false });
    }
    assert.deepEqual(bad, [], n);
  }
});

test('挂 is-sky 的组件都由自己的 this.renderer 置位;Skyline 规则全写在 .is-sky 下,WebView 不受影响', () => {
  let gated = 0;
  for (const n of NAMES) {
    const s = css(n);
    if (!/\.is-sky\b/.test(s)) continue;
    gated++;
    assert.match(read(KIT + n + '/index.js'), /if \(this\.renderer === 'skyline'\) this\.setData\(\{ sky: 'is-sky' \}\);/, n + ' JS 置位');
    assert.match(wxml(n), /class="[^"]* \{\{sky\}\}"/, n + ' 根节点挂类');
  }
  assert.ok(gated >= 14, '至少 14 个组件有 Skyline 分支');
});

test('组件实例:renderer=skyline 才置 is-sky,webview 不动 data', () => {
  global.wx = new Proxy({}, { get: () => () => ({}) });
  global.getApp = () => ({ globalData: {} });
  let def = null;
  global.Component = (o) => { def = o; };
  global.Behavior = (o) => o;
  require(path.join(ROOT, KIT + 'bingo/index.js'));
  for (const [renderer, want] of [['skyline', 'is-sky'], ['webview', undefined]]) {
    const data = {};
    def.lifetimes.attached.call({ renderer, data, setData(o) { Object.assign(data, o); } });
    assert.equal(data.sky, want, renderer);
  }
});

test('Skyline 下的替代写法:宽度百分比撑比例、单层背景 / 单个阴影、结果行不播入场', () => {
  assert.match(css('album'), /\.is-sky \.al \{ position: relative; padding-bottom: 133\.333%; \}/);
  assert.match(css('bingo'), /\.is-sky \.bg__c \{ height: 0; padding: 0 0 calc\(33\.33% - 10rpx\); \}/);
  assert.match(css('coinflip'), /\.is-sky \.cf__disc \{ background: linear-gradient\([^;,]*,[^;]*\); \}/);
  for (const [n, sel] of [['coinflip', '.is-sky.cf::after'], ['compass', '.is-sky.cp::after'], ['diceroll', '.is-sky.dzi::after'], ['journey-check', '.is-sky.jc--card::after']]) {
    assert.ok(css(n).includes(sel + ' { box-shadow: 0 0 0 6rpx rgba(52, 199, 89, .9); }'), n);
  }
  for (const n of ['ballshake', 'countdown', 'hangman', 'journey-check', 'barter']) assert.match(css(n), /\.is-sky [^{]*\{ animation: none; \}/, n);
  assert.match(css('diceroll'), /\.is-sky \.gk-res\.pk-in \{ animation-name: none; \}/);
});

test('等价改写在 WebView 下计算值不变:em → 同字号 token 乘系数;flex 子项的 inline-flex → flex;display:contents 行 → block', () => {
  assert.match(css('classify'), /min-height: calc\(62rpx \+ var\(--cy-type-section-title\) \* 2\.8\)/);
  assert.match(css('hangman'), /letter-spacing: calc\(var\(--cy-type-card-title\) \* \.3\)/);
  assert.match(css('classify'), /\.cf__chips \{ display: flex;/);
  assert.match(css('classify'), /\.cf__chip \{\s*display: flex;/);
  assert.match(wxml('hangman'), /<block wx:for="\{\{poolRows\}\}" wx:for-item="row" wx:key="r">/);
  assert.doesNotMatch(wxml('hangman'), /class="lp__row"/);
  assert.match(css('barter'), /\.bt__swap \{[^}]*display: flex;/);
  assert.match(css('barter'), /\.bt__arrow \{ display: flex; align-items: center;/);
  assert.match(css('barter'), /\.bt__offer\.is-off \.bt-ic \{ background-color: var\(--gk-mute\); \}/);
});

test('嫌疑人证词永远是数组(不把 undefined 交给 wx:for)', () => {
  const src = read(KIT + 'accusation/index.js');
  assert.match(src, /testimony: toList\(s\.testimony\)/);
});
