'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { methods } = require('../../pages/play/utils/cast-moments.js');

test('故事拾取只排队一次，缺回执不显示，切换玩家或回看不沿用', () => {
  const scope = { memberId: 1, topicId: 9, activityId: 3, routeSessionId: 'session' };
  const p = { ...methods(), _runSessionScope: () => scope, data: {
    dice: { on: true }, topicId: 9, chapterFull: true, chapter: { id: 1 }, chapterParas: ['正文']
  }};
  const mark = { type: 'storyPickup', id: 'ticket' };
  p._beginStoryMoments(false);
  for (let i = 0; i < 2; i++) p._markStoryMoment(mark, p.data.chapterParas);
  assert.equal(p._moments.marks.length, 1);
  p._readStoryMoments({ top: 0, height: 640 }, [{ top: 0, bottom: 40 }]);
  assert.equal(p._moments.marks[0].ready, true);
  assert.ok(!p.data.storyCue);
  scope.memberId = 2;
  p._resumeStoryMoments();
  assert.equal(p._moments, null);
  p._beginStoryMoments(true);
  assert.equal(p._moments, null);
});
