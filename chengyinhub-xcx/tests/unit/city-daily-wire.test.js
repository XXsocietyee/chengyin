'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createRequestClient } = require('../../utils/transport/request-client');
const entry = require.resolve('../../subpackageTools/components/city-daily/index');
const tick = () => new Promise(resolve => setImmediate(resolve));

function mount(t) {
  let definition, user = 'member';
  const calls = [];
  const client = createRequestClient({ getBaseUrl: () => '', wxRequest: o => calls.push(o) });
  global.getApp = () => ({ getUserID: () => user, sendRequest: client.send });
  global.wx = { getStorageSync: () => '甲市' };
  global.Component = d => { definition = d; };
  t.after(() => {
    delete require.cache[entry];
    delete global.Component;
    delete global.getApp;
    delete global.wx;
  });
  require(entry);
  const page = { ...definition.methods, data: { ...definition.data }, setData(p) { Object.assign(this.data, p); } };
  definition.lifetimes.attached.call(page);
  const reply = (n, data, statusCode = 200) => calls[n].success({ statusCode, data });
  return { page, calls, reply, detach() { definition.lifetimes.detached?.call(page); },
    attach() { definition.lifetimes.attached.call(page); }, switchTo(id) { user = id; definition.pageLifetimes.show.call(page); } };
}

test('城市日课离页后旧响应不写界面、不再拉格子，同账号重挂可重读', async t => {
  const { page, calls, reply, detach, attach } = mount(t);
  detach();
  const writes = [];
  const render = page.setData;
  page.setData = patch => writes.push(patch);
  reply(0, { code: 200, data: { answered: true } });
  reply(1, { code: 200 });
  reply(2, { code: 200 });
  await tick();
  assert.equal(writes.length, 0);
  assert.equal(calls.length, 3);
  page.setData = render;
  attach();
  assert.equal(calls.length, 6);
  reply(3, { code: 200, data: { no: 2 } });
  reply(4, { code: 200 });
  reply(5, { code: 200 });
  await tick();
  assert.equal(page.data.q.no, 2);
});

test('旧服务只回 HTTP 404，城市日课也收起，不留忙碌或重试提示', async t => {
  const { page, reply } = mount(t);
  for (let n = 0; n < 3; n++) reply(n, '', 404);
  await tick();
  assert.equal(page.data.busy, false);
  assert.equal(page.data.err, '');
  assert.equal(page.data.off, true);
});

test('点击两次只交一次，判题沿用读题时的城市', async t => {
  const { page, calls, reply } = mount(t);
  const q = { date: '2026-12-28', city: '甲', options: [{ id: 'a', text: '甲' }] };
  reply(0, { code: 200, data: q });
  reply(1, { code: 200 });
  reply(2, { code: 200 });
  await tick();
  const wxml = fs.readFileSync(entry.replace(/\.js$/, '.wxml'), 'utf8');
  const tap = wxml.match(/data-id="{{item.id}}" bindtap="(\w+)"/)[1];
  for (let i = 0; i < 2; i++) page[tap]({ currentTarget: { dataset: { id: page.data.opts[0].id } } });
  assert.equal(calls.length, 4);
  assert.equal(calls[3].method, 'POST');
  assert.equal(calls[3].url, '/api/retention/daily-question/answer');
  assert.deepEqual(JSON.parse(calls[3].data), { date: q.date, optionId: 'a', city: calls[0].data.city });
  reply(3, { code: 200, data: { correctOptionId: 'a', grid: {} } });
  await tick();
  assert.equal(page.data.opts[0].st, 'ok');
});

test('切换账号时，旧请求后到也不能覆盖新题或清除忙碌态', async t => {
  const { page, reply, switchTo } = mount(t);
  switchTo('second');
  reply(0, { code: 200, data: { no: 1 } });
  reply(1, { code: 200 });
  reply(2, { code: 200 });
  await tick();
  assert.equal(page.data.busy, true);
  assert.equal(page.data.q, null);
  reply(3, { code: 200, data: { no: 2 } });
  reply(4, { code: 200 });
  reply(5, { code: 200 });
  await tick();
  assert.equal(page.data.q.no, 2);
  switchTo('');
  assert.equal(page.data.q, null);
});
