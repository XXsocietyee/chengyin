'use strict';
// QA-451:拍照站在玩法里「不拍照，继续」后,由「我已到达」收尾,不再要第二张照片。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

function load({ node = {}, photoCheck, mode = 1 }) {
  let definition;
  const effects = [];
  global.getApp = () => ({ globalData: {}, getUserID: () => '11' });
  global.Page = page => { definition = page; };
  global.wx = {};
  const file = path.resolve(__dirname, '../../pages/play/index.js');
  delete require.cache[file];
  require(file);
  const stop = Object.assign({ nodeId: 31, vm: 2, hasAdvanced: true }, node);
  const component = { data: { state: { playKit: { photoCheck } } } };
  const page = Object.assign({}, definition, {
    data: { activityId: 9, topicId: 8, mode, chapter: {}, nav: {}, sheet: {}, advancedPlay: { show: true, node: stop } },
    selectComponent: () => component,
    setData(patch, done) { Object.assign(this.data, patch); if (done) done(); },
    startGame: () => effects.push('photo'),
    onSheetGoTap: () => effects.push('arrive'),
  });
  return { page, effects, stop };
}

test('going on without a photo ends the stop with 我已到达', async () => {
  const run = load({ photoCheck: { passed: true, textConfirmed: true, finishByArrive: true } });
  await run.page.onAdvancedReady({ detail: { nodeId: 31 } });
  assert.deepEqual(run.effects, ['arrive']);
  assert.equal(run.page._arrivesWithoutPhoto(run.stop), true);
  assert.equal(run.page._arrivesWithoutPhoto({ nodeId: 32, vm: 2 }), false);
});

for (const [name, options] of [
  ['an older server without the field', { photoCheck: { passed: true, textConfirmed: true } }],
  ['a photo that was sent', { photoCheck: { passed: true, verdict: 'PASS' } }],
  ['a filter photo', { node: { filterShot: true }, photoCheck: { textConfirmed: true, finishByArrive: true } }],
  ['a store in free exploration', { mode: 2, photoCheck: { textConfirmed: true, finishByArrive: true } }],
]) test('the photo page still opens: ' + name, async () => {
  const run = load(options);
  await run.page.onAdvancedReady({ detail: { nodeId: 31 } });
  assert.deepEqual(run.effects, ['photo']);
});
