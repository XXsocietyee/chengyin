'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createEnv } = require('../playrun/pet/lib/host.js');
const root = path.resolve(__dirname, '../..');
const components = 'pages/playrun/components/';
const ids = Object.keys(require('../../pages/playrun/components/run-pet/pets.js').PETS);
function host(net) {
  const env = createEnv({ root, net, size: { w: 390, h: 844 } });
  env.require(path.join(root, 'pages/playrun/core/sound.js')).play = () => {};
  return env;
}
const mode = (env, pet) => env.make(components + 'run-pet-mode/index', {
  show: true, look: 'stardust', pet, data: { inStory: true, leg: { stop: 1, m: 100, m0: 100 } }
});
const get = (inst, key, value) => inst.find(n => n.at[key] === value)[0];

test('88 星尘动作图未到，托盘能用、问话可切换，未开远端聊天只在本地回应', async t => {
  const env = host(url => /still/.test(url) ? { ms: 10 } : { never: true });
  const inst = mode(env, 'peng'), pet = inst.self;
  t.after(() => inst.destroy());
  await env.clock.wait(80);
  assert.equal(pet.data.face, 'road');
  assert.equal(pet.selectComponent('#pet')._s.st.name, 'still');
  const input = () => inst.find(n => n.tag === 'input')[0];
  assert.equal(input().at.focus, false);
  assert.match(input().at.style, /background-color:#[\da-f]{6};color:#[\da-f]{6}/i);
  inst.tap(get(inst, 'catchtap', 'quickAsk'));
  assert.ok(!input());
  inst.tap(get(inst, 'data-id', 'chat'));
  assert.equal(input().at.focus, true);
  pet.chatInput({ detail: { value: '？' } });
  inst.tap(get(inst, 'catchtap', 'chatSend'));
  assert.equal(pet.data.typing, false);
  await env.clock.wait(800);
  assert.equal(inst.events.some(e => e.d.type === 'pet.chat'), false);
  assert.ok(pet.selectComponent('#pet').data.line);
  inst.fire(input(), 'focus');
  assert.equal(pet.data.typing, true);
  inst.tap(get(inst, 'catchtap', 'chatFold'));
  const before = pet.data.snack;
  inst.tap(get(inst, 'data-k', 'ck'));
  assert.equal(pet.data.snack, before - 1);
  await env.clock.wait(1200);
  inst.tap(get(inst, 'data-k', 'ball'));
  assert.equal(pet.data.ballOut, true);
  assert.deepEqual(env.errors, []);
});

test('88 五只在地面与托盘间，星尘地面由透明渐入', async () => {
  assert.equal(ids.length, 5);
  for (const id of ids) {
    const env = host(), inst = mode(env, id);
    try {
      await env.clock.wait(250);
      const pet = inst.self, ground = pet.selectComponent('#pet'), stops = [];
      assert.equal(ground.data.pet, id);
      const ctx = ground._ctx;
      Object.defineProperty(ctx, 'createLinearGradient', { value() {
        const colors = [];
        stops.push(colors);
        return { addColorStop: (at, color) => colors.push([at, color]) };
      } });
      await env.clock.wait(800);
      const box = pet.body();
      assert.ok(ground._s.st.name && ground._s.st.name !== 'still');
      assert.ok(box.top > 0 && box.top + box.h < 674);
      assert.ok(stops.some(a => a.length === 4 && /,0\)$/.test(a[0][1]) && /,1\)$/.test(a[3][1])));
      assert.deepEqual(env.errors, []);
    } finally { inst.destroy(); }
  }
});

test('L5-201/208/298 真实入口，左上确认，右上回到朗读行，路上提醒 2800 毫秒', async t => {
  const env = host(), load = file => env.require(path.join(root, file));
  const stage = env.make(components + 'run-stage/index', { look: 'stardust' });
  const run = require('../../../contract/dice-run/samples.json')['走故事'];
  const dice = { page: {}, look: 'stardust', pal: 'default', on: true };
  const data = { dice, chapter: { id: 1 }, chapterParas: [{ i: 1 }, { i: 2, voiceKey: 'k' }], chapterGate: {},
    chrome: { contentTop: 103 }, walkPill: {}, nodes: [], flowCompass: {} };
  const moves = [], page = { ...load('pages/play/utils/dice-run.js').methods(), data,
    _diceStage: stage.self, _storyNarration: { held: () => 'k', playing: () => false },
    _skyLineIds: () => ['chapter-block-1', 'chapter-block-2'],
    setData(p) { Object.assign(data, p); },
    createSelectorQuery() {
      const box = { top: 40, height: 800, scrollHeight: 2400, scrollTop: 200, node: { scrollTo: o => moves.push(o) } };
      const lines = [{ id: 'chapter-block-1', top: 190, bottom: 260 }, { id: 'chapter-block-2', top: 500, bottom: 610 }];
      return { select() { return this; }, selectAll() { this.all = true; return this; },
        fields() { return this; }, boundingClientRect() { return this; },
        exec(cb) { cb(this.all ? [box, lines] : [box, ...lines]); } };
    }
  };
  const kit = { pets: load(components + 'run-pet/pets.js'), ink: load(components + 'run-pet-mode/ink.js'),
    art: load('pages/playrun/skins/assets-manifest.js'), things: { ON: {} }, paper: () => '' };
  const pet = page._dicePet = load('pages/play/utils/dice-pet.js').create(page, p => {
    Object.assign(dice, p);
    if (p.page) stage.props({ page: p.page });
  }, Promise.resolve(kit));
  t.after(() => { pet.free(); stage.destroy(); });
  stage.on = (name, q) => {
    if (name === 'view') pet.view(q);
    if (name === 'run') pet.run(q.run);
    if (name === 'page') pet.page(q.type, q.payload);
  };
  stage.self.start({ send: async () => ({ code: 200, data: { ...run, deeds: [], sessionId: 1, canRoll: 'mid' } }), topicId: 1, sessionId: 1 });
  await env.clock.wait(1500);
  const durations = [], corner = stage.self.selectComponent('#pet');
  corner.say = (line, o) => durations.push(o.ms);
  stage.self.tell('mid-seen');
  assert.deepEqual(durations, [2800]);
  const tap = action => page.onDicePet({ currentTarget: { dataset: { do: action } } });
  tap('open');
  await env.clock.wait(100);
  const mode = stage.self.selectComponent('#run-pet-mode');
  assert.equal(stage.self._s.scene, 'pet');
  assert.equal(mode.data.data.inStory, true);
  assert.equal(mode.data.top, 167);
  assert.ok(dice.bar);
  assert.match(dice.fade, /opacity:1/);
  page.openLeaveConfirm();
  assert.equal(data['leavePop.show'], true);
  assert.equal(stage.self._s.scene, 'pet');
  mode.chatOpen();
  tap('close');
  await env.clock.wait(449);
  assert.equal(stage.self._s.scene, 'pet');
  await env.clock.wait(100);
  assert.equal(stage.self._s.scene, 'story');
  assert.deepEqual(moves.map(m => m.top), [200 + 500 - 844 * .38]);
  tap('open');
  await env.clock.wait(20);
  tap('close');
  await env.clock.wait(60);
  assert.match(dice.fade, /opacity:0/);
  page._skyLineIds = () => [];
  await env.clock.wait(450);
  assert.deepEqual(moves.map(m => m.top), [200 + 500 - 844 * .38, 200 + 500 - 844 * .38]);
  assert.equal(stage.self._s.scene, 'story');
  assert.deepEqual(env.errors, []);
});
