'use strict';
const test = require('node:test');
const A = require('node:assert/strict');
const path = require('node:path');
const { createEnv } = require('./lib/host.js');
const { LEG } = require('./lib/player.js');
const { fake } = require('../sound-q/fake.js');
const { askChoices } = require('../../../pages/playrun/components/panel-items/index.js');
const { createSound } = require('../../../pages/playrun/core/sound.js');
const G = require('../../../pages/playrun/components/run-pet-mode/games/index.js');
const C = require('../../../pages/playrun/components/run-pet-mode/cam.js');
const root = path.resolve(__dirname, '../../..');
test.before(() => G.load());

// 只记录事件和假时钟，挂真实组件，不接设备。
async function open(t, play, extra = {}, run = {}) {
  const env = createEnv({ root });
  const calls = [];
  env.require(path.join(root, 'pages/playrun/core/sound.js')).play = (name, f) => calls.push(f ? f.hz : name);
  const leg = { ...LEG(play), arrived: true, got: true, ...extra };
  const offer = { session: run.sessionId, stop: leg.stop, items: askChoices(run, [], String) };
  const inst = env.make('pages/playrun/components/run-pet-mode/index', {
    show: true, look: 'paper', run, data: { leg, offer, seed: 1 }
  });
  const s = inst.self, wait = ms => env.clock.wait(ms);
  t.after(() => { s.back(); A.deepEqual(env.errors, []); A.equal(env.clock.count(), 0); });
  await wait(1800);
  inst.tap(inst.find(n => n.at.bindtap === 'tapPart')[0]);
  A.equal(s.gs.id, play);
  return { s, inst, calls, wait };
}

test('L5-588–616 四种外观共用静音、限幅，多音同帧不丢', () => {
  for (const look of ['stardust', 'paper', 'survival', 'cyber']) {
    const f = fake(), audio = createSound({ wx: f.wx });
    let on = false;
    audio.join({ on: () => on, soft: () => false, look: () => look });
    A.equal(audio.play('stamp'), false);
    A.equal(f.made, 0);
    on = true;
    for (const hz of [196, 392, 587]) A.ok(audio.play('petTone', { hz, long: .3, loud: .1 }));
    A.deepEqual(f.notes().map(n => n.hz), [196, 392, 587]);
    for (const [name, expected] of Object.entries({
      takePart: [659, 880], found: [784], lift: [520], ground: [440], dieFloor: [170],
      ballFloor: [200], petLoss: [220], rub: [0]
    })) {
      f.now += 1;
      A.ok(audio.play(name));
      A.deepEqual(f.notes().filter(n => n.at > f.now).map(n => n.hz), expected);
    }
    for (const name of ['throwBall', 'catchBall', 'land', 'dig', 'petWin', 'stamp']) A.ok(audio.play(name));
    A.ok(f.most() <= 4);
    audio.mute(true);
    A.equal(audio.play('petTone', { hz: 300, long: .1, loud: .1 }), false);
    A.ok(f.notes().every(n => n.to <= f.now + .011));
    audio.free();
  }
});

test('L5-488 左右箭头在首次触摸消失', async t => {
  const { s, wait } = await open(t, 'fit');
  await wait(180);
  A.equal(s.data.hint.kind, 'side');
  A.equal(s.data.cueOn, true);
  s.onDown({ touches: [{ x: 150, y: 300 }] });
  A.equal(s.data.hint, null);
  await wait(5100);
  A.equal(s.data.hint, null);
});

test('L5-482/608/609 快门连点、重绘都只出一次双响', async t => {
  const { s, calls, wait } = await open(t, 'pose');
  await wait(200);
  s.tapBtn(); s.tapBtn(); s.draw(0);
  A.deepEqual(calls, [1500, 300]);
  A.equal(s.gs.shots, 1);
});

test('L5-446/452/568/600 盖章后才出现操作，回到故事只发一次', async t => {
  const { s, inst, calls, wait } = await open(t, 'watch', { carry: 'card' });
  s.tapBtn();
  await wait(s.gs.goal * 1000);
  s.tapBtn();
  for (let i = 0; i < 100 && s.gs; i++) await wait(32);
  A.ok(s.seal);
  await wait(800);
  A.equal(s.data.end, null);
  A.ok(!calls.includes('stamp'));
  await wait(60);
  A.equal(s.data.end, null);
  A.deepEqual(calls.slice(-2), ['petWin', 'stamp']);
  A.ok(inst.events.some(e => e.n === 'feel' && e.d.name === 'win'));
  await wait(160);
  A.equal(s.data.end.win, true);
  const back = inst.find(n => n.at.bindtap === 'tapClose')[0];
  inst.tap(back); inst.tap(back);
  A.deepEqual(inst.events.filter(e => e.n === 'done').map(e => e.d.quiz), [true]);
});

