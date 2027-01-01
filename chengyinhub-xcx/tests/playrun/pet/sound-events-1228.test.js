'use strict';
const test = require('node:test');
const A = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createEnv } = require('./lib/host.js');
const { LEG } = require('./lib/player.js');
const { fake } = require('../sound-q/fake.js');
const { askChoices } = require('../../../pages/playrun/components/panel-items/index.js');
const K = require('../../../subpackagePass/pet-games/_kit.js');
const root = path.resolve(__dirname, '../../..');
const read = file => fs.readFileSync(path.join(root, 'pages/play', file), 'utf8');
const toggle = read('play-tools.wxml').match(/catchtap="(\w+)"[^>]*aria-label="音频"/)[1];
const flip = Function('soundPrefs', 'return ({' + read('index.js').match(/  toggleSound\(\) \{[^]*?\n  \},/)[0] + '})')({ write() {} });

// 走实际绑定和小游戏时钟，最后在微信接口记音头、截止时间和震动档位。
async function open(t, id, muted, extra = {}, seed = id === 'watch' ? 7 : 1) {
  const env = createEnv({ root }), { clock, wx } = env, f = fake(), buzz = [];
  Object.defineProperty(f, 'now', { get: () => clock.now / 1000 });
  wx.createWebAudioContext = f.wx.createWebAudioContext;
  wx.vibrateShort = ({ type }) => buzz.push([type, clock.now]);
  const load = file => env.require(path.join(root, 'pages/playrun', file + '.js'));
  const haptic = load('core/haptic'), audio = load('story/quiz-sound');
  const page = { ...flip, data: { themeBgmOn: true, dice: { look: 'stardust' } },
    setData(p) { Object.assign(this.data, p); }, _syncSoundPrefs() {}, _startThemeBgm() {}, _stopThemeBgm() {}, _stopStationBgm() {} };
  audio.into(page);
  if (muted) page[toggle]();
  const part = LEG('fit').part;
  const run = { sessionId: '1', items: [{ in: 'bag', stop: 1, from: 'part', id: part, name: part, img: part }] };
  const leg = { ...LEG(id || 'fit'), arrived: !!id, got: true, m: 400, m0: 400, ...extra };
  const offer = { session: run.sessionId, stop: leg.stop, items: askChoices(run, [], String) };
  const inst = env.make('pages/playrun/components/run-pet-mode/index', {
    show: true, look: page.data.dice.look, run, data: { leg, offer, seed }
  });
  const stage = file => fs.readFileSync(path.join(root, 'pages/playrun/components/run-stage/index.' + file), 'utf8');
  const handler = stage('wxml').match(/<run-pet-mode [^>]*bind:feel="(\w+)"/)[1];
  const parent = Function('haptic', 'return ({' + stage('js').match(/    onFeel\(e\) \{[^]*?\n    \},/)[0] + '})')(haptic);
  inst.on = (n, detail) => { if (n === 'feel') parent[handler]({ detail, currentTarget: { dataset: { part: 'run-pet-mode' } } }); };
  const s = inst.self, wait = ms => clock.wait(ms);
  const find = (key, value) => inst.find(n => n.at[key] === value)[0];
  const tap = (key, value, twice) => {
    const n = find(key, value);
    A.ok(n, value); A.ok(inst.tap(n)); if (twice) inst.tap(n);
  };
  const btn = twice => tap('bindtap', 'tapBtn', twice);
  const fire = (type, x, y) => A.ok(inst.fire(find('bindtouchstart', 'onDown'), 'touch' + type, { x, y }));
  const notes = () => f.notes().map(n => n.hz);
  t.after(() => { inst.destroy(); haptic.stop(); audio.left(page); A.deepEqual(env.errors, []); });
  await wait(1800);
  if (id) { tap('bindtap', 'tapPart'); A.equal(s.gs.id, id); }
  buzz.length = 0;
  return { s, inst, f, clock, wait, buzz, tap, btn, fire, notes, flip: () => page[toggle](),
    until: async check => A.notEqual(await clock.until(check, 16000), -1, String(check)) };
}

