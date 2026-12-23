'use strict';
// owner 12-10(爷爷的画 · 末世 第二章章间地图):① 下一站红点被「我」的头像压住一半,站号看不全 —— 站号永远不能被头像挡;
// ② 章间路线卡换成本程序标准弹层材质(与开场路线卡 .op2__pop 同一套 popskin:星尘玻璃 / 纸本毛边纸 / 末世天气玻璃 / 城市交通卡),一主一次按钮,无自制 ✕。
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const read = (p) => fs.readFileSync(path.join(__dirname, '../..', p), 'utf8');
const WXML = read('pages/playkit/components/route-fly/index.wxml');
const CSS = read('pages/playkit/components/route-fly/index.wxss');
const rule = (sel) => (CSS.split('\n').find((l) => l.startsWith(sel + ' {')) || '');

test('站号永远在头像上面:「我」先画,起点 / 站点 / 终点后画;头像抬到 40px,不压 30px 的下一站红点', () => {
  const me = WXML.indexOf('<view class="mk mk--me"');
  assert.ok(me > 0);
  assert.ok(me < WXML.indexOf('class="mk__c m3start"'), '「我」在起点之前');
  assert.ok(me < WXML.indexOf('class="mk mk--stop'), '「我」在站点之前');
  assert.ok(me < WXML.indexOf('class="mk mk--flag'), '「我」在终点之前');
  assert.doesNotMatch(rule('.mk--me'), /z-index/, '不再用 z-index 把「我」顶到站点上面');
  assert.match(rule('.m3me'), /--mb:40px;/);
  assert.match(rule('.m3me__stem'), /bottom:-40px;[^}]*height:38px;/);
  // map-open 1210:站钉照原型 2277 一律 30px、底边在点下 4px(顶到点上 26px),下一站没有外晕;头像底边 40px > 26 + 白圈 3 = 29px
  assert.match(rule('.m3pin'), /width:30px; height:30px;/);
  assert.match(rule('.mk--stop .mk__c'), /--mb:-4px;/);
  assert.doesNotMatch(rule('.mk--stop.next .m3pin'), /box-shadow/);
});

test('章间路线卡 = 标准弹层材质(.op2__pop 外观皮),贴底升起;一主一次按钮;没有自制关闭钮', () => {
  assert.doesNotMatch(WXML.replace(/<!--[\s\S]*?-->/g, ''), /rcard/, '旧的平面 .rcard 不再用');
  assert.doesNotMatch(CSS.replace(/\/\*[\s\S]*?\*\//g, ''), /\.rcard/);
  assert.match(WXML, /<view class="op2__popw op2__popw--leg \{\{legUp \|\| reducedMotion \? 'up' : ''\}\}" wx:if="\{\{leg && legOn\}\}">\s*<view class="op2__pop is-leg \{\{cardOut \? 'out' : ''\}\}" style="\{\{tear \? '--tear:' \+ tear : ''\}\}">/);
  assert.match(WXML, /<view class="op2__go lg__go"[^>]*bindtap="onGo"[^>]*>\{\{legGo\}\}<\/view>/, '主按钮 = 开场卡同款 op2__go(按外观的主按钮 + 液体按压)');
  assert.match(WXML, /<view class="op2__go lg__go2" wx:if="\{\{legNav\}\}" bindtap="onNav"[^>]*>腾讯地图<\/view>/, '次按钮');
  assert.doesNotMatch(WXML.slice(WXML.indexOf('op2__popw--leg'), WXML.indexOf('op2__popw {{cardOn')), /✕|×|close/, '无关闭控件');
  assert.match(rule('.op2__pop.is-leg'), /transform:translateY\(var\(--ry, 135%\)\)/, '原型 .rcard 1.1s 升起');
  assert.match(rule('.op2__popw--leg'), /align-items:flex-end;/);
  // 四种外观的材质就是开场卡那几条 .look-* .op2__pop
  for (const look of ['stardust', 'paper', 'survival', 'cyber']) assert.match(CSS, new RegExp('^\\.look-' + look + ' \\.op2__pop \\{', 'm'), look);
  assert.doesNotMatch(rule('.op2__pop .op2__go.lg__go2'), /gradient/, '次按钮纯色,不加渐变');
});

test('纸本章间卡同样生成毛边与印字边(legOn 也触发 _tear)', () => {
  const js = read('pages/playkit/components/route-fly/index.js');
  assert.match(js, /legOn\(on\) \{ if \(on\) \{ this\._tear\(\); this\._rise\(\); \} \}/);
  assert.match(js, /_tear\(\) \{\s*if \(this\.data\.look !== 'paper' \|\| this\._tearAsked\) return;/);
});
