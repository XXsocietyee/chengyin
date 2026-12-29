'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '../..');

test('获得 X 横条（非圣诞 dice）放在顶栏与正文之间的空处，不压第一行正文', () => {
  const topbar = fs.readFileSync(path.join(ROOT, 'pages/play/play-topbar.wxml'), 'utf8');
  const psWxml = fs.readFileSync(path.join(ROOT, 'pages/playkit/components/proto-sheets/index.wxml'), 'utf8');
  const psJs = fs.readFileSync(path.join(ROOT, 'pages/playkit/components/proto-sheets/index.js'), 'utf8');

  assert.match(psJs, /rewardTop:\s*\{\s*type:\s*String/, 'proto-sheets 应声明 rewardTop 属性');
  assert.match(psWxml, /wx:if="\{\{rw && !rewardTop\}\}" class="rwd[^"]*"/, '未传 rewardTop 时保持原 rwd 节点不变（不影响老主题与圣诞）');
  assert.match(psWxml, /wx:elif="\{\{rw\}\}" class="rwd[^"]*" style="top:\{\{rewardTop\}\}"/, '传入 rewardTop 时覆盖 rwd 的 top');
  assert.match(topbar, /reward-top="\{\{!carol && dice\.on && chrome\.backMid \? \(chrome\.backMid \+ 26\) \+ 'px' : ''\}\}"/, '非圣诞掷骰应把获得横条放到顶栏下沿和正文之间的空处');
});

test('_showGains 在正文还在滚定时（_landWait）先等待再弹出', () => {
  const src = fs.readFileSync(path.join(ROOT, 'subpackagePass/play/utils/theme-backpack-ops.js'), 'utf8');
  assert.match(src, /this\._landWait/, '_showGains 应检查 _landWait，正文滚定后再出横条');
});