// 原样重放静音的一遍，震动仍服从减弱动态开关。
function check(label, id, run, extra) {
  test('L5-' + label, async t => {
    for (const muted of [false, true]) {
      const e = await open(t, id, muted, extra);
      await run(e, expected => A.deepEqual(e.notes(), muted ? [] : expected), muted);
      if (muted) A.equal(e.f.starts.length, 0);
      // 每一条都切后台：已经安排的尾音收住，时钟往前走也不能补发声音或震动。
      const count = e.f.starts.length, beats = e.buzz.length;
      e.inst.page('hide');
      A.ok(e.f.notes().every(n => n.to <= e.f.now + .011));
      await e.wait(6000);
      A.equal(e.f.starts.length, count);
      A.equal(e.buzz.length, beats);
    }
  });
}
check('588/591/598 抛一次，落地才弹，叼到才响', null, async ({ tap, wait, s, until }, expect) => {
  tap('data-k', 'ball', true);
  expect([620]);
  await until(() => s.bp && s.bp.hold);
  // 星尘的重力下，这一抛有三次碰地。
  await wait(200);
  expect([620, 200, 200, 200, 740]);
});
check('590/589/556 挖到才领，零件两音两震各一次', null, async ({ tap, wait, buzz, clock, s, until }, expect) => {
  await until(() => s.data.held && s.data.held.st);
  const dig = [...Array(7).fill([100, 0]).flat(), 784];
  expect(dig);
  await wait(250); buzz.length = 0;
  const at = clock.now;
  tap('catchtap', 'tapHeld', true);
  await wait(120);
  expect([...dig, 659, 880]);
  A.deepEqual(buzz, [['light', at], ['medium', at + 45]]);
}, { got: false, m: 180 });
check('592 戳头音高，连点不叠', null, async ({ s, fire, wait, notes }, expect, muted) => {
  const poke = k => { const b = s.body(), y = b.top + k * b.h; fire('start', b.x, y); fire('end', b.x, y); };
  poke(.8); poke(.8);
  await wait(350); poke(.2);
  if (!muted) { A.equal(notes().length, 2); A.ok(notes()[0] < notes()[1]); }
});
check('593/595 长按才拎，落地才出木声', null, async ({ s, fire, wait, until }, expect) => {
  const b = s.body(), y = b.top + .4 * b.h;
  fire('start', b.x, y);
  await wait(320); expect([]);
  await wait(40); expect([520]);
  fire('move', b.x, y - 90); fire('end', b.x, y - 90);
  await until(() => !s.air);
  expect([520, 120, 360]);
});
check('594 摸够一段才响', null, async ({ s, fire, wait }, expect) => {
  const b = s.body(), y = b.top + b.h / 2;
  fire('start', b.x, y);
  for (let i = 0; i < 7; i++) { fire('move', b.x + (i % 2 ? 20 : -20), y); await wait(16); }
  fire('end', b.x, y); expect([0]);
});
check('596 点天无声，点地一次', null, async ({ fire }, expect) => {
  for (const y of [60, 600, 600]) { fire('start', 15, y); fire('end', 15, y); }
  expect([440]);
});
check('599 连喂只吃一块，三口在 520/700/880ms', null, async ({ s, tap, wait }, expect) => {
  const n = s.data.snack;
  tap('data-k', 'ck', true);
  await wait(519); expect([]);
  await wait(2); expect([240]);
  await wait(180); expect([240, 200]);
  await wait(180); expect([240, 200, 160]);
  A.equal(s.data.snack, n - 1);
});
check('568/600/615 喊停一次，赢三音，850ms 盖章重震', 'watch', async ({ s, btn, wait, until, buzz }, expect) => {
  btn(); await wait(5000); btn(true);
  await until(() => s.seal);
  const win = [523, 300, 392, 587, 784];
  await wait(810); expect(win); buzz.length = 0;
  await wait(140); expect([...win, 92, 920]);
  A.deepEqual(buzz.map(b => b[0]), ['heavy']);
}, { carry: 'card' });
check('600 提前停只响输，不盖章', 'watch', async ({ btn, wait }, expect) => {
  btn(); await wait(300); btn(true); await wait(2600); expect([523, 220]);
}, { carry: 'card' });
check('601 四垫逐个落地', 'hop', async ({ s, wait }, expect) => {
  s.gs.seq = [0, 1, 2, 3];
  await wait(600); expect([]);
  await wait(2200); expect([262, 330, 392, 523]);
});
check('603 敲击示范', 'code', async ({ s, wait, until }, expect) => {
  await until(() => s.gs.st === 'you');
  await wait(32); expect(s.gs.seq.map(() => 660));
});
check('604/605 偏、滴答、敲中三音', 'strike', async ({ s, wait, until, fire, notes }, expect) => {
  const hit = () => { fire('start', 180, 440); fire('end', 180, 440); };
  hit(); hit(); await wait(48); expect([140]);
  await until(() => s.g.view(s.gs).dial.hot);
  const tick = notes().slice(1);
  hit(); hit(); await wait(48);
  expect([140, ...tick, 196, 392, 587]);
  if (notes().length) A.ok(tick.length && tick.every(v => v === 1200));
});
check('606/602 水砸中和接住不同', 'catch', async ({ s, wait }, expect) => {
  const drop = bad => { s.gs.its = [{ bad, x0: s.gs.pet.x, y: 3, p: 0, v: 7 }]; };
  drop(0); await wait(32);
  expect([K.note(1)]);
  drop(1); await wait(32);
  expect([K.note(1), 130]);
});
check('607 换位每次响，最后停一次', 'hide', async ({ s, until, notes }, expect) => {
  await until(() => s.gs.st === 'pick');
  expect([300, 300, 300, 587]);
});
check('608/609 看镜头前提示，连拍一张', 'pose', async ({ s, until, btn, wait }, expect) => {
  await until(() => s.gs.st === 'yes'); expect([1040]);
  btn(true); await wait(100); A.equal(s.gs.shots, 1); expect([1040, 1500, 300]);
});
check('610/602 对准影子，停够才响', 'fit', async ({ s, fire, wait }, expect) => {
  const C = require('../../../pages/playrun/components/run-pet-mode/cam.js');
  const q = C.px(s.gs.cam, s.gs.gd, s.gs.gx, 0);
  fire('start', q.x, q.y - 46); await wait(300); expect([]);
  await wait(650); fire('end', q.x, q.y - 46); expect([K.note(2)]);
});
check('611/602 投出、投中', 'toss', async ({ fire, wait }, expect) => {
  fire('start', 190, 500); fire('cancel', 190, 350); expect([]);
  fire('start', 190, 500); await wait(90); fire('end', 190, 350);
  await wait(32); expect([520]); await wait(1200); expect([520, K.note(1), 150]);
});
check('602 摇用同一组十六音', 'turn', async ({ fire, wait, s, notes }, expect, muted) => {
  for (let i = 0; i < 80; i++) {
    fire(i ? 'move' : 'start', 190 + 64 * Math.cos(i / 10), 450 + 64 * Math.sin(i / 10));
    await wait(16);
  }
  A.ok(s.gs.n > 0);
  if (!muted) A.equal(notes().length, s.gs.n);
  for (let i = 0; i < 16; i++) A.equal(K.note(i), K.note(i + 16));
});
check('548/612 出示轻震一次，700ms 才回答', 'ask', async ({ s, tap, wait, buzz }, expect) => {
  tap('data-i', 'bag'); await wait(160); buzz.length = 0;
  tap('data-i', s.askList[0].i, true);
  await wait(660); expect([]); A.deepEqual(buzz.map(b => b[0]), ['light']);
  await wait(100); expect([300]);
});
check('613 数完三声回头', 'light', async ({ wait }, expect) => {
  await wait(4800); expect([392, 440, 494, 660]);
});
check('614 比大小，各自落定才响', 'dice', async ({ s, btn, until, notes }, expect, muted) => {
  btn(true); expect([]);
  await until(() => s.gs.me + s.gs.him > 0);
  if (!muted) {
    A.ok(notes().includes(170));
    A.deepEqual(notes().filter(n => n !== 170), [440, s.gs.me ? 700 : 200]);
  }
});
for (const dc of [2, 20]) check('597/616 落地后判定 ' + dc, 'd20', async ({ btn, wait }, expect) => {
  btn(true); await wait(1500); expect([]);
  await wait(450); expect([170, dc === 2 ? 700 : 200]);
}, { dc });
for (const action of ['hide', 'mute']) test('L5-588–616 正响时停止 ' + action, async t => {
  const { f, inst, flip, btn, wait, notes } = await open(t, 'pose', false);
  await wait(200); btn(true);
  A.deepEqual(notes(), [1500, 300]);
  if (action === 'hide') inst.page('hide'); else flip();
  A.ok(f.notes().every(n => n.to <= f.now + .011));
  await wait(6000); A.deepEqual(notes(), [1500, 300]);
  if (action === 'hide') inst.page('show'); else flip();
  await wait(8000); A.ok(notes().length > 2);
});

test('L5-556 切后台撤销第二下，回来不补震', async t => {
  const { inst, s, buzz, tap, wait, until } = await open(t, null, false, { got: false, m: 180 });
  await until(() => s.data.held && s.data.held.st);
  await wait(250); buzz.length = 0;
  tap('catchtap', 'tapHeld');
  inst.page('hide'); await wait(500);
  inst.page('show'); await wait(100);
  A.deepEqual(buzz.map(b => b[0]), ['light']);
});
test('L5-609 切后台后到达的快门事件不能发声或震动', async t => {
  const { inst, btn, wait, notes, buzz } = await open(t, 'pose', false);
  await wait(200); inst.page('hide'); buzz.length = 0;
  btn(true); await wait(1500);
  A.deepEqual(notes(), []); A.deepEqual(buzz, []);
});
