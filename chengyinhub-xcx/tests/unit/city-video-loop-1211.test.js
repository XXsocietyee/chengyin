// 城市街景循环片(业主 12-11:「城市背景是死的」):CYBER 外观按配色给 OSS 循环片,静帧当 poster / 回落;动态效果关 = 不放片子
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const cityBg = require('../../pages/play/utils/city-bg.js');

test('CYBER 每个配色一支循环片,与静帧同目录', () => {
  const pals = { DEFAULT: 'default', BLUE: 'blue', RED: 'red', YELLOW: 'yellow', WHITE: 'white' };
  Object.keys(pals).forEach((p) => {
    const url = cityBg.cityVideoFor({ style: 'CYBER', palette: p });
    assert.strictEqual(url, cityBg.BASE + 'city-' + pals[p] + '-loop.mp4');
    assert.ok(cityBg.cityBgFor({ style: 'CYBER', palette: p }, 0).startsWith(cityBg.BASE));
  });
});

test('非城市 / 老主题 = 不放片子', () => {
  assert.strictEqual(cityBg.cityVideoFor({ style: 'PAPER', palette: 'RED' }), '');
  assert.strictEqual(cityBg.cityVideoFor({ style: 'CYBER', legacy: true }), '');
  assert.strictEqual(cityBg.cityVideoFor(null), '');
});

test('两处街景都叠循环片:一个模板,静帧当 poster,出错回落,不出控件不出声;动态效果关不放', () => {
  const wxml = fs.readFileSync(path.join(__dirname, '../../pages/play/index.wxml'), 'utf8');
  const tpl = (wxml.match(/<template name="cityv">([\s\S]*?)<\/template>/) || [])[1] || '';
  ['wx:if="{{v && !rm}}"', 'poster="{{p}}"', 'autoplay', 'loop', 'muted', 'binderror="onCityVideoError"', 'controls="{{false}}"', 'show-center-play-btn="{{false}}"'].forEach((k) => assert.ok(tpl.includes(k), k));
  const uses = wxml.match(/<template is="cityv" data="\{\{v: lookCityVideo, rm: reducedMotion, p: lookCity[^"]*\}\}" \/>/g) || [];
  assert.strictEqual(uses.length, 2);
});
