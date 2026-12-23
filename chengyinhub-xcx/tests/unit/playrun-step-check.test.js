'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const { createStepCheck } = require(path.resolve(__dirname, '../../pages/playrun/core/step-check.js'));
const { call } = require(path.resolve(__dirname, '../../../contract/dice-run/mock-server.js'));

const RIGHT = { pair: ['a', '1'] };
const WRONG = { pair: ['b', '3'] };
let users = 0;
// bad(第几次请求) → 'drop' 没到 / 'lost' 到了没回来 / 一份回应
function setup({ bad = () => '', slow = 60, wait = 0 } = {}) {
  users += 1;
  const user = `s${users}`;
  const sent = [];
  const send = async (url, method, data) => {
    sent.push({ method, data });
    const b = bad(sent.length);
    if (wait) await new Promise((r) => { setTimeout(r, wait); });
    if (b === 'drop') return { code: 520, netFail: true };
    const res = call(user, method, url, data);
    if (b === 'lost') return { code: 520, httpFail: true, upstreamCode: 502 };
    return b || res;
  };
  return { api: createStepCheck({ send, topicId: 0, nodeId: '9004', slow }), sent };
}

test('用站点编号认题，不传第几站；序号跟着走', async () => {
  const { api, sent } = setup();
  assert.equal((await api.read()).judge, null);
  const one = await api.check(RIGHT);
  assert.deepEqual([one.ok, one.judge.result, one.judge.seq], [true, 'step', 1]);
  const two = await api.check(WRONG);
  assert.deepEqual([two.ok, two.judge.result, two.judge.seq], [true, 'wrong', 2]);
  assert.deepEqual(sent[2].data, { topicId: 0, nodeId: '9004', seq: 1, payload: JSON.stringify(WRONG) });
});

test('连点只发一次', async () => {
  const { api, sent } = setup();
  await Promise.all([api.check(RIGHT), api.check(RIGHT), api.check(RIGHT)]);
  assert.equal(sent.length, 1);
});

test('到了没回来：重读一次就知道结果，不再交', async () => {
  const { api, sent } = setup({ bad: (n) => (n === 1 ? 'lost' : '') });
  const r = await api.check(RIGHT);
  assert.deepEqual([r.ok, r.judge.seq], [true, 1]);
  assert.deepEqual(sent.map((x) => x.method), ['POST', 'GET']);
});

test('整段断网：说断网；网回来再交，先问上一步到没到', async () => {
  let off = true;
  const { api, sent } = setup({ bad: () => (off ? 'drop' : '') });
  assert.equal((await api.check(RIGHT)).why, 'net');
  off = false;
  const r = await api.check(RIGHT);
  assert.deepEqual([r.ok, r.judge.seq], [true, 1]);
  assert.deepEqual(sent.map((x) => x.method), ['POST', 'GET', 'GET', 'POST']);
});

test('上一步其实到了：照它的结果来，这一下不当成新的一步', async () => {
  const { api } = setup({ bad: (n) => ['', 'lost', 'drop'][n] || '' });
  assert.equal((await api.check(WRONG)).why, 'net');
  const r = await api.check(RIGHT);
  assert.deepEqual([r.ok, r.judge.result, r.judge.seq], [true, 'wrong', 1]);
});

test('太久没回来先交还', async () => {
  const { api } = setup({ slow: 10, wait: 40 });
  assert.equal((await api.check(RIGHT)).why, 'slow');
});

test('要等、次数用完、登录过期各说各的', async () => {
  const say = (body) => setup({ bad: () => body }).api.check(RIGHT);
  const w = await say({ code: 409, errorCode: 'DR_WAIT', msg: '等一会儿', data: { wait: 12 } });
  assert.deepEqual([w.why, w.wait], ['wait', 12]);
  assert.equal((await say({ code: 409, errorCode: 'DR_ENDED' })).why, 'ended');
  assert.equal((await say({ code: 401 })).why, 'login');
  assert.equal((await say({ code: 400, errorCode: 'DR_BAD_REQUEST' })).why, 'refused');
});
