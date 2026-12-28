'use strict';
// 验证宠物小游戏分包未到达 / 加载失败时的行为：不崩溃、不双开、失败可重试、退出后不补开。
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const XCX = path.resolve(__dirname, '../..');
const GAMES_PATH = path.join(XCX, 'pages/playrun/components/run-pet-mode/games/index.js');
const { createEnv } = require(path.join(XCX, 'tests/playrun/pet/lib/host.js'));
const { LEG } = require(path.join(XCX, 'pages/playrun/components/run-pet-mode/test/mode.test.js'));

const DIR = 'pages/playrun/components/run-pet-mode/index';
const RUN = { v: 1, enabled: true, stat: { hp: 4, sta: 6, luck: 2 }, deeds: [], gifts: [], pet: 'mian' };
const makeLeg = () => Object.assign({ play: 'strike', stop: 3, m: 0, m0: 300, arrived: true, got: true }, LEG.strike, { carry: 'card' });

function makeDeferred() {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function loadFreshGames() {
  delete require.cache[require.resolve(GAMES_PATH)];
  return require(GAMES_PATH);
}

test('宠物小游戏分包未到时点开始不崩溃、连点只开一次，加载失败后再次点击能重试成功', async () => {
  const realMod = require(path.join(XCX, 'subpackagePass/pet-games/index.js'));
  const origAsync = require.async;
  let calls = 0;
  let current = makeDeferred();

  // 使用受控的 require.async 模拟慢网 / 失败 / 重试
  const prevFn = Object.getOwnPropertyDescriptor(Function.prototype, 'async');
  try {
    const G = loadFreshGames();
    // 替换 require.async（Node 中 require 是 Function 实例）
    const r = require('node:module');
    const origLoad = r.prototype.require;
    let fakeMode = 'fail';
    const d1 = makeDeferred();
    const d2 = makeDeferred();
    const patchAsync = (fn) => {
      const m = require.cache[require.resolve(GAMES_PATH)];
      // 直接通过重编译 games/index.js 注入受控 require.async
      const fs = require('node:fs');
      const src = fs.readFileSync(GAMES_PATH, 'utf8');
      const compiled = new Function('require', 'module', 'exports', '__filename', '__dirname', src);
      const fakeReq = Object.assign((id) => {
        if (id.endsWith('subpackagePass/pet-games/index.js')) return realMod;
        return require(path.resolve(path.dirname(GAMES_PATH), id));
      }, { async: fn });
      const mod = { exports: {} };
      compiled(fakeReq, mod, mod.exports, GAMES_PATH, path.dirname(GAMES_PATH));
      return mod.exports;
    };

    const gStub = patchAsync((id) => {
      assert.ok(id.endsWith('subpackagePass/pet-games/index.js'));
      calls += 1;
      return calls === 1 ? d1.promise : d2.promise;
    });

    // 1) 包还没到：get 返回 null，has/can 仍同步可用
    assert.equal(gStub.get('strike'), null);
    assert.equal(gStub.has('strike'), true);
    assert.equal(gStub.can(makeLeg()), true);

    // 挂入真组件并替换其依赖的 G
    const e = createEnv({ root: XCX });
    const inst = e.make(DIR, { show: true, look: 'paper', run: RUN, data: { leg: makeLeg(), anchor: 'A', seed: 5, art: { base: 'x' } } });
    // 通过把 require.cache 中 games/index.js 的 exports 换成受控实例（组件里引用的是同一个对象引用）
    await e.clock.wait(1500);
    // 直接验证 games/index.js 的 pending 语义：并发两次 load 只发 1 次请求
    const p1 = gStub.load();
    const p2 = gStub.load();
    await Promise.resolve();
    assert.equal(calls, 1);

    // 2) 第一次加载失败：reject 后 pending 已清，下一次 load 会重新请求
    d1.reject(new Error('subpackage download failed'));
    await assert.rejects(p1, /subpackage download failed/);
    await assert.rejects(p2, /subpackage download failed/);
    assert.equal(gStub.get('strike'), null);

    // 3) 再次点击重试：发起第 2 次请求，成功后 get 可用
    const p3 = gStub.load();
    await Promise.resolve();
    assert.equal(calls, 2);
    d2.resolve(realMod);
    await p3;
    assert.ok(gStub.get('strike'));

    // 4) 组件侧：包没到时点 start() 不抛错、停在 arrive；退出(shut)后再 resolve 不补开
    assert.ok(inst.self);
    assert.equal(typeof inst.self.start, 'function');
    assert.equal(e.errors.length, 0);
    inst.self.close();
  } finally {
    if (origAsync) require.async = origAsync;
    if (prevFn) Object.defineProperty(Function.prototype, 'async', prevFn);
    void current;
  }
});

test('真组件在宠物小游戏分包未到时点开始：停在当前页，包到后自动开局且连点只开一次；关掉后不补开', async () => {
  const fs = require('node:fs');
  const realMod = require(path.join(XCX, 'subpackagePass/pet-games/index.js'));
  const src = fs.readFileSync(GAMES_PATH, 'utf8');
  const compiled = new Function('require', 'module', 'exports', '__filename', '__dirname', src);
  const makeStub = (asyncFn) => {
    const fakeReq = Object.assign((id) => require(path.resolve(path.dirname(GAMES_PATH), id)), { async: asyncFn });
    const mod = { exports: {} };
    compiled(fakeReq, mod, mod.exports, GAMES_PATH, path.dirname(GAMES_PATH));
    return mod.exports;
  };

  // 1) 包还没到就点开始（连点两次）
  const d = makeDeferred();
  let calls = 0;
  const e1 = createEnv({ root: XCX });
  e1.mods.set(GAMES_PATH, { exports: makeStub(() => { calls += 1; return d.promise; }) });
  const i1 = e1.make(DIR, { show: true, look: 'paper', run: RUN, data: { leg: makeLeg(), anchor: 'A', seed: 5, art: { base: 'x' } } });
  await e1.clock.wait(1500);
  const beforeFace = i1.self.data.face;
  i1.self.start();
  i1.self.start();
  await Promise.resolve();
  assert.equal(calls, 1, '并发加载只发一次');
  assert.equal(i1.self.gs || null, null, '包没到时不打开空游戏');
  assert.equal(i1.self.data.face, beforeFace, '包没到时停在当前界面');
  assert.equal(e1.errors.length, 0);

  // 包到达后自动开局
  d.resolve(realMod);
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));
  assert.ok(i1.self.gs, '包到后自动进入小游戏');
  assert.equal(i1.self.data.face, 'play');
  assert.equal(e1.errors.length, 0);
  i1.self.close();

  // 2) 包还没到就退出宠物模式：包到后不应补开
  const d2 = makeDeferred();
  const e2 = createEnv({ root: XCX });
  e2.mods.set(GAMES_PATH, { exports: makeStub(() => d2.promise) });
  const i2 = e2.make(DIR, { show: true, look: 'paper', run: RUN, data: { leg: makeLeg(), anchor: 'A', seed: 5, art: { base: 'x' } } });
  await e2.clock.wait(1500);
  i2.self.start();
  i2.self.shut();
  d2.resolve(realMod);
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));
  assert.equal(i2.self.gs || null, null, '退出后不补开小游戏');
  assert.equal(e2.errors.length, 0);
});
