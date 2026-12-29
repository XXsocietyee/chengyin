'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('../../pages/playrun/components/run-duel/demo.js');
const { sim } = require('../../pages/playrun/components/run-duel/test/sim.js');
const { createUi } = require('../../pages/playrun/components/run-duel/engine/ui.js');
const { plan } = require('../../pages/playrun/components/run-win/engine/timeline.js');
const { beamOf } = require('../../pages/playrun/components/run-win/engine/flat/beam.js');
const { sheet } = require('../../pages/playrun/components/panel-run/index.js');
const { recapView } = require('../../pages/playkit/components/proto-sheets/build.js');
const { CONF } = require('../../pages/playkit/components/run-map/film.js');

function roll(n, hp = 4, deeds = [1, 2]) {
  const kind = 'mid', server = createServer({ kind, dice: [n], clue: true, stat: { hp, sta: 2, luck: 0 }, deeds, need: { mid: 16 } });
  const s = sim({ kind, server });
  s.flow.open(server.state());
  s.until('wait');
  s.flow.cast([0, -1]);
  s.until('show');
  return s;
}

test('路上按回执飞入，过线前停一拍，过线后只收余数', () => {
  const s = roll(9), fly = s.of('ui', 'fly'), hits = s.of('ui', 'hit');
  assert.deepEqual(fly.map(e => e.a[1]), [250, 250, 320]);
  assert.equal(fly[1].t - fly[0].t, 150);
  assert.equal(fly[2].t - hits[1].t, 400);
  assert.equal(hits[2].t - fly[2].t, 320);
  assert.equal(s.shown, 17);
  const early = roll(12);
  assert.equal(early.of('ui', 'fly').length, 1);
  assert.equal(early.shown, 20);
  assert.equal(early.sent.length, 1);
});

test('窄屏九个加成，图标跟着站号，拖尾和再掷不串场', () => {
  const s = roll(6, 5, [1, 2, 3]);
  for (const reduced of [false, true]) {
    const v = {};
    const ui = createUi({ W: 320, H: 568, safe: 0, look: 'paper', reduced, edge: () => 146,
      icons: b => b.stop || b.k, set: p => Object.assign(v, p) });
    ui.row(...s.of('ui', 'row')[0].a);
    ui.flush();
    assert.deepEqual(v.tiles.map(a => a.src), ['hp', 'hp', 'hp', 'hp', 'hp', 1, 2, 3, 'clue']);
    assert.equal(v.tiles[8].text, '+2');
    assert.ok(v.tiles[0].x >= 12 && v.tiles[8].x <= 296);
    assert.equal(v.tiles[8].delay, 208);
    assert.equal(v.tiles[8].ms, 300);
    ui.dim(); ui.flush();
    assert.ok(v.dimmed);
    ui.refill(); ui.flush();
    assert.equal(v.returning, !reduced);
    assert.equal(v.dimmed, false);
    const die = () => ({ x: 150, y: 210 });
    ui.sum(); ui.fly(0, reduced ? 0 : 250, die); ui.step(15); ui.flush();
    assert.equal(!!v.drift[0], !reduced);
    assert.equal(v.drift[4], '');
    ui.step(145); ui.flush();
    assert.equal(!!v.wake[0], !reduced);
    ui.step(160); ui.flush();
    assert.equal(v.wake[0], '');
    ui.fly(1, 220, die); ui.all(); ui.refill(); ui.step(100); ui.flush();
    assert.ok(!v.wake.some(Boolean) && !v.drift.some(Boolean) && !v.used.some(Boolean));
  }
});

test('减动直接给结果，路上停 1300，保留交接与最后一掷', () => {
  for (const kind of ['first', 'mid', 'end']) {
    const p = plan({ kind, quiet: true, n: 8, total: 9, need: 16 });
    assert.equal(p.tEnd, kind === 'mid' ? 1300 : 1700);
    assert.equal(p.shots.length, 0);
  }
});

test('连续光带每差一点留一个红点，最后一掷保留原带', () => {
  const N = 8, dots = Array.from({ length: N + 2 }, (_, i) => [i, 9.6, -1]);
  const line = [0, 0, 0], tone = [line, line];
  for (const marksOn of [true, false]) {
    const render = beamOf({ N, dots }, N, { marksOn, tone, gold: tone, miss: [1, 74 / 255, 50 / 255], line });
    let row, red;
    const g = { beginPath() { row = []; }, moveTo() {}, lineTo(x, y) { if (y > 0) row.push([x, y]); }, closePath() {},
      fill() { if (this.fillStyle === 'rgb(255,74,50)') red = row; } };
    render(g, { W: 0, hz: 0, f: 1 }, { head: 5, tot: 5, bk: 0, ember: 1, op: 1, bright: 1 }, { n: 0 });
    assert.deepEqual(red.filter(([, y]) => y > 3.5).map(([x]) => x), marksOn ? [5.5, 6.5, 7.5] : []);
  }
});

test('站点缺提示记录时，规范化后不能发无提示成就', () => {
  const H = require('../helpers/route-playthrough-page.js');
  H.installGlobals();
  const page = H.loadPageConfig();
  const src = { nodes: [page.normNode({ nodeId: 1, done: true }, 0, 1)], endings: [] };
  const run = { swaps: 0, answers: [] };
  assert.ok(!sheet('recap', recapView(src), run, src).chips.includes('没用一条提示'));
});

test('结算不补造里程和时间，有提示不发无提示成就', () => {
  const node = { done: true, puzzleScore: 100, usedHints: [] };
  const src = { nodes: [node], endings: [] };
  const run = { tally: { act: 1, first: 1 }, swaps: 0, answers: [{ kind: 'choice' }] };
  const read = () => sheet('recap', recapView(src), run, src);
  assert.equal(read().score.w, '100.0%');
  assert.deepEqual(read().facts.map(f => f.v), ['1/1', '—', '—', '1']);
  assert.ok(read().chips.includes('没用一条提示'));
  run.side = { hints: [1] };
  assert.ok(!read().chips.includes('没用一条提示'));
  run.side.hints = [];
  node.usedHints.push(1);
  assert.ok(!read().chips.includes('没用一条提示'));
  delete node.usedHints;
  assert.ok(!read().chips.includes('没用一条提示'));
});

test('普通局收集行与标题同数，颂歌不进入', () => {
  const { sheet: open, page } = require('../playrun/m7-g/rig.js');
  const nodes = [{ done: true }, { done: true, skipped: true }, { done: false }];
  const v = open(page({ allDone: true, nodes }), 'recap').data;
  assert.equal(v.stamps.rows.length, 1);
  assert.ok(v.v.stamps.endsWith('1 / 3'));
  assert.ok(!open(page({ allDone: true, carol: true, nodes }), 'recap').data.stamps);
});

test('路线材料分四套，红铅笔和银线不跟站点颜色走', () => {
  assert.deepEqual([CONF.cyber, CONF.stardust, CONF.paper, CONF.survival].map(q => q.line), [0, 1, 2, 3]);
  assert.ok(CONF.paper.road[0] > CONF.paper.road[2]);
  assert.ok(CONF.stardust.road[0] < CONF.stardust.road[2]);
});
