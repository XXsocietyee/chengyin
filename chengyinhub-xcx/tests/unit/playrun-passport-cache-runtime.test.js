'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

test('没有微信运行时，已有护照图片仍可保存、分享和再次保存', async () => {
  assert.equal(typeof wx, 'undefined');
  let methods;
  global.Behavior = (b) => b;
  global.Component = (c) => { methods = c.methods; };
  require('../../subpackagePass/run-passport/index.js');

  const job = { pic: 'cached' }, sent = [];
  const book = {
    ...methods, _job: job, data: { busy: false },
    _shoot() { assert.fail('已有图片不应重画'); },
    fireAct(type, payload) { sent.push([type, payload.path]); },
  };
  for (const type of ['save', 'share', 'save']) await book._share(job, type);
  assert.deepEqual(sent, [['save', 'cached'], ['share', 'cached'], ['save', 'cached']]);
  assert.equal(job.pic, 'cached');
  assert.equal(typeof wx, 'undefined');
});
