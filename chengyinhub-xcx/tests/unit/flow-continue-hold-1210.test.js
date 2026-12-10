// proto/flow-1210-5:就地开玩等会话时站卡淡一下(原型 .nx.playing);玩完「继续」到重铺之间,撑住的玩法块里落一张「✓ 站名 · 下滑 · 继续上路」(原型 kits.js verdict),不留空块。
'use strict';
const test = require('node:test');
const { zhSource } = require('../helpers/i18n-zh-source.js');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const wxml = zhSource(path.join(__dirname, '../../pages/play/index.wxml'));
const kitBlock = wxml.slice(wxml.indexOf("wx:elif=\"{{item.kind === 'kit'}}\""), wxml.indexOf("wx:elif=\"{{item.kind === 'journeyCheck'}}\""));

test('撑住的玩法块:玩法数据清掉之后只出一张已完成的卡,玩法 / 拍照 / 卡面这时都不出', () => {
  const m = kitBlock.match(/<view wx:if="\{\{flowHold && !playKit\.kit\}\}" class="nxd"[\s\S]*?继续上路<\/text><\/view><\/view>/);
  assert.ok(m, '有撑住时的占位卡');
  assert.match(m[0], /\{\{sheet\.node\.name\}\}[\s\S]*name="check"[\s\S]*下滑 · 继续上路/);
  assert.ok(kitBlock.indexOf(m[0]) < kitBlock.indexOf('wx:if="{{playKit.cam}}"'), '排在玩法分支前');
  assert.doesNotMatch(kitBlock, /\.length/, 'WXML 不读 .length');
});

test('就地开玩等会话:站卡淡到 .55,会话回来(playKit.kit 有了)就换成玩法', () => {
  assert.match(wxml, /class="chfull__game-cue" data-nodeid="\{\{item\.nodeId\}\}" data-origin="story" catchtap="openKitStart" style="\{\{advancedPlay\.inline && !playKit\.kit \? 'opacity:\.55' : ''\}\}"/);
});
