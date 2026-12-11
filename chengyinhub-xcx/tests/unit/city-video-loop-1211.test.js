// 城市街景循环片(业主 12-11:「城市背景是死的」):CYBER 外观按配色给 OSS 循环片,静帧当 poster / 回落;动态效果关 = 不放片子
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const cityBg = require('../../pages/play/utils/city-bg.js');

test('CYBER 每个配色一支循环片,与静帧同目录', () => {
  const pals = { DEFAULT: 'default', BLUE: 'blue', RED: 'red', YELLOW: 'yellow', WHITE: 'white' };
  Object.keys(pals).forEach((p) => {
    const url = cityBg.cityVideoFor({ style: 'CYBER', palette: p }, false);
    assert.strictEqual(url, cityBg.BASE + 'city-' + pals[p] + '-loop.mp4');
    assert.ok(cityBg.cityBgFor({ style: 'CYBER', palette: p }, 0).startsWith(cityBg.BASE));
  });
});

test('非城市 / 老主题 / 动态效果关 = 不放片子', () => {
  assert.strictEqual(cityBg.cityVideoFor({ style: 'PAPER', palette: 'RED' }, false), '');
  assert.strictEqual(cityBg.cityVideoFor({ style: 'CYBER', legacy: true }, false), '');
  assert.strictEqual(cityBg.cityVideoFor({ style: 'CYBER', palette: 'BLUE' }, true), '');
  assert.strictEqual(cityBg.cityVideoFor(null, false), '');
});

test('两处街景都叠循环片:静帧当 poster,出错回落,不出控件不出声', () => {
  const wxml = fs.readFileSync(path.join(__dirname, '../../pages/play/index.wxml'), 'utf8');
  const vids = wxml.match(/<video wx:if="\{\{lookCityVideo\}\}"[^>]*>/g) || [];
  assert.strictEqual(vids.length, 2);
  vids.forEach((v) => {
    ['poster="{{lookCity}}"', 'autoplay', 'loop', 'muted', 'binderror="onCityVideoError"', 'controls="{{false}}"', 'show-center-play-btn="{{false}}"', 'enable-progress-gesture="{{false}}"'].forEach((k) => assert.ok(v.includes(k), k));
  });
  const js = fs.readFileSync(path.join(__dirname, '../../pages/play/index.js'), 'utf8');
  assert.match(js, /toggleReducedMotion\(\)[\s\S]{0,400}lookCityVideo:/);
});
