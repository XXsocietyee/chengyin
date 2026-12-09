'use strict';
// AUDIT-GAMES 1208 · 第 6 组(挑战,业主 2026-12-09「全部照原型」):docs/handoff/proto-parity-1208/AUDIT-GAMES.md 第 C 部分。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const KIT = 'pages/playkit/components/';
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('停表没停准只说「差了 N 秒」,不跟容差(原型 stopwatch api.bad)', () => {
  const wxml = read(KIT + 'playkit-stopwatch/index.wxml');
  assert.match(wxml, /<view class="sw__res-t" wx:if="\{\{gres\.t\}\}">\{\{gres\.t\}\}<\/view>/);
  assert.ok(!/允许差|tolText/.test(wxml));
  assert.ok(!/tolText/.test(read(KIT + 'playkit-stopwatch/index.js')));
});

test('打字:一开始就走限时条,没有 3-2-1(原型 typeIn t0 = 开局)', () => {
  assert.ok(!/count-in/.test(read(KIT + 'playkit-typein/index.wxml')));
  const js = read(KIT + 'playkit-typein/index.js');
  assert.equal((js.match(/stage\.begin\(\{ immediate: true \}\)/g) || []).length, 2);
});

test('走路步数说明照原型:「以微信运动 / 健康的步数为准」', () => {
  assert.match(read(KIT + 'playkit-steps/index.wxml'), /<view class="sp__s">以微信运动 \/ 健康的步数为准<\/view>/);
});
