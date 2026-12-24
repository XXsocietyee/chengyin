const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { execPath } = require('node:process');
const haptic = require('../haptic.js');

const { createHaptic, TABLE, NAMES } = haptic;

// dice-iface.md 第 8 节原文
const IFACE = 'grab shake bounce slam crit luck tick leap win lose loss gain last right burn hit kick heal press drag big close stomp clue crack wall tap next touch snap wrong seam bad arrive cheer take end'.split(' ');

// 每个名字应该怎么震:[档位, 第几毫秒]
const EXPECT = {
  grab: [['light', 0]], shake: [['light', 0]], bounce: [['light', 0]], slam: [['medium', 0]],
  crit: [['heavy', 0], ['heavy', 80], ['heavy', 160]],
  luck: [['medium', 0], ['heavy', 60], ['heavy', 150]],
  tick: [['light', 0]], leap: [['heavy', 0]], win: [['heavy', 0]], lose: [['medium', 0]],
  loss: [['medium', 0], ['heavy', 60]], gain: [['medium', 0]],
  last: [['light', 0], ['light', 120]], right: [['light', 0], ['medium', 55]],
  burn: [['light', 0], ['medium', 42]], hit: [['medium', 0]], kick: [['light', 0]],
  heal: [['medium', 0], ['heavy', 50]], press: [['light', 0]], drag: [['light', 0]],
  big: [['heavy', 0], ['heavy', 90], ['heavy', 170]], close: [['heavy', 0], ['heavy', 110]], stomp: [['heavy', 0]],
  clue: [['medium', 0]], take: [['medium', 0]], crack: [['heavy', 0]], wall: [['light', 0]],
  tap: [['light', 0]], next: [['light', 0]], arrive: [['medium', 0], ['medium', 90]], cheer: [['medium', 0], ['heavy', 60]], touch: [['light', 0]], snap: [['medium', 0]],
  wrong: [['medium', 0], ['medium', 70]], seam: [['medium', 0], ['medium', 48]], bad: [['heavy', 0]], end: [['light', 0]],
};

/** 假时钟:run(ms) 往前走,到点的按先后执行 */
function fakeClock() {
  let t = 1000, seq = 0;
  const jobs = new Map();
  return {
    now: () => t,
    setTimeout(fn, ms) { jobs.set(++seq, { at: t + ms, fn }); return seq; },
    clearTimeout(id) { jobs.delete(id); },
    pending: () => jobs.size,
    run(ms) {
      const end = t + ms;
      for (;;) {
        const next = [...jobs].filter(([, j]) => j.at <= end).sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
        if (!next) break;
        jobs.delete(next[0]); t = Math.max(t, next[1].at); next[1].fn();
      }
      t = end;
    },
  };
}

function setup(over) {
  const clock = fakeClock(), calls = [], t0 = clock.now();
  const wx = { vibrateShort(o) { calls.push([o.type, clock.now() - t0]); }, ...over };
  return { clock, calls, wx, h: createHaptic({ wx, clock }) };
}

test('表里的名字和接口第 8 节一个不多一个不少', () => {
  assert.deepEqual([...NAMES].sort(), [...IFACE].sort());
  assert.deepEqual(Object.keys(EXPECT).sort(), [...IFACE].sort());
});

for (const name of IFACE) {
  test(`${name} 的轻重和节奏`, () => {
    const { h, clock, calls } = setup();
    assert.equal(h.play(name), true);
    clock.run(1000);
    assert.deepEqual(calls, EXPECT[name]);
    assert.equal(clock.pending(), 0);
  });
}

test('关掉后每个名字都零调用、零定时器,再打开恢复', () => {
  const { h, clock, calls } = setup();
  h.setEnabled(false);
  for (const n of NAMES) { assert.equal(h.play(n), false); assert.equal(clock.pending(), 0); clock.run(500); }
  assert.equal(calls.length, 0);
  h.setEnabled(true);
  h.play('grab');
  assert.deepEqual(calls.map((c) => c[0]), ['light']);
});

test('全站减少动态效果打开时零调用,setEnabled(true) 盖不过它', () => {
  const { h, clock, calls } = setup({ getStorageSync: (k) => (k === 'play_reduced_motion' ? true : '') });
  h.setEnabled(true);
  for (const n of NAMES) { h.play(n); clock.run(500); }
  assert.equal(calls.length, 0);
  assert.equal(clock.pending(), 0);
});

test('连震中途关掉:后面的不再震', () => {
  const { h, clock, calls } = setup();
  h.play('crit'); clock.run(90); h.setEnabled(false);
  assert.equal(clock.pending(), 0);
  clock.run(1000);
  assert.equal(calls.length, 2);
});

test('连震中途 stop:后面的不再震,之后还能照常震', () => {
  const { h, clock, calls } = setup();
  h.play('crit'); clock.run(30); h.stop();
  assert.equal(clock.pending(), 0);
  clock.run(1000);
  assert.equal(calls.length, 1);
  h.stop();
  assert.equal(h.play('tick'), true);
});

test('stop 之后轻的不再被停掉的连震压住', () => {
  const { h, clock } = setup();
  h.play('crit'); clock.run(50); h.stop();
  assert.equal(h.play('press'), true);
});

test('同名 40 毫秒内只震一次,满 40 毫秒再震;中间 stop 也一样', () => {
  const { h, clock, calls } = setup();
  h.play('drag'); clock.run(20); h.play('drag'); h.stop(); clock.run(19); h.play('drag');
  assert.equal(calls.length, 1);
  clock.run(1); h.play('drag');
  assert.deepEqual(calls, [['light', 0], ['light', 40]]);
});

