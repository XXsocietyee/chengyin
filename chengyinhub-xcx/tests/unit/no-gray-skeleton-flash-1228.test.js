'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('四套外观 dice.on（非圣诞）打开玩法时不闪 cy-skeleton 灰色横条（sk-w70）', () => {
  const wxml = fs.readFileSync(path.join(__dirname, '../../pages/play/index.wxml'), 'utf8');
  const lines = wxml.split('\n');
  const hit = lines.find((l) => l.includes('loading-label="正在准备玩法"'));
  assert.ok(hit, '应找到 正在准备玩法 骨架行');
  const skels = hit.match(/<cy-skeleton[^>]*loading-label="正在准备玩法"[^>]*\/>/g) || [];
  assert.equal(skels.length, 2, '应包含两处 正在准备玩法 骨架');
  skels.forEach((tag) => {
    assert.match(tag, /!\(dice\.on && !carol\)/, '非圣诞掷骰四套外观都不应闪出 detail 骨架条: ' + tag);
  });
});
