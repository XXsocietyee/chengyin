'use strict';
// 发送后等的是回执队列的变化。停帧不能把没有交出去的题算成已提交。
const test = require('node:test');
const A = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');

function stalled(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const box = { module: {}, window: { requestAnimationFrame() {}, cancelAnimationFrame() {}, setTimeout, clearTimeout },
    performance: { now: () => 0 }, require: id => id === './hands.js' ? require(id) : {} };
  vm.runInNewContext(fs.readFileSync(require.resolve('./live.js'), 'utf8'), box);
  return box.module.exports.send;
}

for (const delivered of [true, false]) test('停帧后按实际提交判断，不能一直等下一帧 ' + delivered, async t => {
  const send = stalled(t), acts = [{}];
  let result;
  const kid = { onPick() { if (delivered) setTimeout(() => acts.push({}), 48); } };
  const done = send({ acts, kid: () => kid }, 'choice').then(value => { result = value; });
  for (let i = 0; i <= 405; ++i) { await Promise.resolve(); t.mock.timers.tick(16); }
  A.equal(result, delivered);
  await done;
});