test('L5-538/540/548/612 先选追问也保留第 700 毫秒的回话，重选能看见上次选择', async t => {
  const id = LEG('fit').part;
  const { s, inst, wait, calls } = await open(t, 'ask', {}, {
    sessionId: '1', items: [{ in: 'bag', stop: 1, from: 'part', id, name: id, img: id }]
  });
  const choose = i => inst.tap(inst.find(n => n.at.bindtap === 'tapOption' && n.at['data-i'] === i)[0]);
  const show = () => { choose('bag'); choose(s.askList[0].i); };
  show();
  const q = s.askList[0];
  A.equal(s.data.log.at(-1).img, id);
  await wait(500);
  choose(1);
  await wait(170);
  A.ok(!s.data.log.some(l => l.t === q.say));
  await wait(60);
  A.equal(s.data.log.at(-1).t, q.say);
  await wait(280);
  A.equal(s.data.log.at(-1).t, q.back[1].say);
  A.deepEqual(calls, [300, 300]);
  show();
  await wait(750);
  A.equal(s.data.options[1].picked, true);
  A.equal(inst.events.filter(e => e.n === 'act').length, 0);
});

test('L5-497/601 三档跳跃节拍按起跳到起跳计，垫子各有音高', () => {
  const g = G.get('hop');
  for (const [lv, beat] of [420, 340, 270].entries()) {
    let s = g.start({ leg: LEG('hop'), lv });
    A.equal(s.seq.length, 1);
    A.equal(s.need, [4, 5, 7][lv]);
    s.seq = [0, 1, 2, 3];
    const times = [];
    for (let i = 0; i < 3200; i++) {
      s = g.step(s, 1);
      if (s.fly && s.t === s.fly.t0) times.push(s.t);
    }
    A.deepEqual(times.map(t => t - times[0]), [0, beat, 2 * beat, 3 * beat]);
    A.deepEqual(s.fx.filter(f => f.k === 'tone').map(f => f.hz), [262, 330, 392, 523]);
  }
});

test('L5-528 无转轴时示范居中，画圈只带动宠物和进度', () => {
  const g = G.get('turn');
  let s = g.start({ leg: LEG('fit') });
  const v = g.view(s), b = C.box(s.cam, v.things[0]), h = C.box(s.cam, v.hint.at[0]);
  A.ok(Math.abs(h.x - b.x) + Math.abs(h.y - b.top - b.h / 2) < .01);
  for (let i = 0; i < 80; i++) {
    s = g.input(s, { type: i ? 'move' : 'down', x: h.x + 64 * Math.cos(i / 10), y: h.y + 64 * Math.sin(i / 10) });
    s = g.step(s, 16);
  }
  A.deepEqual(g.view(s).things, v.things);
  A.ok(g.view(s).bar > 0 && s.fx.some(f => f.k === 'hop'));
});

test('L5-522/616 各档与自定门槛，实骰按 1.7 秒停在指定面', async () => {
  const { createDie } = require('../../../pages/playrun/components/run-pet-mode/die.js');
  const { canvas, clock } = require('../../../pages/playrun/components/run-die/test/fake.js');
  const { shown, flush } = require('../../../pages/playrun/components/run-die/test/help.js');
  const g = G.get('d20');
  for (const [lv, need] of [8, 11, 14].entries()) {
    const state = g.start({ lv, leg: LEG('d20') });
    A.equal(state.need, need);
    const D = createDie({ canvas: canvas(), W: 390, H: 844, dpr: 2, hor: state.cam.hor, look: 'paper',
      clock: clock(), canvas2d: () => null, random: () => .32 });
    try {
      A.ok(D.put(g.view(state).die));
      A.ok(D.high > 0);
      for (const n of [need - 1, need]) {
        const rolling = D.roll(n);
        for (let i = 0; i < 101; i++) D.scene.tick(1000 / 60);
        await flush();
        A.ok(D.rolling);
        D.scene.tick(1000 / 60);
        await flush();
        A.ok(!D.rolling);
        A.ok(await rolling);
        A.equal(shown(D.look().body, D.scene.view).num, n);
      }
    } finally { D.free(); }
  }
  for (const dc of [2, 20]) {
    const s = g.input(g.start({ leg: { ...LEG('d20'), dc }, seed: 1 }), { type: 'btn' });
    const done = g.step(g.input(s, { type: 'land' }), 1600);
    A.equal(s.need, dc);
    A.equal(done.over.win, s.die.n >= dc);
    A.deepEqual(done.fx.filter(f => f.k === 'tone').map(f => f.hz), [done.over.win ? 700 : 200]);
  }
});

