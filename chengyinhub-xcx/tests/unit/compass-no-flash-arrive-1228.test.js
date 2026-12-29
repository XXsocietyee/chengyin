'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('第 7 站点「已到达」进入途中（dice.going / arrived / playKit.show）左上角罗盘不闪出', () => {
  const wxml = fs.readFileSync(path.join(__dirname, '../../pages/play/index.wxml'), 'utf8');
  const m = wxml.match(/<block wx:else><view wx:if="\{\{([^"]+)\}\}" class="fx-story__compass/);
  assert.ok(m, '应找到非 dc-mini 分支的左上角罗盘 wx:if');
  const cond = m[1];
  assert.match(cond, /!carol/, '圣诞颂歌保持不变');
  assert.match(cond, /dice\.going/, '点击已到达后 dice.going 期间必须隐藏罗盘，防闪烁');
  assert.match(cond, /dice\.leads\[chapter\.id\]\.arrived/, '已到达状态（arrived）下不得再闪出罗盘');
  assert.match(cond, /playKit\.show/, '玩法层打开时不得闪出罗盘');
});
