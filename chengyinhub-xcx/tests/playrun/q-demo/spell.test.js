'use strict';
// 选字：空都填满、手停 2 秒还没擦，自己在第一个空的位置擦开一小块再合上。node tests/playrun/q-demo/spell.test.js
const { test } = require('node:test');
const A = require('node:assert/strict');
const { fakeCanvas } = require('../m5-1/fake-canvas.js');
global.wx = { createOffscreenCanvas: (o) => fakeCanvas(o.width, o.height), canvasToTempFilePath: (o) => o.success({ tempFilePath: 'tmp://a.png' }) };
const D = '../../../pages/playrun/components/';
const contract = require(`${D}q-shell/contract.js`);
const { Clock } = require(`${D}q-kit/clock.js`);
const { Play } = require(`${D}q-spell/draw.js`);
const demo = require(`${D}q-spell/demo.js`);

const LOOKS = ['stardust', 'paper', 'survival', 'cyber'];
const RUN = { run: { enabled: true, judge: null }, stop: 2 };
const TWO = demo.KIT;
const THREE = { type: 'hangman', inputMode: 'pool', title: '补上封皮的字', slots: demo.slotsOf('失物招领处', [1, 3, 4]), pool: ['物', '领', '处', '牌', '人', '头'] };
const FILL = { 2: ['渡', '口'], 3: ['物', '领', '处'] };

function open(kit, opt) {
  const o = Object.assign({ look: 'survival' }, opt);
  const data = contract.question(kit, o.look, RUN);
  const log = [];
  const ui = {};
  const clock = Clock();
  const play = Play({ canvas: fakeCanvas(10, 10), webgl: false, data, area: { w: 390, h: 867, top: 230, bottom: 827, dpr: 2 }, look: o.look, pal: 'default', dice: o.dice, reduced: !!o.reduced, keep: o.keep, clock,
    out: { set: (p) => Object.assign(ui, p), fire: (n, d) => log.push([n, d]) } });
  play.apply('play', contract.receipt(kit, data, RUN));
  const { m, B, G } = play.state();
  const t = { play, ui, clock, m, B, G, all: (n) => log.filter((e) => e[0] === n).map((e) => e[1]) };
  t.pick = (ch) => play.tiles.tap(play.model.tiles.findIndex((b) => b.t === ch && !b.v));
  t.at = (v, fx, fy) => [B.x + (v.x + B.cw * fx) / 2, B.y + (v.y + B.ch * fy) / 2];
  t.open = () => (m.peek ? m.peek.a : 0);   // 示范这会儿擦开了多少，0～1
  t.fill = (list) => { clock.adv(1); list.forEach((c) => t.pick(c)); };
  // 一帧一帧走，记下每次示范从第几秒开始、多长、开到多大，和一帧最多跳多少
  t.watch = (sec, read) => {
    const r = { at: [], len: [], top: 0, jump: 0, v: [] };
    const f = read || t.open;
    let was = f();
    for (let s = 0; s < sec; s += 0.0165) {
      clock.adv(0.0165);
      const a = f();
      if (a > 0 && !was) { r.at.push(s); r.v.push(m.peek && m.peek.v); }
      if (!a && was) r.len.push(s - r.at[r.at.length - 1]);
      r.top = Math.max(r.top, a);
      r.jump = Math.max(r.jump, Math.abs(a - was));
      was = a;
    }
    return r;
  };
  return t;
}
const near = (a, b, e, say) => A.ok(Math.abs(a - b) <= e, `${say}：${a} 不是 ${b}`);
// 缺口里头擦过多少。开场那一抹在外面留的药水自己还会慢慢显，不归示范管
const rubbed = (t) => { const { R, gw, v } = t.m; let n = 0; R.forEach((x, i) => { if (v[((i / gw) | 0) * 4 * t.B.RW + (i % gw) * 4] < -4) n += x; }); return n; };

