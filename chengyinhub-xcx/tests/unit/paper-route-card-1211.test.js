// 业主 12-11:纸本「本章要走 N 站」小笺要圆角、要内边距,字不能贴着卡片边
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

test('纸本路线小笺:有圆角(≥20rpx)和内边距', () => {
  const css = fs.readFileSync(path.join(__dirname, '../../pages/play/index.wxss'), 'utf8');
  const m = css.match(/\.play\.look--paper \.chfull\.is-proto \.ch-route \{([^}]*)\}/);
  assert.ok(m, '纸本 .ch-route 规则存在');
  const r = m[1].match(/border-radius:\s*(\d+)rpx/);
  assert.ok(r && Number(r[1]) >= 20, '圆角 ≥ 20rpx');
  const p = m[1].match(/padding:\s*(\d+)rpx\s+(\d+)rpx/);
  assert.ok(p && Number(p[1]) >= 24 && Number(p[2]) >= 28, '上下 ≥ 24rpx、左右 ≥ 28rpx');
});
