'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { create } = require('../../utils/pet-choice.js');

const tick = () => new Promise((r) => setImmediate(r));
function phone(seed) {
  const box = Object.assign({}, seed);
  const s = { id: '', online: true, server: {}, posts: [], hold: null, box };
  s.pets = create({
    storage: {
      getStorageSync: (k) => (box[k] ? { ...box[k] } : ''), setStorageSync: (k, v) => { box[k] = { ...v }; }, removeStorageSync: (k) => { delete box[k]; },
    },
    member: () => s.id,
    post: async (pet) => {
      const id = s.id;
      s.posts.push(pet);
      if (s.hold) await s.hold;
      if (!s.online) throw new Error('断网');
      s.server[id] = pet;
    },
  });
  return s;
}

test('没选过是阿蓬，存坏了也是阿蓬', () => {
  assert.equal(phone().pets.current(), 'peng');
  assert.equal(phone({ 'pet_choice.guest': { pet: 'citou' } }).pets.current(), 'peng');
});
test('乱填不存', async () => {
  const p = phone(); p.id = '7';
  assert.equal(await p.pets.choose('citou'), false);
  assert.deepEqual(p.box, {});
  assert.deepEqual(p.posts, []);
});
test('选了马上生效并存到账号', async () => {
  const p = phone(); p.id = '7';
  const done = p.pets.choose('mashu');
  assert.equal(p.pets.current(), 'mashu');
  assert.equal(await done, true);
  assert.equal(p.server['7'], 'mashu');
  assert.equal(p.box['pet_choice.7'].pending, false);
});
test('先后①：本机没送出去的压过账号上的，并补发', async () => {
  const p = phone(); p.id = '7'; p.online = false;
  assert.equal(await p.pets.choose('gudu'), false);
  p.online = true;
  assert.equal(p.pets.sync('mian'), 'gudu');
  await tick(); await tick();
  assert.equal(p.server['7'], 'gudu');
});
test('先后②：账号上的压过本机旧的（在另一台手机换过）', async () => {
  const p = phone(); p.id = '7';
  await p.pets.choose('gudu');
  assert.equal(p.pets.sync('mian'), 'mian');
  await tick();
  assert.deepEqual(p.posts, ['gudu']);
});
test('先后③：没登录选的，登录后账号上没有才带过去，只带一次', async () => {
  const p = phone();
  assert.equal(await p.pets.choose('douya'), false);
  assert.deepEqual(p.posts, []);
  p.id = '7';
  assert.equal(p.pets.current(), 'douya');
  assert.equal(p.pets.sync(null), 'douya');
  await tick(); await tick();
  assert.equal(p.server['7'], 'douya');
  p.id = '8';
  assert.equal(p.pets.sync(null), 'peng');
});
test('没登录选的不盖掉账号上已有的', async () => {
  const p = phone();
  await p.pets.choose('douya');
  p.id = '7';
  assert.equal(p.pets.sync('mian'), 'mian');
  await tick();
  assert.deepEqual(p.posts, []);
});
test('先后④：都没有就是阿蓬', () => {
  const p = phone(); p.id = '7';
  assert.equal(p.pets.sync(null), 'peng');
});
test('换账号不串', async () => {
  const p = phone(); p.id = '7';
  await p.pets.choose('gudu');
  p.id = '8';
  assert.equal(p.pets.current(), 'peng');
  p.id = '7';
  assert.equal(p.pets.current(), 'gudu');
});
test('连点只算最后一次，服务器最后收到的也是它', async () => {
  const p = phone(); p.id = '7';
  let go; p.hold = new Promise((r) => { go = r; });
  p.pets.choose('douya'); await tick();
  p.pets.choose('gudu'); const last = p.pets.choose('mian');
  p.hold = null; go();
  assert.equal(await last, true);
  assert.deepEqual(p.posts, ['douya', 'mian']);
  assert.equal(p.server['7'], 'mian');
  assert.equal(p.pets.current(), 'mian');
});
test('读资料期间又选了：旧资料不算数', async () => {
  const p = phone(); p.id = '7';
  const since = p.pets.mark();
  await p.pets.choose('mian');
  assert.equal(p.pets.sync('gudu', since), 'mian');
});
test('送到一半换了账号：不拿新账号去送旧账号的', async () => {
  const p = phone(); p.id = '7'; p.online = false;
  await p.pets.choose('gudu');
  p.online = true; p.id = '8';
  p.pets.sync(null);
  await tick(); await tick();
  assert.equal(p.server['8'], undefined);
  assert.equal(p.box['pet_choice.7'].pending, true);
});
test('本机存不了也不报错', async () => {
  const bad = () => { throw new Error('满了'); };
  const pets = create({ storage: { getStorageSync: bad, setStorageSync: bad, removeStorageSync: bad }, member: () => '7', post: async () => {} });
  await pets.choose('gudu');
  assert.equal(pets.current(), 'peng');
});

test('真请求：按 JSON 发；没存上时说一句，选的照样算数', async () => {
  const asked = [];
  const said = [];
  const box = {};
  const file = require.resolve('../../utils/pet-choice');
  const toast = require.resolve('../../utils/toast.js');
  const before = [global.wx, global.getApp, require.cache[toast], require.cache[file]];
  global.wx = { getStorageSync: (k) => box[k], setStorageSync: (k, v) => { box[k] = v; }, removeStorageSync: (k) => { delete box[k]; } };
  global.getApp = () => ({ getAuthorization: () => 'tok', getUserID: () => 7, sendRequest: (o) => asked.push(o) });
  require.cache[toast] = { id: toast, filename: toast, loaded: true, exports: (s) => said.push(s) };
  delete require.cache[file];
  try {
    const pets = require(file);
    const run = async (answer) => { const p = pets.choose('gudu'); await new Promise(setImmediate); answer(asked[asked.length - 1]); return p; };
    assert.equal(await run((o) => o.success({ code: 200 })), true);
    assert.equal(asked[0].url, '/api/user/pet');
    assert.equal(asked[0].header['content-type'], 'application/json');
    assert.deepEqual(asked[0].data, { pet: 'gudu' });
    assert.deepEqual(said, []);
    assert.equal(await run((o) => o.success({ code: 500 })), false);
    assert.equal(await run((o) => o.fail({})), false);
    assert.deepEqual(said, ['已换好，联网后再存到账号', '已换好，联网后再存到账号']);
    assert.equal(pets.current(), 'gudu');
  } finally {
    [global.wx, global.getApp] = before;
    delete require.cache[toast]; delete require.cache[file];
    if (before[2]) require.cache[toast] = before[2];
    if (before[3]) require.cache[file] = before[3];
  }
});