test('40 毫秒内不同名:轻的让重的,一样重的合并,重的接着震', () => {
  const { h, clock, calls } = setup();
  h.play('slam'); clock.run(10);
  assert.equal(h.play('tick'), false);
  assert.equal(h.play('gain'), false);
  assert.equal(h.play('win'), true);
  assert.deepEqual(calls, [['medium', 0], ['heavy', 10]]);
});

test('重的连震没完时轻的不插队,完了就能震', () => {
  const { h, clock, calls } = setup();
  h.play('crit'); clock.run(100);
  assert.equal(h.play('tick'), false);
  clock.run(100);
  assert.equal(h.play('tick'), true);
  assert.deepEqual(calls.map((c) => c[0]), ['heavy', 'heavy', 'heavy', 'light']);
});

test('重的打断轻的连震,轻的剩下几下不再出', () => {
  const { h, clock, calls } = setup();
  h.play('last'); clock.run(60); h.play('win'); clock.run(1000);
  assert.deepEqual(calls, [['light', 0], ['heavy', 60]]);
  assert.equal(clock.pending(), 0);
});

test('不支持、同步抛错、异步失败都安静跳过', async () => {
  const bad = [
    { vibrateShort: undefined },
    { vibrateShort() { throw new Error('no'); } },
    { vibrateShort(o) { o.fail({ errMsg: 'fail' }); } },
    { vibrateShort: () => Promise.reject(new Error('no')) },
    { getStorageSync() { throw new Error('no'); } },
  ];
  for (const over of bad) {
    const { h, clock } = setup(over);
    for (const n of NAMES) { assert.doesNotThrow(() => h.play(n)); clock.run(500); }
    assert.equal(clock.pending(), 0);
  }
  await new Promise((r) => setTimeout(r, 5));   // 没接住的 Promise 会在这里让测试失败
});

test('未知名字不震、不报错、不告诉声音', () => {
  const { h, clock, calls } = setup(), heard = [];
  h.onCue((n) => heard.push(n));
  for (const n of ['nope', '', undefined, null, 3, {}, 'toString', '__proto__']) assert.equal(h.play(n), false);
  assert.equal(calls.length + heard.length + clock.pending(), 0);
});

test('onCue 每次都收到名字,关掉震动也收到;出错不连累震动;null 取消', () => {
  const { h, clock, calls } = setup(), heard = [];
  h.onCue((n) => heard.push(n));
  for (const n of NAMES) { h.play(n); clock.run(500); }
  assert.deepEqual(heard, NAMES);
  h.setEnabled(false); h.play('win');
  assert.equal(heard.length, NAMES.length + 1);
  h.setEnabled(true); calls.length = 0;
  h.onCue(() => { throw new Error('声音坏了'); });
  assert.equal(h.play('win'), true);
  h.onCue(null); clock.run(100); h.play('win');
  assert.equal(calls.length, 2);
  assert.equal(heard.length, NAMES.length + 1);
});

test('也认本组画布的时钟 {now, raf, caf},stop 能停', () => {
  let t = 0, seq = 0; const q = new Map(), calls = [];
  const clock = { now: () => t, raf(fn) { q.set(++seq, fn); return seq; }, caf(id) { q.delete(id); } };
  const step = () => { t += 16; const fns = [...q.values()]; q.clear(); fns.forEach((f) => f()); };
  const h = createHaptic({ clock, wx: { vibrateShort(o) { calls.push([o.type, t]); } } });
  h.play('crit');
  for (let i = 0; i < 20; i++) step();
  assert.deepEqual(calls, [['heavy', 0], ['heavy', 80], ['heavy', 160]]);
  assert.equal(q.size, 0);
  h.play('crit'); step(); step(); h.stop();
  assert.equal(q.size, 0);
});

test('不传东西的那一份:没有 wx 时安静,有 wx 时用全局的', () => {
  assert.equal(haptic.play('grab'), false);
  // 单开一个进程放全局 wx,用真时钟走完整串;进程能自己退出,也说明没有定时器剩下
  const script = `global.wx = { vibrateShort(o) { console.log(o.type); } };
    const h = require(${JSON.stringify(require.resolve('../haptic.js'))}); h.play('luck');`;
  const out = execFileSync(execPath, ['-e', script], { encoding: 'utf8', timeout: 10000 });
  assert.deepEqual(out.trim().split('\n'), ['medium', 'heavy', 'heavy']);
});

test('乱点一万次:没有定时器漏掉,两次调用不会同名挤在 40 毫秒内', () => {
  const { h, clock } = setup();
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const last = {};
  for (let i = 0; i < 10000; i++) {
    const n = NAMES[Math.floor(rnd() * NAMES.length)];
    if (h.play(n)) { assert.ok(!(clock.now() - last[n] < 40), n); last[n] = clock.now(); }
    assert.ok(clock.pending() <= 1);
    if (rnd() < 0.05) { h.stop(); assert.equal(clock.pending(), 0); }
    clock.run(Math.floor(rnd() * 60));
  }
  clock.run(1000);
  assert.equal(clock.pending(), 0);
  assert.ok(NAMES.every((n) => TABLE[n].length === EXPECT[n].length));
});

test('音高级数换成播放速度交给声音:一级比一级快,扣的变慢,没给就是 1,不出手机认的 0.5～2', () => {
  const { h, clock } = setup(), rate = [];
  h.onCue((n, r) => rate.push(r));
  for (const s of [undefined, -1, 0, 1, 7, 8, 30, -30]) { h.play('tick', s); clock.run(100); }
  assert.equal(rate[0], 1); assert.equal(rate[2], 1); assert.ok(rate[1] < 1 && rate[1] > 0.9); assert.ok(rate[4] > rate[3] && rate[3] > 1); assert.deepEqual(rate.slice(5), [2, 2, 0.5]);
});
