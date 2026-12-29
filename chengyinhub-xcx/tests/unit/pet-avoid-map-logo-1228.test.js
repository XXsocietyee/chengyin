'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '../..');

test('下一站卡有宠物时 fit-padding 右下留出腾讯地图标识位置，避免长期遮挡', () => {
  const wxml = fs.readFileSync(path.join(ROOT, 'pages/play/dice-card.wxml'), 'utf8');
  const m = wxml.match(/fit-padding="\{\{m\.petLook \? \[([^\]]+)\]/);
  assert.ok(m, '应找到 m.petLook 的 fit-padding');
  const [, right, bottom] = m[1].split(',').map((s) => Number(s.trim()));
  assert.ok(right >= 88, `右下角需避开腾讯地图标识，right 应 >= 88，实际为 ${right}`);
  assert.ok(bottom >= 76, `右下角需避开腾讯地图标识，bottom 应 >= 76，实际为 ${bottom}`);
});

test('宠物停在站卡上时（arrived / sniff / u=0）位置偏离右下角，不压腾讯地图标识；路过时不受影响', () => {
  const src = fs.readFileSync(path.join(ROOT, 'pages/play/utils/dice-lead.js'), 'utf8');
  assert.match(src, /still\s*=\s*!!\(/, 'petLook 应区分静止态 still 与路过态');
  assert.match(src, /m\.pin\.lat/, '静止时若落在目的地南/东侧应往西北挪开，避开右下角腾讯标识');
});
