'use strict';
// AUDIT-GAMES 1208 · 第 3 组(挑战):反应 / 打字 / 拍照打卡。docs/handoff/proto-parity-1208/AUDIT-GAMES.md 第 C 部分。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const KIT = 'pages/playkit/components/';
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('反应:等 0.9–2.7 秒变色(原型 900 + random × 1800)', () => {
  const js = read(KIT + 'playkit-reaction/index.js');
  assert.match(js, /const WAIT_MIN_MS = 900;/);
  assert.match(js, /const WAIT_MAX_MS = 2700;/);
});

test('反应:一轮读数停着的 900ms 点了不算,到点自己回到等待(原型 if (state !== \'go\') return)', () => {
  const js = read(KIT + 'playkit-reaction/index.js');
  assert.match(js, /if \(phase === 'idle'\) \{ if \(this\._timer\) return; this\._arm\(\); return; \}/);
});

test('打字:只有一字不差才交,键盘「完成」不交半截(原型 input 事件里 === 才 ok)', () => {
  const wxml = read(KIT + 'playkit-typein/index.wxml');
  assert.ok(!/bindconfirm="onSubmit"/.test(wxml));
  assert.match(read(KIT + 'playkit-typein/index.js'), /if \(target && same === expected\) this\.onSubmit\(\);/);
});

test('拍照打卡通过那句照原型:「通过审核，照片收进证据卡」', () => {
  const js = read(KIT + 'playkit-photocheck/index.js');
  assert.match(js, /verdict = '通过审核，照片收进证据卡';/);
  assert.ok(!/'这张过了'/.test(js));
});
