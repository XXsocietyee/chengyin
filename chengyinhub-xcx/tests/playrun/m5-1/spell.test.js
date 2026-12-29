'use strict';
// 选字的逻辑自测：node tests/playrun/m5-1/spell.test.js。画布是假的，只有字形的像素，没有画面。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const DIR = path.resolve(__dirname, '../../../pages/playrun/components/q-spell');

const { fakeCanvas } = require('./fake-canvas.js');
global.wx = { createOffscreenCanvas: (o) => fakeCanvas(o.width, o.height), canvasToTempFilePath: (o) => o.success({ tempFilePath: 'tmp://a.png' }) };

const contract = require('../../../pages/playrun/components/q-shell/contract.js');
const judge = require('../m5/fake-judge.js');
const { Clock } = require('../../../pages/playrun/components/q-kit/clock.js');
const { Model, tray, board } = require(path.join(DIR, 'model.js'));
const { Play } = require(path.join(DIR, 'draw.js'));
const demo = require(path.join(DIR, 'demo.js'));

const AREA = { w: 390, h: 844, top: 230, bottom: 804, dpr: 2 };
const RUN = { run: { enabled: true, judge: null }, stop: 2 };
const clone = (v) => JSON.parse(JSON.stringify(v));

function open(kit, opt) {
  const o = Object.assign({ look: 'survival', extra: RUN }, opt);
  const data = contract.question(kit, o.look, o.extra), log = [], ui = {}, clock = o.clock || Clock();
  if (o.modern) data.modern = true;
  const play = Play({ canvas: fakeCanvas(10, 10), webgl: false, data, area: AREA, look: o.look, pal: 'default', reduced: !!o.reduced, clock,
    out: { set: (p) => Object.assign(ui, p), fire: (n, d) => log.push([n, d]) } });
  play.apply('play', contract.receipt(kit, data, o.extra));
  const all = (n) => log.filter((e) => e[0] === n).map((e) => e[1]);
  const { B } = play.state();
  const t = { play, data, log, ui, clock, all, B };
  t.pick = (ch) => play.tiles.tap(play.model.tiles.findIndex((b) => b.t === ch && !b.v));
  t.rub = (n) => {
    const v = play.model.vs[n], P = (j) => [B.x + (v.x + B.cw * (j % 2 ? 0.97 : 0.03)) / 2, B.y + (v.y + B.ch * (0.04 + 0.92 * j / 8)) / 2];
    play.board.down(...P(0));
    for (let r = 0; r < 3; r++) for (let j = 1; j <= 8; j++) { const a = P(j - 1), b = P(j); for (let k = 1; k <= 12; k++) play.board.move(a[0] + (b[0] - a[0]) * k / 12, a[1] + (b[1] - a[1]) * k / 12); }
    play.board.up();
  };
  t.tapGap = (n) => { const v = play.model.vs[n], x = B.x + (v.x + B.cw * (0.5 + v.o[0])) / 2, y = B.y + (v.y + B.ch * (0.5 + v.o[1])) / 2; play.board.down(x, y); play.board.up(); };
  return t;
}

for (const look of ['stardust', 'paper']) test(look + ' 静态匾：慢首帧和减弱动态都要等到字和缺口显影', () => {
  for (const reduced of [false, true]) {
    let tick, time = 0;
    const clock = Clock({ now: () => time, raf: fn => { tick = fn; } });
    const kit = { type: 'hangman', inputMode: 'pool', title: '补字', slots: demo.slotsOf('风吹过', [0, 2]), pool: ['风', '过', '雨'] };
    const { play } = open(kit, { look, modern: true, reduced, clock });
    time = reduced ? 16 : 550;
    tick();
    const { m, B, G } = play.state();
    assert.ok(G.preview);
    for (const col of [0, 1, 2]) {
      const x = B.px + 36 + (col + .5) * B.cw, y = B.py + 26 + .5 * B.ch;
      const value = m.R[(y >> 2) * m.gw + (x >> 2)];
      assert.ok(value > .5, '显影不足 ' + value);
    }
    play.free();
  }
});

