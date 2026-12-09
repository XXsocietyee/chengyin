'use strict';
// r7:原型章节门压在路线的世界底图上(旧物罢工 / 城市 = 三维街景),小程序的门是纯黑。
// 页面在门(.cf z-index 130)下面垫一层 .gate-world:与出发前 / 阅读面同一张 lookCity(look_json 决定,不按主题 id)、同一层压暗、同一行署名;门本身透明。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const read = (p) => fs.readFileSync(path.join(__dirname, '../..', p), 'utf8');

test('门下面垫世界底图:同一张 lookCity + 阅读面压暗 + 署名;通关卡不归本 lane,不接', () => {
  const page = read('pages/play/index.wxml');
  assert.match(page, /<view class="gate-world" wx:if="\{\{lookCity && chapterFull && chapterGate\.show && !chapterGate\.held\}\}" aria-hidden="true"><image class="look-city" src="\{\{lookCity\}\}" mode="aspectFill" \/><view class="look-city__veil"><\/view><text class="st-intro__credit">\{\{lookCityCredit\}\}<\/text><\/view>/);
  assert.match(page, /mode="gate" world="\{\{!!lookCity\}\}"/);
  assert.doesNotMatch(page, /mode="finale" world=/);
  assert.match(read('pages/play/index.wxss'), /\.gate-world\{ position:fixed; left:0; top:0; right:0; bottom:0; z-index:129; background:#0b0d14; \}/);
});

test('门在有世界底图时透明,没有时照旧(底色 --lk-bg)', () => {
  assert.match(read('pages/play/components/chapter-flip/index.js'), /world: \{ type: Boolean, value: false \}/);
  assert.match(read('pages/play/components/chapter-flip/index.wxml'), /class="cf cf--\{\{mode\}\} cf--v-\{\{variant\}\} \{\{world \? 'cf--world' : ''\}\} /);
  const css = read('pages/play/components/chapter-flip/index.wxss');
  assert.match(css, /\.cf--world\.cf--gate \{ background: transparent; \}/);
  assert.match(css, /\.cf { position: fixed; inset: 0; z-index: 130;/);
});

test('只有带城市底图的外观才有(look_json 的 style 决定)', () => {
  const cityBg = require('../../pages/play/utils/city-bg.js');
  assert.match(cityBg.cityBgFor({ style: 'CYBER', palette: 'DEFAULT' }, 0), /city-default-0\.jpg$/);
  for (const style of ['STARDUST', 'PAPER', 'SURVIVAL']) assert.equal(cityBg.cityBgFor({ style, palette: 'DEFAULT' }, 0), '');
});
