// r17 L23 / c7-P2-12:限时站倒计时按服务端时钟,不受手机钟快慢影响。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../../pages/play/components/advanced-game/index.js'), 'utf8');

test('hydrate 记下 serverNow 与手机钟的偏移;老服务端没给就不动(偏移 0)', () => {
  assert.ok(src.includes('if (Number(state.serverNow) > 0) this._clockOffset = Number(state.serverNow) - Date.now();'));
});

test('倒计时与是否继续走表都按偏移后的「现在」算', () => {
  assert.ok(src.includes('const left = Math.max(0, Math.ceil((deadline - Date.now() - (this._clockOffset || 0)) / 1000));'));
  assert.ok(src.includes('if (deadline > Date.now() + (this._clockOffset || 0)) this._timer = setInterval(tick, 1000);'));
  assert.ok(!src.includes('(deadline - Date.now()) / 1000'));
  // 手机钟慢 30 秒:serverNow - local = +30s;截止在服务端 20 秒后 → 剩 20 秒(旧算法会显示 50 秒)
  const serverNow = 1_000_000, local = serverNow - 30_000, offset = serverNow - local, deadline = serverNow + 20_000;
  assert.equal(Math.max(0, Math.ceil((deadline - local - offset) / 1000)), 20);
});

// r17 L23 自检 P1:截止那一刻服务端还在 5 秒宽限内,读回 RUNNING;客户端要再核,不能停在「剩余 0 秒」。
function loadInstance(state) {
  const componentPath = require.resolve('../../pages/play/components/advanced-game/index.js');
  delete require.cache[componentPath];
  let definition;
  global.getApp = () => ({ sendRequest() {} });
  global.wx = { createInnerAudioContext: () => ({}), showToast() {} };
  global.Component = (value) => { definition = value; };
  require(componentPath);
  const instance = { data: { state, preview: false, mock: false }, setData(patch, cb) { Object.assign(this.data, patch); if (cb) cb(); } };
  Object.keys(definition.methods).forEach((name) => { instance[name] = definition.methods[name].bind(instance); });
  return instance;
}

function withFakeTimeout(fn) {
  const real = global.setTimeout;
  const queue = [];
  global.setTimeout = (cb, ms) => { queue.push({ cb, ms }); return queue.length; };
  return Promise.resolve(fn(queue)).finally(() => { global.setTimeout = real; });
}

const flush = () => new Promise((r) => setImmediate(r));

test('自检 P1:到 0 读回仍是 RUNNING(宽限内)→ 2 秒后再核,读到超时就停', () => withFakeTimeout(async (queue) => {
  const deadline = Date.now() - 100;
  const instance = loadInstance({ sessionId: 's9', status: 'RUNNING', deadlineAt: deadline, config: { outcomeRulesVersion: 1 } });
  const replies = ['RUNNING', 'FAILED'];
  let reads = 0;
  instance.refreshState = () => {
    reads += 1;
    instance.data.state = Object.assign({}, instance.data.state, { status: replies.shift() });
    instance.syncTimer();   // hydrate → setData 回调 → syncTimer
    return Promise.resolve(true);
  };
  instance.syncTimer();
  await flush();
  assert.equal(reads, 1);
  assert.equal(queue.length, 1);
  assert.equal(queue[0].ms, 2000);
  queue.shift().cb();
  await flush();
  assert.equal(reads, 2);
  assert.equal(instance.data.state.status, 'FAILED');
  assert.equal(queue.length, 0, '读到结束态后不再排');
}));

test('自检 P1:读失败(断网)也会再核,但最多 3 次重试,不无限轮询', () => withFakeTimeout(async (queue) => {
  const instance = loadInstance({ sessionId: 's8', status: 'RUNNING', deadlineAt: Date.now() - 100, config: { outcomeRulesVersion: 1 } });
  let reads = 0;
  instance.refreshState = () => { reads += 1; return Promise.resolve(false); };
  instance.syncTimer();
  for (let i = 0; i < 10; i += 1) { await flush(); const next = queue.shift(); if (!next) break; next.cb(); }
  await flush();
  assert.equal(reads, 4);
  assert.equal(queue.length, 0);
}));

test('自检 P1:离页后不再再核', () => withFakeTimeout(async (queue) => {
  const instance = loadInstance({ sessionId: 's7', status: 'RUNNING', deadlineAt: Date.now() - 100, config: { outcomeRulesVersion: 1 } });
  let reads = 0;
  instance.refreshState = () => { reads += 1; instance._detached = true; return Promise.resolve(false); };
  instance.syncTimer();
  await flush();
  assert.equal(reads, 1);
  assert.equal(queue.length, 0);
}));
