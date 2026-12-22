'use strict';
// r7:原型章节门压在路线的世界底图上(旧物罢工 / 城市 = 三维街景),小程序的门是纯黑。
// 页面经门的 <slot> 垫进去:与出发前 / 阅读面同一张 lookCity(look_json 决定,不按主题 id)(出发前直接铺这张图、不压暗,门也一样)、同一行署名;
// slot 内容属于页面样式作用域,直接用页面已有的类,门组件不加属性也不加样式。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const read = (p) => fs.readFileSync(path.join(__dirname, '../..', p), 'utf8');

test('章节门的 slot 里垫世界底图:与出发前同一张 lookCity(出发前不压暗)+ 署名;通关卡不归本 lane,不接', () => {
  const page = read('pages/play/index.wxml');
  assert.match(page, /bind:continue="continueChapterGate"><block wx:if="\{\{lookCity\}\}"><image class="look-city" src="\{\{lookCity\}\}" mode="aspectFill"\/><text class="st-intro__credit">\{\{lookCityCredit\}\}<\/text><\/block><\/cy-chapter-flip>/);
  assert.doesNotMatch(page, /mode="finale"/, 'z54 Q111c:结局 → 完成面板两屏,游玩页不再叠纪念卡(组件的 finale 模式与 buildFinale 保留)');
});

test('门组件:slot 在最前(画在门内容之下);有外观的门淡入淡出规则合并后命中不变', () => {
  const wxml = read('pages/playkit/components/chapter-flip/index.wxml');
  const lines = wxml.split('\n');
  assert.match(lines[0], /^<view class="cf cf--\{\{mode\}\}/);
  assert.match(lines[1], /^\s*<slot><\/slot>/);
  const css = read('pages/playkit/components/chapter-flip/index.wxss');
  assert.match(css, /\.cf--gate:not\(\.cf--v-dots\) \{ transition: opacity calc\(1s\*var\(--ms,1\)\) ease; \}/);
  assert.match(css, /\.cf--gate:not\(\.cf--v-dots\)\.is-out \{ transition: opacity calc\(\.8s\*var\(--ms,1\)\) ease; \}/);
  // :not(.cf--v-dots) 与原来逐个列出的五种有外观的门是同一组
  const gates = require('../../pages/play/utils/flip-gates.js');
  const seen = new Set(['STARDUST', 'CYBER', 'PAPER', 'SURVIVAL', 'OTHER'].map((style) => gates.variantFor({ style })).concat([gates.variantFor({ style: 'STARDUST', palette: 'XMAS' }), gates.variantFor(null)]));
  assert.deepEqual([...seen].sort(), ['board', 'brush', 'dots', 'fog', 'knit', 'pyramid']);
});

test('只有带城市底图的外观才有(look_json 的 style 决定)', () => {
  const cityBg = require('../../pages/play/utils/city-bg.js');
  assert.match(cityBg.cityBgFor({ style: 'CYBER', palette: 'DEFAULT' }, 0), /city-default-0\.jpg$/);
  for (const style of ['STARDUST', 'PAPER', 'SURVIVAL']) assert.equal(cityBg.cityBgFor({ style, palette: 'DEFAULT' }, 0), '');
});
