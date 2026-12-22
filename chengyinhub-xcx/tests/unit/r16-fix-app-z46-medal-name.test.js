'use strict';
// 真机 z46 Skyline(device Q99a):通关「本次获得 · 2 枚」勋章名「归灯守夜 · 第四路传人」被裁成「…第四路传/」。
// Skyline 不认 text-overflow 省略(只在 text 节点)、没有行内布局;改:定宽 300rpx 居中,Skyline 用 text 的 max-lines / overflow,
// WebView 用 @supports 里的 -webkit-line-clamp(Skyline 丢 @supports 整块);两行名整叠卡加高一行,一行名的卡不变。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const DIR = path.resolve(__dirname, '../../pages/playkit/components/finish-medals');
const read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');

function load() {
  let def;
  const prev = global.Component;
  global.Component = (d) => { def = d; };
  try { delete require.cache[require.resolve(path.join(DIR, 'index.js'))]; require(path.join(DIR, 'index.js')); }
  finally { if (prev) global.Component = prev; else delete global.Component; }
  const c = Object.assign({ data: JSON.parse(JSON.stringify(def.data)) }, def.methods);
  c.setData = (p) => Object.assign(c.data, p);
  return { def, c };
}

test('勋章名:Skyline 两行省略(text 属性),WebView 两行 line-clamp,定宽居中', () => {
  assert.match(read('index.wxml'), /<text class="ms__n" max-lines="\{\{2\}\}" overflow="ellipsis">\{\{item\.name\}\}<\/text>/);
  const css = read('index.wxss');
  const n = css.match(/^\.ms__n \{[^}]*\}/m)[0];
  assert.match(n, /width: 300rpx;/);
  assert.match(n, /text-align: center;/);
  assert.doesNotMatch(n, /white-space: nowrap/);
  assert.match(css, /@supports \(display: -webkit-box\) \{ \.ms__n \{ display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; \} \}/);
});

test('名字放不下一行才整叠加高;一行的叠卡不变', () => {
  const { def, c } = load();
  def.observers.items.call(c, [{ name: '首达', key: 'a' }, { name: '归灯守夜 · 第四路传人', key: 'b' }]);
  assert.equal(c.data.tall, true);
  def.observers.items.call(c, [{ name: '首达先锋', key: 'a' }, { name: '最快一段', key: 'b' }]);
  assert.equal(c.data.tall, false);
  assert.match(read('index.wxml'), /\{\{tall \? 'ms--tall' : ''\}\}/);
  const css = read('index.wxss');
  assert.match(css, /\.ms__deck \{ position: relative; width: 360rpx; height: 420rpx;/, '一行的叠卡高度不变');
  assert.match(css, /\.ms--tall \.ms__card \{ height: 452rpx; \}/);
});