test('候选字：重复的字各算一份，顺序不动，最多用一次', () => {
  const d = contract.question({ type: 'hangman', inputMode: 'pool', title: 't', slots: [{ i: 0, kind: 'BLANK' }, { i: 1, kind: 'SEPARATOR', ch: '·' }, { i: 2, kind: 'BLANK' }], pool: ['口', '山', '口'] }, 'paper', RUN);
  const m = Model(d);
  assert.deepEqual(m.tiles.map((b) => b.t), ['口', '山', '口']);
  m.put(m.tiles[0]);
  m.put(m.tiles[2]);
  assert.deepEqual(m.picks(), { 0: '口', 2: '口' });
  assert.equal(contract.submit(d, { picks: m.picks() }).payload.text, '口·口');
  const r = m.put(m.tiles[0], m.vs[1]); // 同一个字块挪到另一格，原来那格空出来
  assert.equal(r.from, m.vs[0]);
  assert.deepEqual(m.picks(), { 2: '口' });
});

test('给好的字不是缺口；服务器揭开的能换，拿开又露出来', () => {
  const d = contract.question({ type: 'hangman', inputMode: 'pool', title: 't', slots: [{ i: 0, kind: 'PREFILLED', ch: '失' }, { i: 1, kind: 'FILLED', ch: '物' }, { i: 2, kind: 'BLANK' }], pool: ['人', '招'] }, 'paper', RUN);
  const m = Model(d);
  assert.deepEqual(m.vs.map((v) => v.i), [1, 2]);
  assert.equal(m.char(m.vs[0]), '物');
  m.put(m.tiles[0], m.vs[0]);
  assert.equal(m.char(m.vs[0]), '人');
  m.take(m.vs[0]);
  assert.equal(m.char(m.vs[0]), '物');
});

test('提示拿走一个字：没用上的先走；放着的那个被拿走就退出缺口', () => {
  const kit = { type: 'hangman', inputMode: 'pool', title: 't', slots: [{ i: 0, kind: 'BLANK' }, { i: 1, kind: 'BLANK' }], pool: ['口', '山', '口', '渡'] };
  const q = (pool) => contract.question(Object.assign({}, kit, { pool }), 'paper', RUN);
  const m = Model(q(kit.pool));
  m.put(m.tiles[0]);
  m.put(m.tiles[1]);
  assert.equal(m.sync(q(['山', '口', '渡'])).length, 0, '同样的字还剩一份，放好的不动');
  assert.deepEqual(m.picks(), { 0: '口', 1: '山' });
  assert.equal(m.sync(q(['口', '渡'])).length, 1);
  assert.deepEqual(m.picks(), { 0: '口' });
  assert.deepEqual(m.tiles.map((b) => b.t), ['口', '渡']);
});

test('没摸过不交；摸满了只交一次；等回执时不再收手', () => {
  const t = open(demo.KIT);
  t.clock.adv(1);
  t.pick('渡'); t.pick('头');
  t.clock.adv(3);
  assert.equal(t.all('answer').length, 0);
  t.rub(0); t.clock.adv(1);
  assert.equal(t.all('answer').length, 0, '还有一格没摸');
  t.rub(1); t.clock.adv(3);
  assert.deepEqual(t.all('answer'), [{ answer: { picks: { 0: '渡', 1: '头' } } }]);
  t.pick('口'); t.rub(0); t.tapGap(1); t.clock.adv(2);
  assert.equal(t.all('answer').length, 1);
  assert.deepEqual(t.play.model.picks(), { 0: '渡', 1: '头' });
  assert.ok(t.ui.locked);
});

