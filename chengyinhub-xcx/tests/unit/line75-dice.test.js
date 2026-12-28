'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { fakeClock } = require('../../pages/playrun/components/run-open/test/kit/clock.js');
const { createDuel } = require('../../pages/playrun/components/run-open/test/kit/duel.js');
const { createOpen } = require('../../pages/playrun/components/run-open/engine/flow.js');
const { createFlow } = require('../../pages/playrun/components/run-duel/engine/flow.js');
const { createServer, CASES } = require('../../pages/playrun/components/run-duel/demo.js');
const { createPoints } = require('../../pages/playrun/components/run-points/engine/flow.js');
const { run } = require('../../pages/playrun/components/run-points/demo.js');
const { job } = require('../../pages/playrun/components/run-ball/engine/fields.js');
const { layout } = require('../../pages/playrun/components/run-ball/engine/layout.js');
const { createGame } = require('../../pages/playrun/components/run-ball/engine/game.js');
const { RUN } = require('../../pages/playrun/components/run-ball/demo.js');

test('L1-065 两行之间也按每字 42 毫秒，出手只退一次', () => {
  const f = createOpen({ clock: fakeClock(), io: { ui() {}, cue() {} } });
  f.update({ show: true, run: createServer(CASES['first-lose']).state(), data: { step: 'lead' } });
  assert.equal(f.ui.leadSize, 34);
  assert.deepEqual(f.ui.lead.map(l => l.chars.map(c => c.t).join('')), ['跟我摇骰子', '决定你的点数']);
  f.ui.lead.flatMap(l => l.chars).forEach((c, i) => assert.equal(c.ms, 450 + 42 * i));
  f.update({ data: { step: 'roll' } });
  assert.equal(f.ui.bye, true);
  f.stop();
});

function duel(kind, custom) {
  const server = createServer(CASES[kind === 'first' ? 'first-lose' : 'end-win']);
  const state = server.state(), lines = [], actions = [];
  let time = 0, reply, land;
  if (custom) state.say.start = custom;
  const f = createFlow({ kind, intro: kind === 'first', now: () => time, emit(who, what, value) {
    if (what === 'say' && value) lines.push(value);
    if (who === 'act') { actions.push(what); reply = server.act(what, value); }
    if (who === 'die' && what === 'land') land = true;
  } });
  f.open(state);
  for (; time < 6000; time += 16) {
    f.tick();
    if (f.st === 'wait' && !actions.length) { f.cast([0, -1]); f.cast([0, -1]); }
    if (reply) { f.receive(reply); f.receive(reply); reply = null; }
    if (land) { land = false; f.settled(); }
  }
  f.free();
  return { lines, actions, state };
}

test('L1-066/072/116 开局说门槛，输了只说一次，作者的话优先，结尾陪掷', () => {
  const first = duel('first');
  assert.equal(first.lines[0], first.state.say.start);
  assert.equal(first.lines.filter(x => x === '先不给，路上再问我。').length, 1);
  assert.deepEqual(first.actions, ['start']);
  const own = first.state.say.lead;
  assert.equal(duel('first', own).lines[0], own);
  assert.equal(duel('end').lines[0], '最后一次，我陪你掷。');
});

test('L1-076/078/079/080/081 逐格落下，拨动守恒，锁定后不能改', () => {
  const clock = fakeClock(), events = [], actions = [];
  const f = createPoints({ clock, io: { ui() {}, paint() {}, cue: (w, a, args) => events.push([a, ...args]),
    act: t => actions.push(t), feel() {} } });
  f.update({ show: true, run: run({ n: 14 }), geo: createDuel({ W: 390, H: 844, n: 14 }).geo() });
  const active = () => f.dust.grains.filter(q => q.g);
  assert.equal(f.ui.size, 44);
  clock.run(48);
  assert.equal(active().length, 0);
  clock.run(32);
  assert.ok(active().length > 0);
  clock.run(288);
  assert.equal(f.ui.cols.reduce((a, q) => a + q.n, 0), 0);
  clock.run(64);
  assert.equal(f.ui.cols.reduce((a, q) => a + q.n, 0), 1);
  clock.run(480);
  assert.ok(active().length > 0);
  assert.ok(!events.some(e => e[0] === 'smash'));
  clock.run(600);
  assert.deepEqual(events.filter(e => e[0] === 'smash'), [['smash', { dim: true }]]);
  assert.equal(f.dust.grains.length, 0);
  for (const j of [0, 1]) {
    const knob = f.ui.knobs[j];
    assert.ok(knob.l && knob.r);
    f.adjust(j, knob.value - 1);
    assert.equal(f.ui.knobs[j].value, knob.value - 1);
    assert.equal(f.value.hp + f.value.sta + f.value.luck, 14);
  }
  assert.ok(events.some(e => e[0] === 'preview' && e[1] === f.value.luck));
  const before = { ...f.value };
  f.go(); f.go(); f.adjust(1, 0);
  assert.deepEqual(f.value, before);
  assert.equal(actions.filter(t => t === 'points').length, 1);
  f.stop();
});

test('L2-037/052/H12 顶栏容量、飞行目标和回执分开，感应正常时点按无效', () => {
  for (const [w, h] of [[320, 568], [390, 844], [430, 932]]) {
    const hp = layout(w, h, 2, job(RUN.hp)), sta = layout(w, h, 2, job(RUN.sta));
    assert.ok(hp.rows[0].size > sta.rows[0].size);
    for (const l of [hp, sta]) {
      const row = l.rows[0];
      assert.equal(row.cells.length, row.max);
      assert.ok(row.left >= 0 && row.left + row.w <= w);
      assert.equal(l.slots[0].x, (row.left + row.size / 2) / l.k);
    }
  }
  const task = job(RUN.hp), events = [];
  const g = createGame({ job: task, lay: layout(390, 844, 2, task), kept: 1, seed: 1, emit: k => events.push(k) });
  assert.equal(task.need, 60);
  g.tap();
  assert.equal(g.tapping, false);
  g.giveUp(true); g.tap();
  assert.equal(g.tapping, true);
  for (let i = 0; i < 300 && g.phase === 'play'; i++) g.tick(16);
  assert.equal(g.phase, 'fly');
  for (let i = 0; i < 9; i++) g.tick(50);
  assert.equal(g.phase, 'fly');
  g.tick(10);
  assert.equal(g.phase, 'wait');
  assert.equal(events.includes('have'), false);
});