for (const look of LOOKS) for (const n of [2, 3]) test(`${look} ${n} 个空：停 2 秒示范一次，1.2 秒合上，隔 4 秒再来，一共两次；不算玩家擦的`, () => {
  const t = open(n === 2 ? TWO : THREE, { look });
  t.clock.adv(1);
  FILL[n].slice(0, -1).forEach((c) => t.pick(c));
  A.equal(t.watch(4).at.length, 0, '还有空没填，不示范');
  t.pick(FILL[n][n - 1]);
  const R = rubbed(t);
  const snap = JSON.stringify([Object.assign(t.play.snapshot(), { rub: 0 }), t.all('answer').length, t.all('busy').length]);
  const feel = t.all('feel').length;
  const w = t.watch(16);
  A.equal(w.at.length, 2);
  near(w.at[0], 2, 0.1, '第一次'); near(w.at[1] - w.at[0] - w.len[0], 4, 0.1, '隔多久'); near(w.len[0], 1.2, 0.1, '多长');
  A.ok(w.top > 0.98, '开到最大');
  A.ok(w.jump < 0.16, `一帧跳了 ${w.jump}`);
  w.v.forEach((v) => A.equal(v, t.play.model.vs[0], '第一个空'));
  A.equal(JSON.stringify([Object.assign(t.play.snapshot(), { rub: 0 }), t.all('answer').length, t.all('busy').length]), snap, '不计进度、不交');
  A.equal(t.all('feel').length, feel, '不震');
  A.ok(Math.abs(rubbed(t) - R) < 0.05, `擦过的痕迹一点没多：${R} → ${rubbed(t)}`);
  A.ok(t.m.co.every((c) => c.t0 < 0 || !t.play.model.vs.some((v) => c.px.some((p) => { const x = (p % (t.B.RW >> 1)) * 2, y = ((p / (t.B.RW >> 1)) | 0) * 2; return x >= v.x && x < v.x + t.B.cw && y >= v.y && y < v.y + t.B.ch; }))), '灯管没真的点着');
  A.ok(!t.ui.ghost && !/opacity:0\.\d/.test(t.ui.pad || ''), '不画手指');
});

for (const look of LOOKS) test(`${look}：示范到一半手碰上来，马上收，不跳；手停了接着数，还剩一次`, () => {
  const t = open(TWO, { look });
  t.fill(FILL[2]);
  t.clock.adv(2.5);
  const a = t.open();
  A.ok(a > 0.9, `已经开着：${a}`);
  t.play.board.down(...t.at(t.play.model.vs[1], 0.5, 0.5));
  A.ok(Math.abs(t.open() - a) < 0.05, '碰上的那一刻不跳');
  const w = t.watch(1);
  A.ok(w.jump < 0.2 && w.jump > 0, `一帧跳了 ${w.jump}`);
  A.equal(t.open(), 0, '收干净');
  t.play.board.cancel();
  A.equal(t.watch(16).at.length, 1);
});

for (const look of LOOKS) test(`${look}：擦过一次就不再示范；换了字重新算；交出去以后不示范`, () => {
  const t = open(TWO, { look });
  t.fill(FILL[2]);
  t.clock.adv(1);
  const v = t.play.model.vs[0];
  t.play.board.down(...t.at(v, 0.2, 0.3)); t.play.board.move(...t.at(v, 0.5, 0.4)); t.play.board.up();
  A.equal(t.watch(12).at.length, 0, '擦过了');
  t.pick('山');
  A.equal(t.watch(16).at.length, 2, '换了字');
  t.play.tapGap(0);
  t.clock.adv(2);
  A.equal(t.all('answer').length, 1);
  A.equal(t.watch(16).at.length, 0, '交出去以后');
  t.play.apply('wrong', { seq: 1, ok: false, all: false, wrong: ['1'], fail: 0 });
  A.equal(t.watch(16).at.length, 0, '判错以后字没换');
});

test('退出再进重新算', () => {
  const t = open(TWO); t.fill(FILL[2]); A.equal(t.watch(16).at.length, 2);
  A.equal(open(TWO, { keep: t.play.snapshot() }).watch(16).at.length, 2);
});

test('示范的时候换字：露的是旧字，当场收掉', () => {
  for (const look of LOOKS) { const t = open(TWO, { look }); t.fill(FILL[2]); t.clock.adv(2.5); A.ok(t.open() > 0.9); t.play.tiles.tap(0); A.equal(t.open(), 0, look); }
});

for (const look of LOOKS) test(`${look}：减弱动态只让那一处亮一下，不擦不挪`, () => {
  const t = open(TWO, { look, reduced: true });
  t.fill(FILL[2]);
  const box = (g) => /^left:[^;]+;top:[^;]+;width:[^;]+;height:[^;]+;/.exec(g.style)[0];
  const was = t.ui.gaps.map(box);
  const glow = () => (t.ui.gaps[0].style !== t.ui.gaps[1].style.replace(box(t.ui.gaps[1]), box(t.ui.gaps[0])) ? 1 : 0);
  let ask = 0;
  const w = t.watch(16, () => { ask = Math.max(ask, t.open()); return glow(); });
  A.equal(w.at.length, 2);
  A.equal(ask, 0, '没有擦开');
  A.deepEqual(t.ui.gaps.map(box), was);
});

test('没开掷骰的不示范，画面照旧', () => {
  for (const look of LOOKS) { const t = open(TWO, { look, dice: false }); t.fill(FILL[2]); A.equal(t.watch(16).at.length, 0, look); }
});

test('示范完就停帧', () => {
  const t = open(TWO); t.fill(FILL[2]); t.clock.adv(16);
  let n = 0; const { draw } = t.m; t.m.draw = (x) => { n += 1; draw(x); };
  t.clock.adv(3); A.equal(n, 0);
});
