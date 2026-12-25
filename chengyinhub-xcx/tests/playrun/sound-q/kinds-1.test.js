'use strict';
require('./run.js')(['choice', 'choice-dot', 'image', 'order', 'story']);

// 早就做完、又打开看的：直接摆成做完的样子，不再响一遍，也不震
const test = require('node:test'), assert = require('node:assert/strict'), { phone, KITS } = require('../feel/phone.js');
test('重进做过的题：一个名字都不发', async () => {
  KITS.seen = { ...KITS.choice, kit: { ...KITS.choice.kit, attempts: 1, passed: true, finished: true, lastOptionId: 'o3', feedback: KITS.choice.ok } };
  const P = phone(16); try { P.open('seen', null, 'paper'); await P.go(5000); assert.equal(P.s._m.view().ph, 'read'); assert.deepEqual(P.feels, []); } finally { P.free(); delete KITS.seen; }
});
