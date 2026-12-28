'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createEnv } = require('../playrun/pet/lib/host.js');
const { Clock } = require('../playrun/pet/lib/clock.js');
const { CLIP, frameAt } = require('../../pages/playrun/components/run-pet/clips.js');
const { createStore } = require('../../pages/playrun/components/run-pet/store.js');
const { createActor } = require('../../pages/playrun/components/run-pet/actor.js');
const { layout } = require('../../pages/playrun/components/run-pet/bubble.js');
const { createFx, fog } = require('../../pages/playrun/components/run-ground/fx.js');
const { LAND } = require('../../pages/playrun/components/run-ground/themes.js');
const { view } = require('../../pages/playrun/components/run-pet/space.js');

test('L5-007/015/018 缺图时只等待机，切动作最多留两套，减弱动态停在一张（待机用包里站着的那一帧）', () => {
  const ready = new Set();
  const sheets = { ready: key => ready.has(key), failed: () => false,
    keep(names) { assert.ok(names.length <= 2); }, still() { assert.fail(); } };
  const a = createActor({ idleFirst: true, clock: () => 0, sheets });
  a.act('talk');
  assert.equal(a.step().name, null);
  ready.add('idle');
  assert.equal(a.step().name, 'idle');
  ready.add('talk');
  assert.equal(a.step(200).name, 'talk');
  a.act('sleep');
  assert.equal(a.step(220).name, 'idle');
  assert.equal(frameAt('talk', 1599), 23);
  assert.equal(frameAt('talk', 1600), 0);
  for (const name of Object.keys(CLIP)) assert.equal(frameAt(name, 3000, true), name === 'idle' ? 12 : 4);
});

test('L5-016 先取角宠待机与走路，满 1200 毫秒后排齐全部动作', async () => {
  const clock = new Clock(), got = [];
  const store = createStore({
    getFileSystemManager: () => ({}),
    downloadFile({ url, success }) {
      got.push(url.split('/').pop().split('@')[0]);
      success({ statusCode: 404 });
    }
  }, clock.globals());
  store.warm(undefined, 'story');
  await clock.wait(1199);
  assert.deepEqual(got.slice(0, 2), ['idle', 'walk']);
  assert.equal(got.length, 2);
  await clock.wait(500);
  assert.deepEqual(new Set(got), new Set(Object.keys(CLIP)));
});

test('L5-033 角宠缩小时气泡不越界，长句保留余文', () => {
  const text = '字'.repeat(90);
  const b = layout(text, { x: 310, y: 760, tall: 90, W: 375, H: 790, place: 'head', inline: true });
  assert.equal(b.size, 22);
  assert.ok(b.left >= 0 && b.w <= 320 && b.left + b.w <= 375);
  assert.equal(b.text + b.rest, text);
});

test('L5-213/320 后台和暂停不走，恢复后在二十米处到站，不写故事距离', async () => {
  const env = createEnv({ root: path.resolve(__dirname, '../..') });
  const inst = env.make('pages/playrun/components/run-pet-mode/index', {
    show: true, reduced: true, data: { inStory: true, leg: { stop: 1, m: 100, m0: 850 } }
  });
  const pet = inst.self, wait = ms => env.clock.wait(ms);
  try {
    await wait(7000);
    const remaining = pet.leg().m;
    assert.ok(remaining < 100 && remaining > 20);
    inst.page('hide');
    await wait(2000);
    assert.equal(pet.leg().m, remaining);
    inst.page('show');
    pet.freeze(true);
    await wait(2000);
    assert.equal(pet.leg().m, remaining);
    pet.freeze(false);
    await wait(400);
    assert.equal(pet.leg().m, remaining - 2);
    await wait((remaining - 23) * 200);
    assert.equal(pet.data.face, 'road');
    await wait(200);
    assert.equal(pet.leg().m, 20);
    assert.equal(pet.data.face, 'arrive');
    assert.equal(pet.data.data.leg.m, 100);
    assert.equal(pet.data.data.leg.arrived, undefined);
    inst.props({ data: { inStory: true, leg: { stop: 2, m: 850, m0: 850 } } });
    assert.equal(pet.leg().m, 850);
    assert.equal(pet.data.face, 'road');
    assert.deepEqual(env.errors, []);
    assert.deepEqual(env.clock.errors, []);
  } finally { inst.destroy(); }
  assert.equal(pet.k, null);
});

test('L5-307/308/317 积够一步才落印扬尘，雪地留十四秒，远处才发雾', () => {
  const fx = createFx(), q = { X: 0, s: 20 };
  let puffs = 0;
  fx.puff = () => { puffs++; };
  for (let i = 0; i < 7; i++) fx.walked(q, 0, .4, .4, { color: LAND.paper.g1 });
  assert.equal(puffs, 2);
  fx.step(13, LAND.survival);
  assert.ok(fx.live);
  fx.step(1.1, LAND.survival);
  assert.ok(!fx.live);
  assert.equal(fog(70), 0);
  assert.ok(fog(157) > 0);
});

test('L5-318 对话和路上用不同地平线，脚不挡托盘', () => {
  const free = view('free', 390, 844, true), chat = view('chat', 390, 844, true);
  assert.equal(free.hor, 200 + 494 * .2);
  assert.equal(chat.hor, 200 + 494 * .44);
  assert.ok(free.hor + (free.foot - free.hor) * .99 <= 844 - 184 - 34);
  assert.equal(Math.round(free.tall * .99), 232);
  assert.equal(Math.round(view('arrive', 390, 844, true).tall * 1.02), 186);
});

test('L5-025/053 进章五百毫秒贴纸，换站三百五十毫秒刷新，跨章立即摘掉', async () => {
  const root = path.resolve(__dirname, '../..'), env = createEnv({ root });
  const { create } = env.require(path.join(root, 'pages/play/utils/dice-pet.js'));
  const dice = { page: {}, look: 'paper' }, carried = [];
  const data = { dice, nextNode: { nodeId: 1 }, nodes: [], flowCompass: {}, walkPill: {}, chapter: { id: 1 }, chapterGate: {} };
  const actor = { data: {}, carry: v => carried.push(v), act() {}, say() {} };
  const stage = { tell() {}, selectComponent: s => s === '#pet' ? actor : null };
  const kit = { pets: require('../../pages/playrun/components/run-pet/pets.js'), things: { ON: {} }, ink: {}, art: require('../../pages/playrun/skins/assets-manifest.js'), paper: p => p };
  const host = create({ data, setData() {}, _diceStage: stage }, p => Object.assign(dice, p), Promise.resolve(kit));
  const enter = n => host.run({ road: { now: n }, leg: { stop: n, paper: n } });
  try {
    await env.clock.wait(5);
    enter(1);
    host.view({ scene: 'story' });
    await env.clock.wait(499);
    assert.equal(carried.at(-1), '');
    await env.clock.wait(1);
    assert.equal(carried.at(-1), 1);
    data.nextNode = { nodeId: 2 };
    enter(2);
    await env.clock.wait(349);
    assert.equal(carried.at(-1), '');
    await env.clock.wait(1);
    assert.equal(carried.at(-1), 2);
    data.nextNode.chapterId = 2;
    host.locate();
    assert.equal(carried.at(-1), '');
    assert.deepEqual(env.clock.errors, []);
  } finally { host.free(); }
});