for (const look of ['stardust', 'paper', 'survival', 'cyber']) {
  test(`${look}：错了字留着，换一个再对，走完整条路`, async () => {
    const t = open(demo.KIT, { look });
    let s = RUN;
    const back = () => { const a = t.all('answer').at(-1).answer; s = judge.check(s, contract.submit(t.data, a).payload, '渡口'); const r = contract.receipt(demo.KIT, t.data, s); t.play.apply(r.all ? 'right' : 'wrong', r); return r; };
    t.clock.adv(1);
    t.pick('渡'); t.pick('头'); t.tapGap(0); t.clock.adv(2);
    assert.equal(t.all('answer').length, 1, '放满以后点一下匾就算摸过');
    assert.deepEqual(back().wrong, ['1']);
    t.clock.adv(1.5);
    assert.deepEqual(t.all('settle'), [{ seq: 1 }]);
    assert.deepEqual(t.play.model.picks(), { 0: '渡', 1: '头' });
    if (look === 'cyber') { // 照网页，错的那格也不灭
      const { m, B } = t.play.state(), lit = (v) => m.co.filter((c) => c.t0 >= 0 && c.px.some((p) => { const x = (p % (B.RW >> 1)) * 2; return x >= v.x && x < v.x + B.cw; })).length;
      assert.ok(lit(t.play.model.vs[0]) > 0);
      assert.ok(lit(t.play.model.vs[1]) > 0);
    }
    t.clock.adv(3);
    assert.equal(t.all('answer').length, 1, '同一份不自己再交');
    t.tapGap(1);
    assert.deepEqual(t.play.model.picks(), { 0: '渡' });
    t.pick('口'); t.tapGap(1); t.clock.adv(2);
    assert.equal(t.all('answer').length, 2);
    assert.ok(back().all);
    t.clock.adv(3);
    await new Promise((r) => setTimeout(r, 0));
    const end = t.all('settle').at(-1);
    assert.equal(end.seq, 2);
    assert.equal(end.image, 'tmp://a.png');
    assert.ok(end.at.w > 100 && end.at.y >= AREA.top);
    assert.deepEqual(t.all('feel').map((f) => f.name).filter((n) => n !== 'snap' && n !== 'touch'), ['wrong', 'right']);   // 放字那一下很轻，网页也震
    t.play.free();
  });
}

test('断网：字还在，再摸一遍原样再交；不自己反复交', () => {
  const t = open(demo.KIT);
  t.clock.adv(1);
  t.pick('渡'); t.pick('口'); t.tapGap(0); t.clock.adv(2);
  t.play.apply('judging', { seq: 0, fail: 0 });
  t.play.apply('off', { seq: 0, fail: 1 });
  t.clock.adv(6);
  assert.equal(t.all('answer').length, 1);
  assert.deepEqual(t.play.model.picks(), { 0: '渡', 1: '口' });
  t.tapGap(0); t.clock.adv(2);
  assert.equal(JSON.stringify(t.all('answer')[1]), JSON.stringify(t.all('answer')[0]));
});

test('整份交（没开掷骰）：wrong 是 null，灯牌不灭、每格都错开；对了只看 all', () => {
  const kit = clone(demo.KIT), t = open(kit, { extra: {}, look: 'cyber' });
  t.clock.adv(1);
  t.pick('渡'); t.pick('头'); t.tapGap(0); t.clock.adv(3);
  assert.deepEqual(contract.submit(t.data, t.all('answer')[0].answer).detail, { mode: 'type', input: '渡头' });
  t.play.apply('wrong', { seq: 1, ok: false, all: false, wrong: null, fail: 0 });
  t.clock.adv(2);
  assert.ok(t.play.state().m.co.length && t.play.state().m.co.every((c) => c.t0 >= 0));
  assert.ok(t.play.model.vs.every((v) => v.off));
  t.play.apply('right', { seq: 1, ok: true, all: true, wrong: null, fail: 0 });
  assert.ok(t.play.state().G.won > 0);
});

test('示范只演动作：不放字、不算摸过、手一碰就停；减弱动态给不动的样子', () => {
  for (const reduced of [false, true]) {
    const t = open(demo.KIT, { reduced });
    t.play.demo(); t.clock.adv(1.4);
    assert.ok(t.ui.ghost, '字块自己飞一趟');
    t.clock.adv(3);
    assert.equal(t.ui.ghost, null);
    assert.deepEqual(t.play.model.picks(), {});
    t.pick('渡'); t.pick('口'); t.clock.adv(2);
    t.play.demo(); t.clock.adv(3);
    assert.equal(t.all('answer').length, 0, '示范抹过不算玩家摸过');
    t.play.demo(); t.clock.adv(0.2);
    t.tapGap(0);
    assert.equal(t.play.state().G.demo, null);
  }
});

