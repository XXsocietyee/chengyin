// r17 L23 / c7-I-1:play 页本机缓存超预算时清掉别的局,保留本场/本主题。
const test = require('node:test');
const assert = require('node:assert/strict');
const { evict, belongs } = require('../../pages/play/utils/play-storage-budget.js');

function fakeStorage(keys, sizeKb) {
  const removed = [];
  return { removed, getStorageInfoSync: () => ({ keys: keys.slice(), currentSize: sizeKb }), removeStorageSync: (k) => removed.push(k) };
}

test('超预算:只清别的局的可再生缓存', () => {
  const s = fakeStorage(['cy_fe_story:play_run:m1:a5', 'cy_fe_story:play_run:m1:a55', 'cy_story_resume:play_run:m1:t9:r3',
    'circle_session_m1_t9', 'circle_session_m1_t7', 'token', 'play-route-actions:x'], 7000);
  assert.equal(evict(s, { activityId: '5', topicId: '9' }), 2);
  assert.deepEqual(s.removed, ['cy_fe_story:play_run:m1:a55', 'circle_session_m1_t7']);
});

test('没超预算或读不到用量:不动', () => {
  assert.equal(evict(fakeStorage(['cy_fe_story:x:a1'], 100), {}), 0);
  assert.equal(evict({ getStorageInfoSync() { throw new Error('x'); } }, {}), 0);
});

test('a5 不误认 a55', () => {
  assert.equal(belongs('cy_fe_story:m1:a55', { activityId: '5' }), false);
  assert.equal(belongs('cy_fe_story:m1:a5', { activityId: '5' }), true);
});
