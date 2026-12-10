'use strict';
// P-17:首页没有封面的活动卡不再显示设计稿里的人物头像图与红色 LIVE。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const wxml = require('../helpers/i18n-zh-wxml.js').read(path.join(__dirname, '../../pages/index/index.wxml'));
const wxss = fs.readFileSync(path.join(__dirname, '../../pages/index/index.wxss'), 'utf8');

test('活动卡缺封面回落到中性的城市路线封面', () => {
  assert.doesNotMatch(wxml, /index-figma\/nearby-card\.jpg/);
  assert.match(wxml, /img\.fit\(item\.cover \|\| item\.imgUrl, imgCtx, 'half', true\) \|\| '\/images\/route_city_cover\.png'/);
  assert.ok(fs.existsSync(path.join(__dirname, '../../images/route_city_cover.png')));
});

test('进行中的活动用中文标签,不用红色 LIVE', () => {
  assert.doesNotMatch(wxml, />LIVE</);
  // 2026-12-09 业主:「附近」改成主题,角标写玩法类型;即将上线的活动角标仍是倒计时中文
  assert.match(wxml, /class="hx-ev-date">\{\{item\.productType == 2 \? '自由探索' : '城市定向'\}\}/);
  assert.match(wxml, /class="hx-ev-date">\{\{item\.remainingTime \|\| '即将开始'\}\}/);
  const rule = wxss.slice(wxss.indexOf('.hx-ev-date {'), wxss.indexOf('}', wxss.indexOf('.hx-ev-date {')));
  assert.doesNotMatch(rule, /danger/);
});
