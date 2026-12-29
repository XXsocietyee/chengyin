'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { rig } = require('../../pages/playrun/components/run-duel/test/rig');
const { sim } = require('../../pages/playrun/components/run-duel/test/sim');
const { createServer, MORE } = require('../../pages/playrun/components/run-duel/demo');
const { run } = require('../../pages/playrun/components/run-points/demo');
const { createPoints } = require('../../pages/playrun/components/run-points/engine/flow');
const { createOpen } = require('../../pages/playrun/components/run-open/engine/flow');
const T = require('../../pages/playrun/components/run-win/engine/timeline');

const noop = () => {};
const connect = x => ({ clock: x.clock, io: { cue: x.s.cue, ui: noop, feel: noop, act: noop, done: noop, paint: noop } });

test('总29 纸本开局首帧已有地面色，不等画布和场景图，路上仍透出故事', () => {
  const fs = require('node:fs'), vm = require('node:vm');
  const entry = require.resolve('../../pages/playrun/components/run-duel/index.js');
  const local = require('node:module').createRequire(entry);
  const { contrast } = local('../../skins/index.js');
  let def;
  vm.runInNewContext(fs.readFileSync(entry, 'utf8'), {
    require: k => k.endsWith('/base-behavior.js') ? {} : local(k),
    Component: d => { def = d; }, wx: { getWindowInfo: () => ({ windowWidth: 320, windowHeight: 568 }) }
  });
  function first(kind, look, pal) {
    const properties = { run: createServer({ kind }).state(), data: { kind }, pet: 'peng', look, pal };
    const frames = [];
    const c = { ...def.methods, properties, _later: noop, setData: q => frames.push(q) };
    c._open();
    return frames[0];
  }
  const paper = first('first', 'paper', 'default');
  assert.equal(paper.live, true);
  const floor = /--floor:(#[\da-f]{6})/i.exec(paper.ink);
  assert.ok(floor && contrast(floor[1], paper.sky) >= 3);
  assert.equal(first('mid', 'paper', 'default').sky, '');
  assert.doesNotMatch(first('first', 'stardust', 'default').ink, /--floor/);
  const css = fs.readFileSync(entry.replace(/\.js$/, '.wxss'), 'utf8');
  assert.match(css, /\.look-paper \.dz__sky\s*\{[^}]*linear-gradient\([^}]*var\(--floor\)/);
});

test('预览没有两颗的原因、加值不变时，仍显示回执里的原因，图标跟对应加值飞', async () => {
  const v = createServer({ kind: 'mid', d20: true, mode: 'disadvantage', why: '天黑了', dice: [7, 15],
    stat: { hp: 1, luck: 0, sta: 1 }, deeds: [], clue: false });
  const start = v.state(); delete start.ahead;
  const x = rig({ kind: 'mid', run: start, net: (k, p) => ({ ms: 60, run: v.act(k, p) }) });
  await x.until('wait'); x.s.flow.cast(); await x.until('sum'); await x.go(500);
  assert.deepEqual(x.view.why.map(q => [q.t, q.n]), [['天黑了', '↓'], ['你还撑得住', '+1']]);
  assert.equal(x.view.bits[0].src, x.view.why[1].src);
  assert.equal(x.view.bits[0].src, 'hp');
  x.free();
});

test('认了还在等回话，收到同一掷已补够的最终状态，不能按上一份失败收场', () => {
  const v = createServer(MORE['差一点']), x = sim({ kind: 'mid', server: v, net: () => ({ lost: true }) });
  x.flow.open(v.act('roll', { at: 'mid' }));
  assert.equal(x.flow.accept(), true);
  v.act('nudge', { at: 'mid', seq: 0 });
  const final = v.act('nudge', { at: 'mid', seq: 1 });
  x.flow.receive(final); x.flow.receive(final);
  assert.equal(x.until('done'), 'done');
  assert.equal(x.flow.result.ok, true);
  assert.equal(x.flow.result.total, final.mid.total);
  assert.equal(x.of('done').length, 1);
  assert.deepEqual(x.sent.map(a => a.type), ['accept']);
});

test('开局分点熄光后收走大骰，不打断已经开始的幸运预览', async () => {
  for (const gl of [true, false]) for (const early of [false, true]) {
    const x = rig({ kind: 'first', run: run({ phase: 'START' }), gl });
    const b = x.s.die.flat || x.s.die.body;
    x.s.cue('die', 'smash', [{ dim: true }]);
    if (!early) {
      await x.go(400);
      assert.equal(b.visible, false);
    }
    x.s.cue('die', 'preview', [4]);
    await x.go(300);
    assert.equal(b.visible, true);
    x.free();
  }
});

test('L1-081 重新进分点，拖动和点加共用原骰子，连续改幸运以最后一次为准', async () => {
  for (const opt of [{}, { gl: false }, { reduced: true }]) {
    const r = run({ n: 14 }), x = rig({ kind: 'first', run: r, ...opt });
    const f = createPoints(connect(x)), die = x.s.die, b = die.flat || die.body;
    f.update({ show: true, run: r, reduced: !!opt.reduced });
    await x.go(500);
    assert.equal(b.visible, false);
    f.add('hp');
    assert.equal(b.visible, false);
    const q = b.q && b.q.slice();
    f.add('luck');
    await x.go(96);
    assert.equal(b.visible, true);
    if (b.U && !opt.reduced) {
      assert.ok(b.U.lk > 0 && b.U.lk < 5);
      assert.notDeepEqual(b.q, q);
    }
    await x.go(320);
    if (b.U) assert.equal(b.U.au, 1);
    else assert.equal(b.tone, 'luck');
    f.down(f.knobs[1].x);
    f.move(400);
    await x.go(48);
    f.move(0);
    await x.go(48);
    f.move(400);
    f.up();
    await x.go(400);
    assert.equal(f.value.luck, 0);
    assert.equal(b.luck, 0);
    assert.equal(b.U ? b.U.face : +b.num, 20);
    assert.equal(x.s.die, die);
    await x.go(700);
    assert.equal(b.visible, false);
    f.free(); x.free();
  }
});

test('L1-075 开局补点：按 130ms 间隔发光，300ms 后逐点到达，不给减弱动态加飞行', async () => {
  for (const [reduced, rush] of [[false, false], [true, false], [false, true]]) {
    const r = run({ n: 2, ok: false }), x = rig({ kind: 'first', run: run({ phase: 'START' }), reduced });
    const o = connect(x), faces = [], launched = [];
    o.io.cue = (who, what, args) => {
      if (what === 'face') faces.push([+args[0], x.clock.now()]);
      x.s.cue(who, what, args);
    };
    const f = createOpen(o);
    f.update({ show: true, run: r, data: { step: 'after' }, reduced });
    if (rush) f.hurry();
    for (let t = 0; t < 1500; t += 16) {
      await x.go(16);
      if ((x.view.starFly || []).length > launched.length) launched.push(x.clock.now());
      if (f.state === 'done') assert.equal((x.view.stars || []).length, 0);
    }
    assert.deepEqual(faces.map(a => a[0]), [3, 4, 5, 6]);
    assert.equal(launched.length, reduced ? 0 : 4);
    launched.forEach((t, i) => {
      if (!rush) {
        assert.ok(Math.abs(t - 260 - 130 * i) <= 32);
        assert.ok(Math.abs(faces[i][1] - t - 300) <= 32);
      }
      assert.equal(x.view.starFly[i], 'display:none');
    });
    f.free(); x.free();
  }
});

test('L1-084 连续光带依次经过每个点数，失败停在合计，20 走满门槛', () => {
  for (const [total, ok, crit] of [[7, false, false], [21, false, false], [22, true, false], [20, true, true]]) {
    const p = T.plan({ kind: 'end', need: 22, n: crit ? 20 : 7, total, ok, crit });
    const steps = new Set();
    for (let t = 0; t < p.tHead; t++) steps.add(Math.floor(T.at(p, t).head));
    steps.add(Math.round(T.at(p, p.tHead).head));
    assert.deepEqual([...steps], Array.from({ length: (ok ? 22 : total) + 1 }, (_, i) => i));
  }
});

test('花幸运补点后按回执减少亮面，重掷只花体力，迟到回执不能把幸运加回来', async () => {
  const v = createServer({ ...MORE['差一点'], dice: [10, 11] });
  const x = rig({ kind: 'mid', run: v.state(), net: (k, p) => ({ ms: 100, run: v.act(k, p) }) });
  const f = x.s.flow;
  await x.until('wait'); f.cast(); await x.until('ask');
  const old = v.state();
  f.nudge(); await x.go(48);
  assert.equal(x.s.die.body.luck, 3);
  await x.go(600); f.receive(old); f.again(); await x.until('wait');
  assert.equal(x.s.die.body.U.lk, 2);
  f.cast(); await x.until('ask');
  assert.equal(v.raw.stat.sta, old.stat.sta - 1);
  assert.equal(v.raw.stat.luck, 2);
  assert.equal(x.s.die.body.U.lk, 2);
  x.free();
});
