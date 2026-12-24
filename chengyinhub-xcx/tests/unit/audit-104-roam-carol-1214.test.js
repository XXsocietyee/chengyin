'use strict';
/* 2026-12-14 1.04 审计:
 * 3) 漫游地图屏:绑定活动的顶部条和胶囊行左侧的搜索圆钮同一行 —— 顶部条让到圆钮右边,两个都点得到。
 * 4) 漫游首页票根 swiper 不绑 current(防闪);切 tab / 回首页重建 swiper 时 introCardIdx 回 0,圆点不错位。
 * 6) 圣诞颂歌没有站点码:站点卡「· 可扫码到达」、精度提示里的扫码字样、「更多」里的扫码到达都不出;别的主题照旧。 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { playWxml } = require('../lib/play-wxml.js');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '../..', f), 'utf8');

test('漫游:地图屏顶部条让过搜索圆钮', () => {
  const wxml = read('pages/roam/index.wxml');
  assert.match(wxml, /<view class="roam-play-header \{\{screen=='map' \? 'is-beside' : ''\}\}" style="top:\{\{topSafe\}\}px"/);
  assert.match(wxml, /<cy-map-address-search wx:if="\{\{screen=='map'\}\}" compact compact-top="\{\{chrome\.actionTop\}\}"/);
  const left = Number((read('pages/roam/index.wxss').match(/\.roam-play-header\.is-beside\{ left:(\d+)rpx; \}/) || [])[1]);
  // 圆钮命中区:.mas left 31rpx + .mas-ic margin-left -13rpx + 宽 88rpx = 106rpx
  assert.ok(left >= 106, 'is-beside left ' + left);
  assert.match(read('components/cy/map-address-search/index.wxss'), /\.mas-ic\{ width:88rpx; height:88rpx; margin:-12rpx 0 0 -13rpx;/);
});

test('漫游:intro swiper 不绑 current;切 tab 与回首页时 introCardIdx 归 0', () => {
  const wxml = read('pages/roam/index.wxml');
  assert.match(wxml, /<swiper class="intro-cards" previous-margin="46rpx" next-margin="85rpx" bindchange="onIntroCardSwipe">/);
  const js = read('pages/roam/index.js');
  assert.match(js, /this\.setData\(\{ introTab, introCardIdx: 0 \}\)/);
  const sets = js.match(/this\.setData\(\{ screen: 'entry-map'[^}]*/g) || [];
  assert.ok(sets.length >= 3);
  for (const s of sets) assert.match(s, /introCardIdx: 0/, s);
});

test('圣诞颂歌:站点卡与「更多」不出扫码到达,其它主题照旧', () => {
  const wxml = playWxml();
  // routes16 N2:其它主题也只在现场有站点码(有合作商家站)时才给
  assert.match(wxml, /<view class="drow" wx:if="\{\{mode!=2 && !carol && merchantCount > 0\}\}" bindtap="onScanArriveFromTools"/);
  assert.match(wxml, /\{\{arrivalGuard\.message\}\}<text class="sheet-note-action" wx:if="\{\{!carol && merchantCount > 0\}\}" bindtap="onScanArrive"/);
  assert.match(wxml, /gpsLowAcc\}\}">\{\{carol \? '定位精度不足' : gpsHint\}\}<\/view>/);
  const js = read('pages/play/index.js');
  assert.equal((js.match(/carol: xmasPlay\.isCarol\(d\.topicId\)/g) || []).length, 2, '两条加载路径都写 carol');
  const { isCarol } = require('../../pages/play/utils/xmas-play.js');
  assert.equal(isCarol(9920001), true);
  assert.equal(isCarol('9923001'), true);
  assert.equal(isCarol(9920002), false);
  assert.equal(isCarol(12), false);
});
