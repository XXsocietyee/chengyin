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

async function enter(stop, way, net) {
  const e = createEnv({ root: ROOT, ...(net && { net }) });
  const stage = e.make('pages/playrun/components/run-stage/index', { look: 'paper', page: way ? { petMode: { way } } : {} });
  const asked = [];
  const reply = server(stop);
  stage.self.start({ send: async (...a) => { asked.push(JSON.stringify(a)); return reply(); }, topicId: 9, sessionId: 9 });
  await e.clock.wait(1500);
  stage.self.tell('pet-open');
  const pet = () => [...stage.kids.values()].find((k) => k.tag === 'run-pet-mode');
  const cls = (name) => pet().find((n) => String(n.at.class || '').split(/\s+/).includes(name));
  const until = async (ok) => { for (let i = 0; i < 60 && !ok(); i += 1) await e.clock.wait(250); return ok(); };
  await until(() => pet());
  const move = (next) => stage.props({ page: next ? { petMode: { way: next } } : {} });
  return { e, stage, pet, cls, until, asked, move };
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

// 没给米数也算到：只管小游戏开不开，不向服务器说到站
const sign = { thing: 'sign', play: 'light' };
const starts = async ({ pet, cls, until, e }) => {
  await e.clock.wait(4000);
  if (!cls('rm__part').length) return false;
  pet().tap(cls('rm__part')[0]);
  return !!(await until(() => cls('rm__quit').length));
};
for (const [name, way, ok] of [
  ['一直没给米数', undefined, true], ['米数是空的', { m: null }, true], ['20 米', { m: 20, m0: 300 }, true],
  ['40 米，罗盘说到了', { m: 40, m0: 300, arrived: true }, true], ['300 米', { m: 300, m0: 300 }, false], ['没米数，页面明说没到', { m: null, arrived: false }, false],
]) {
  test(`到没到：${name}，${ok ? '能开' : '不能开'}小游戏，不发到站`, async () => {
    const w = await enter(sign, way);
    assert.equal(await starts(w), ok);
    w.pet().self.triggerEvent('act', { type: 'pet.play', payload: { stop: 2 } });
    await w.e.clock.wait(1500);
    assert.ok(w.asked.some((a) => /deed/.test(a)), '玩完没记下来');
    assert.deepEqual(w.asked.filter((a) => /arrive|check-?in|submit|"stop"\s*\]/i.test(a)), []);
  });
}

for (const [name, from, to] of [['先没米数，后来量出 300 米', undefined, { m: 300, m0: 300 }], ['15 米抖到 35 米', { m: 15, m0: 300 }, { m: 35, m0: 300 }]]) {
  test(`${name}：到了就不退，关掉再开才重新算`, async () => {
    const w = await enter(sign, from);
    await w.e.clock.wait(4000);
    w.move(to);
    await w.e.clock.wait(1000);
    assert.equal(w.pet().self.data.face, 'arrive');
    assert.ok(await starts(w));
    w.pet().self.quit();
    await w.e.clock.wait(1000);
    w.pet().self.close();
    await w.e.clock.wait(1500);
    w.stage.self.tell('pet-open');
    assert.ok(await w.until(() => w.pet()));
    await w.e.clock.wait(3000);
    assert.equal(w.pet().self.data.face, 'road');
  });
}

// 露出第一样东西、说第一句话的时候，它一定已经看得见；包里那张先顶着，所以网再慢也不用等
const PACKED = /\/still\//;
for (const [name, net, from, to] of [
  ['网上的图要 3 秒', (u) => (PACKED.test(u) || !/pets/.test(u) ? { ms: 20 } : { ms: 3000 }), 0, 400],
  ['网上的图取不到', (u) => (PACKED.test(u) || !/pets/.test(u) ? { ms: 20 } : { ms: 900, fail: true }), 0, 400],
  ['包里那张也没有，网上的要 3 秒', (u) => (PACKED.test(u) ? { ms: 20, fail: true } : /pets/.test(u) ? { ms: 3000 } : { ms: 20 }), 2400, 3600],
  ['一张都取不到', (u) => (/pets|still/.test(u) ? { ms: 900, fail: true } : { ms: 20 }), 300, 6600],
]) {
  test(`${name}：没看见它之前别的不露，之后一起开始`, async () => {
    const w = await enter({ thing: 'gramo', part: 'crank', play: 'turn' }, undefined, net);
    const { self } = w.pet();
    const t0 = w.e.clock.now;
    let first = null;
    let there = null;
    const { tell } = self;
    self.tell = function (n, ...a) {
      if (first == null && (n === 'halo' || n === 'say' || (n === 'things' && a[0].length))) {
        first = w.e.clock.now - t0;
        there = tell.call(this, 'seen');
      }
      return tell.call(this, n, ...a);
    };
    await w.e.clock.wait(10);
    assert.equal(w.cls('rm__top').length, 1, '回故事的那一排不能等');
    await w.e.clock.wait(7600);
    assert.ok(there || first > 5500, '它还没到，别的先露了');
    assert.ok(first >= from && first < to, `第 ${first} 毫秒才开始`);
    assert.ok(await w.until(() => w.cls('rm__held').length || w.cls('rm__part').length), '零件没出来');
    assert.deepEqual(w.e.errors.map((x) => x.stack || x), []);
  });
}