test('L5-542 还有未展示的物品才提醒一次，失效就撤销', async t => {
  const q = LEG('ask').ask.items[0], id = LEG('fit').part;
  for (const expired of [true, false]) {
    const { s, inst, wait } = await open(t, 'ask', { ask: { items: [{ q: q.q, say: q.say }] } }, {
      sessionId: '1', items: [{ in: 'bag', stop: 1, from: 'part', id, name: id }]
    });
    inst.tap(inst.find(n => n.at.bindtap === 'tapOption')[0]);
    await wait(500);
    if (expired) inst.props({ run: { sessionId: '1', items: [] } });
    await wait(8500);
    A.equal(s.data.log.length, expired ? 2 : 3);
    if (!expired) A.match(s.data.log.at(-1).t, /给我看/);
    s.back();
  }
});

test('L5-439/449/614 两排独立计分，路上和结尾只算三站', async t => {
  const { bonus } = require('../../../../contract/dice-run/rules.js');
  for (const at of ['mid', 'end']) {
    const deeds = [1, 2, 3, 4, 5];
    A.deepEqual(bonus(at, { deeds, hp: 0 }), deeds.slice(-3).map(stop => ({ k: 'deed', stop, n: 1 })));
  }
  const { s, inst, calls, wait } = await open(t, 'dice');
  A.equal(inst.find(n => String(n.at.class).split(' ').includes('rm__dots')).length, 2);
  s.tapBtn();
  for (let i = 0; i < 120 && !s.data.prog.on && !s.data.prog.him; i++) await wait(100);
  A.equal(s.data.prog.on + s.data.prog.him, 1);
  A.ok(calls.includes(440) && calls.includes(s.data.prog.on ? 700 : 200));
  A.ok(calls.includes('dieFloor'));
});

test('L5-522/597 中途退出再掷，前一局的落地不能让新骰子提前停', async t => {
  const { s, calls, wait } = await open(t, 'd20');
  s.tapBtn();
  await wait(600);
  s.quit(); s.start();
  await wait(50);
  s.tapBtn();
  await wait(1200);
  A.equal(s.gs.st, 'roll');
  await wait(550);
  A.equal(s.gs.st, 'show');
  A.equal(calls.filter(k => k === 'dieFloor').length, 1);
});

test('L5-592/599 点得高音也高，三口按顺序下降', async t => {
  const { s, calls, wait } = await open(t, 'fit');
  s.quit();
  const b = s.body();
  s.poke({ x: b.x, y: b.top + b.h * .8 });
  s.poke({ x: b.x, y: b.top + b.h * .2 });
  A.ok(calls[0] < calls[1]);
  s.eat();
  await wait(940);
  A.deepEqual(calls.slice(-3), [240, 200, 160]);
});

test('L5-603–607/611/613 各玩法按自己的动作排音', () => {
  const tones = s => s.fx.filter(f => f.k === 'tone').map(f => f.hz);
  const play = (id, ms, events = []) => {
    const g = G.get(id);
    let s = g.start({ leg: LEG(id), seed: 4 });
    for (const e of events) s = g.input(s, e);
    return g.step(s, ms);
  };
  const down = { type: 'down', x: 180, y: 480, t: 0 };
  A.ok(tones(play('code', 1800)).includes(660));
  A.ok(tones(play('strike', 1000)).includes(1200));
  A.deepEqual(tones(play('strike', 1, [down])), [140]);
  const bell = G.get('strike');
  let s = play('strike', 0);
  while (s.t < 3000 && !bell.view(s).dial.hot) s = bell.step(s, 16);
  A.deepEqual(tones(bell.input(s, down)).slice(-3), [196, 392, 587]);
  A.ok(tones(play('toss', 10, [down, { ...down, type: 'up', y: 330, t: 90 }])).includes(520));
  A.deepEqual(tones(play('light', 6000)).slice(0, 4), [392, 440, 494, 660]);
  const hide = tones(play('hide', 18000));
  A.ok(hide.includes(300) && hide.includes(587));
  const wet = G.get('catch'), c = play('catch', 0);
  c.its = [{ bad: 1, x0: c.pet.x, y: 3, p: 0, v: 7 }];
  A.deepEqual(tones(wet.step(c, 16)), [130]);
});