test('拖：放到缺口上才算，被系统打断回原位', () => {
  const t = open(demo.KIT), { L } = t.play.state(), v = t.play.model.vs[1], p = L.at(1);
  t.clock.adv(1);
  t.play.tiles.down(1, p.x + 10, p.y + 10); t.play.tiles.move(p.x + 40, p.y - 40);
  assert.ok(t.ui.ghost);
  t.play.tiles.cancel();
  assert.equal(t.ui.ghost, null);
  assert.deepEqual(t.play.model.picks(), {});
  const x = t.B.x + (v.x + t.B.cw / 2) / 2, y = t.B.y + (v.y + t.B.ch / 2) / 2 + 26;
  t.play.tiles.down(1, p.x + 10, p.y + 10); t.play.tiles.move(x, y); t.play.tiles.up(x, y);
  assert.deepEqual(t.play.model.picks(), { 1: '口' });
  t.play.board.down(x, y); t.play.board.cancel();
  assert.equal(t.play.state().G.down, false);
  assert.deepEqual(t.all('busy').map((b) => b.on), [true, false, true, false, true, false]);
});

test('读屏：只点按就能做完', () => {
  const t = open(demo.KIT);
  t.clock.adv(1);
  t.play.tapGap(1); t.pick('口');
  assert.deepEqual(t.play.model.picks(), { 1: '口' }, '先选空再点字');
  t.pick('渡'); t.play.tapGap(0); t.clock.adv(2);
  assert.equal(t.all('answer').length, 1);
  assert.match(t.ui.tiles[0].label, /拿回来/);
});

test('重进已经判对的：直接是演完的样子，不重演', async () => {
  const run = { enabled: true, judges: { 2: { stop: 2, kind: 'spell', seq: 3, result: 'solved', bad: [], done: { text: '渡口' } } } };
  const t = open(demo.KIT, { extra: { run, stop: 2 } });
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(t.play.model.picks(), { 0: '渡', 1: '口' });
  assert.equal(t.all('feel').length, 0);
  assert.equal(t.all('settle')[0].seq, 3);
});

test('老匾从右往左排；答案是数字、字母的不倒，题面里那句说的是别的', () => {
  const kit = (title, word, more) => Object.assign({ type: 'hangman', inputMode: 'pool', title, slots: Array.from(word).map((_, i) => ({ i, kind: 'BLANK' })), pool: Array.from(word).concat(word[0]) }, more);
  const rtl = (k) => Model(contract.question(k, 'paper', {})).rtl;
  assert.deepEqual([rtl(kit('老匾从右往左念', '渡口')), rtl(kit('每行从右向左数，一共多少人', '41')), rtl(kit('从右向左读', 'HI')), rtl(kit('门外几个字', '渡口')), rtl(kit('一块匾', '渡口', { prompt: '从右向左念' }))], [true, false, false, false, true]);
});

test('排得下：1～40 格、1～30 个字，320～430 宽，字块不小于 44，画布不超过 1365', () => {
  for (const [w, h] of [[320, 568], [375, 667], [390, 844], [430, 932], [768, 1024]]) {
    for (const n of [1, 4, 8, 10, 12, 21, 30]) {
      const a = { w, h, top: 265, bottom: h - 40 }, L = tray(n, a);
      assert.ok(L.size >= 44 && L.x >= 0 && L.x + L.w <= w, `字块 ${w} ${n}`);
      for (const mat of ['stardust', 'paper', 'survival', 'cyber']) for (const k of [1, 2, 5, 6, 7, 12, 19, 40]) {
        const B = board(Array.from({ length: k }, () => '渡'), a, L.y - 12, mat, 2);
        assert.ok(B.RW <= 1365 && B.RH <= 1365);
        assert.ok(B.px >= 0 && B.px + B.pw <= B.RW, `匾宽 ${w} ${k} ${mat}`);
        if (n <= 21) assert.ok(B.py >= 0 && B.y + B.H <= L.y, `匾高 ${w}x${h} 字${n} 格${k} ${mat}`);
        assert.ok(B.sheet[2] > 0 && B.sheet[3] > 0);
      }
    }
  }
});

test('包里不写死宠物名，不碰 wx，样子里没有小程序不支持的东西', () => {
  for (const f of fs.readdirSync(DIR)) {
    const s = fs.readFileSync(path.join(DIR, f), 'utf8');
    if (f !== 'demo.js') assert.ok(!/阿蓬/.test(s), f);
    if (/\.(js)$/.test(f) && f !== 'index.js') assert.ok(!/\bwx\./.test(s), f);
    if (/\.wxss$/.test(f)) assert.ok(!/clip-path|backdrop-filter|@keyframes|mix-blend|\*/.test(s.replace(/\/\*[\s\S]*?\*\//g, '')), f);
  }
});
