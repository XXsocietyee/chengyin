'use strict';
// 从主题配置里的 petStops 一路走到小游戏画出来：规则 → 服务器的回应 → 真的总控 → 真的宠物模式 → 点零件 → 开玩。
// 哪一环漏接，玩家就只看得到宠物和一块空地。
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const CONTRACT = path.resolve(ROOT, '../contract/dice-run');
const R = require(path.join(CONTRACT, 'rules.js'));
const PLAY = require(path.join(CONTRACT, 'samples.json'))['走故事'];
const { createEnv } = require(path.join(ROOT, 'tests/playrun/pet/lib/host.js'));
const games = require(path.join(ROOT, 'pages/playrun/components/run-pet-mode/games/index.js'));

const ask = { open: '里面好像有人。', items: [{ q: '你是谁', say: '我替人看门的。' }] };
const STOPS = {
  turn: { thing: 'gramo', part: 'crank' }, code: { thing: 'telegraph', part: 'knob' }, strike: { thing: 'clock', part: 'hand' }, catch: { thing: 'rail', part: 'rope', count: 7 },
  hide: { thing: 'portico', part: 'wing' }, toss: { thing: 'mailbox', part: 'stamp', count: 7 }, hop: { word: '剪刀', part: 'coin' }, fit: { thing: 'safe', part: 'key' },
  pose: { thing: 'camera', part: 'lens' }, light: { thing: 'sign' }, watch: { thing: 'tree' }, dice: { word: '灯' }, d20: { thing: 'safe', dc: 8 }, ask: { thing: 'radio', ask },
};

// 只有一站、只配了这一样的一局
const server = (stop) => {
  const r = R.create({ petPaper: 'card', petStops: { 2: stop } }, 8);
  Object.assign(r, { now: 2, done: [1] });
  const { leg } = R.view(r);
  return async () => ({ code: 200, msg: 'ok', data: { ...PLAY, sessionId: 9, deeds: [], leg } });
};

async function enter(stop) {
  const e = createEnv({ root: ROOT });
  const stage = e.make('pages/playrun/components/run-stage/index', { look: 'paper', page: {} });
  stage.self.start({ send: server(stop), topicId: 9, sessionId: 9 });
  await e.clock.wait(1500);
  stage.self.tell('pet-open');
  const pet = () => [...stage.kids.values()].find((k) => k.tag === 'run-pet-mode');
  const cls = (name) => pet().find((n) => String(n.at.class || '').split(/\s+/).includes(name));
  const until = async (ok) => { for (let i = 0; i < 60 && !ok(); i += 1) await e.clock.wait(250); return ok(); };
  await until(() => pet());
  return { e, stage, pet, cls, until };
}

test('要走一遍的就是登记过的全部玩法', () => {
  assert.deepEqual(Object.keys(STOPS).sort(), games.list().sort());
});

for (const [play, stop] of Object.entries(STOPS)) {
  test(`${play}：配在这一站，玩家就玩得到`, async () => {
    const { e, pet, cls, until } = await enter({ ...stop, play });
    assert.ok(pet(), '没进宠物模式');
    if (stop.part) {
      assert.ok(await until(() => cls('rm__held').length), '没刨出零件');
      pet().tap(cls('rm__held')[0]);
    }
    assert.ok(await until(() => cls('rm__part').length), '没有能点的零件');
    assert.ok(cls('rm__ask').length, '到了以后快捷回复没了');

    const drawn = [];
    const { tell } = pet().self;
    pet().self.tell = function (name, list, ...rest) { if (name === 'things') drawn.push(...(list || [])); return tell.call(this, name, list, ...rest); };
    pet().tap(cls('rm__part')[0]);
    assert.ok(await until(() => cls('rm__quit').length && drawn.length), '点了零件，小游戏没画出来');
    assert.equal(pet().self.gs.id, play);
    assert.equal(cls('rm__ask').length, 0, '玩的时候快捷回复没收起来');

    pet().tap(cls('rm__quit')[0]);
    assert.ok(await until(() => cls('rm__ask').length), '玩完快捷回复没回来');
    assert.deepEqual(e.errors.map((x) => x.stack || x), []);
  });
}

test('这一站没配：有宠物、有快捷回复，没有零件', async () => {
  const { e, pet, cls } = await enter(undefined);
  await e.clock.wait(3000);
  assert.ok(pet());
  assert.ok(cls('rm__ask').length);
  assert.equal(cls('rm__part').length, 0);
  assert.deepEqual(e.errors.map((x) => x.stack || x), []);
});
