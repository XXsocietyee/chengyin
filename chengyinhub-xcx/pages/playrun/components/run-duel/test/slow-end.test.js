'use strict';
// 最后一掷服务器慢，约 9 秒才回：不放弃、不叫人再掷，只发一次，演服务器那一次的点数。
const test = require('node:test'), assert = require('node:assert/strict');
const { rig } = require('./rig.js'), { createServer } = require('../demo.js');

test('最后一掷 9 秒才回：一直接着滚，不叫再掷，结果就是第一次那个', async t => {
  const server = createServer({ kind: 'end', dice: [7, 19] });
  const x = rig({ kind: 'end', look: 'paper', gl: false, run: server.state(), net: (type, p) => ({ ms: 9000, run: server.act(type, p) }) });
  t.after(() => x.free());
  await x.until('wait');
  x.s.flow.cast([0, -1]);
  await x.go(8800);
  assert.equal(x.s.flow.st, 'net');
  assert.equal(x.view.hand, false, '骰子回了手里');
  assert.equal(await x.until(['ask', 'done']), 'ask');
  assert.equal(x.sent.length, 1);
  assert.equal(x.s.flow.cur.n, 7);
});
