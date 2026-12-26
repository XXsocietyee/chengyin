'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { rig, canvas } = require('./rig.js'), { createServer } = require('../demo.js');
const { withCanvas } = require('../parts.js'), stage = require('../../run-stage/engine/flow.js');

function opening(t, { n = 13, clue = true, elapsed, slow, gl = false } = {}) {
  const server = createServer({ kind: 'first', dice: [n], clueText: '合成物件' });
  const jobs = [], images = [], hands = [];
  let film, at, notify, now = () => 0;
  if (slow) {
    const { paper } = require('../../run-die-film/test/help.js');
    const { createPick } = require('../../run-die-film/engine/pick.js');
    film = {
      pick: createPick({ store: { get: () => 'film:none', set() {} } }),
      manifest: require('../../run-die-film/test/sheets.js').manifest('paper', 'default'), base: '',
      canvas: () => paper({ net: () => ({ late: 3000 }) }, jobs, () => now(), images),
      canvas2d: require('../../run-win/test/flat/help.js').paper().make
    };
  }
  const x = rig({
    kind: 'first', look: 'paper', run: server.state(), gl, film, canvas: film && film.canvas(),
    net(type, p) {
      const run = server.act(type, p);
      if (!clue) run.clue = null;
      return { run };
    },
    playWin(q) {
      at = q.at;
      notify = q.onHand;
      // 只推进假钟，保留真实的 playWin、首帧 update 和后续帧。
      if (elapsed != null) {
        const lag = at + elapsed - now();
        x.base.now = () => now() + lag;
      }
      return withCanvas(q.canvas2d).playWin(q);
    }
  });
  now = x.base.now;
  t.after(() => x.free());
  const hand = x.s.flow.handoff;
  x.s.flow.handoff = () => { hands.push(x.clock.now() - at); hand(); };
  async function firstFrame(beforeFlush) {
    await x.until('wait');
    x.s.flow.cast();
    assert.equal(await x.until('sum'), 'sum');
    for (let i = 0; i < 20 && !x.wins.length; i++) x.base.adv(16);
    assert.equal(x.wins.length, 1);
    assert.ok(x.view.big);
    assert.equal(x.done.length, 0);
    assert.deepEqual(hands, []);
    if (beforeFlush) beforeFlush();
  }
  async function finishFilm() {
    assert.ok(x.s.scene.film && images.length && jobs.length);
    for (let ms = 0; ms < 4000; ms += 16) {
      while (jobs.length && jobs[0][0] <= now()) jobs.shift()[1]();
      await x.go(16);
    }
  }
  return { x, hands, firstFrame, notify: () => notify(), finishFilm };
}

for (const elapsed of [2085, 2086, undefined]) test('开局交接一次 ' + (elapsed == null ? '正常帧' : elapsed + ' ms'), async t => {
  const { x, hands, firstFrame, notify } = opening(t, { elapsed });
  await firstFrame();
  assert.deepEqual(hands, elapsed === 2086 ? [2086] : []);
  if (elapsed === 2085) {
    x.base.adv(16);
    assert.deepEqual(hands, [2101]);
  }
  if (elapsed != null) notify();
  await x.go(4000);
  assert.equal(hands.length, 1);
  assert.equal(x.done.length, 1);
  assert.equal(x.sent.length, 1);
});

for (const elapsed of [undefined, 3012]) test('图晚三秒，开局' + (elapsed ? '首帧交接' : '后续交接'), async t => {
  const { x, hands, firstFrame, finishFilm } = opening(t, { slow: true, elapsed });
  await firstFrame();
  await finishFilm();
  assert.equal(hands.length, 1);
  assert.equal(x.done.length, 1);
});

for (const n of [13, 4]) test('无物或掷输不交接 ' + n, async t => {
  const { x, hands, firstFrame } = opening(t, { elapsed: 3012, n, clue: false });
  await firstFrame();
  await x.go(4000);
  assert.equal(hands.length, 0);
  assert.equal(x.done.length, 1);
  assert.equal(x.done[0][1].ok, n === 13);
});

for (const action of ['back', 'free', 'dress']) test('待交接时失效 ' + action, async t => {
  const { x, hands, firstFrame } = opening(t, { elapsed: 3012, gl: true });
  await firstFrame(() => {
    if (action === 'dress') {
      const scene = x.s.scene;
      x.s.dress('stardust', 'default', canvas());
      assert.notEqual(x.s.scene, scene);
    } else x.s[action]();
  });
  await x.flush();
  assert.equal(hands.length, 0);
  if (action !== 'dress') assert.equal(x.done.length, 0);
});

test('开局结果已定但组件没有报完，20 秒后仍能继续', () => {
  const v = createServer({ kind: 'first', dice: [13], clueText: '合成物件' });
  const run = () => ({ ...v.state(), zero: [], road: { now: 1, done: [] } });
  const start = stage.next(stage.create({}), { type: 'run', run: run() });
  v.act('start');
  const got = stage.next(start.state, { type: 'run', run: run() });
  const timer = got.view.timers.find(j => j.part === 'run-duel' && j.do === 'stuck');
  assert.equal(timer.ms, 20000);
  const fall = stage.next(got.state, { type: 'tick', key: timer.key });
  assert.equal(fall.view.still.btn, '继续');
  const next = stage.next(fall.state, { type: 'press', on: 'still', do: fall.view.still.do });
  assert.equal(next.state.step, 'after');
  assert.equal(next.ask, null);
});
