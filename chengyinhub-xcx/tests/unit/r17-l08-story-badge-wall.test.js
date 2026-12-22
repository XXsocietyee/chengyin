'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
// r17 #8:storyGrants → player_badge 桥发的剧情徽章在 /api/medal/wall 里是 kind=achievement + source=story,收集册标成「剧情徽章」。
const js = fs.readFileSync(path.resolve(__dirname, '../../subpackageP3/pages/badge-wall/index/index.js'), 'utf8');
const body = js.slice(js.indexOf('function medalToBadge'), js.indexOf('function req('));
const ctx = { displayDate: (t) => t || '', glyphFor: () => '', badgeInitial: (n) => n.slice(0, 1), monogramTone: () => 1 };
vm.runInNewContext(body + '\nthis.medalToBadge = medalToBadge;', ctx);

test('story badge rows render as 剧情徽章 with a monogram when no icon', () => {
  const b = ctx.medalToBadge({ kind: 'achievement', source: 'story', topicId: 9, badgeCode: 'STORY_night_owl', medalName: '老城夜行 · night_owl', medalImg: null, getTime: '2026-12-22' });
  assert.equal(b.tierZh, '剧情徽章'); assert.equal(b.source, '剧情徽章');
  assert.equal(b.code, 'STORY_night_owl'); assert.equal(b.locked, false);
  assert.equal(b.monogram, '老');
});
test('ordinary achievements keep their label', () => {
  const b = ctx.medalToBadge({ kind: 'achievement', badgeCode: 'FIRST_STEP', medalName: '第一步' });
  assert.equal(b.tierZh, '成就徽章'); assert.equal(b.source, '成长成就');
});
