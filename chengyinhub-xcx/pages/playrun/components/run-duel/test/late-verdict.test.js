'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { rig } = require('./rig.js'), { createServer } = require('../demo.js');
const { withCanvas } = require('../parts.js'), { BIG } = require('../engine/beat.js');
const saved = [global.Component, global.Behavior];
let def;
global.Component = d => { def = d; };
global.Behavior = d => d;
try { require('../index.js'); } finally { [global.Component, global.Behavior] = saved; }

async function opening(t, elapsed, { reduced = false, n = 13, clue = true, action, pauseAt } = {}) {
  const server = createServer({ kind: 'first', dice: [n], clueText: '合成物件' });
  const events = [], x = rig({
    kind: 'first', look: 'paper', gl: false, reduced, run: server.state(),
    net(type, p) {
      const run = server.act(type, p);
      if (!clue) run.clue = null;
      return { run };
    },
    playWin(q) {
      if (elapsed != null) {
        const now = x.base.now, lag = q.at + elapsed - now();
        x.base.now = () => now() + lag;
      }
      return withCanvas(q.canvas2d).playWin(q);
    }
  });
  t.after(() => x.free());
  const flow = x.s.flow, time = () => x.clock.now() - flow.landed, hand = flow.handoff;
  flow.handoff = () => { events.push(['hand', time()]); hand(); };
  // 走组件的大字样式切换。每帧检查一次 20 毫秒的定时器，所有时刻都从落定算。
  let timer;
  const box = {
    data: { reduced, big: null }, _v: {},
    _later(fn, ms) { timer = { fn, at: time() + ms }; },
    setData(p) {
      if (p.big) this.data.big = p.big;
      else this.data.big.cls = p['big.cls'];
      assert.equal(this.data.big.w, n === 13 ? '你赢了！' : '你输了');
      assert.equal(this.data.big.s, n + ' 比 11');
      assert.equal(this.data.reduced, reduced);
      if (p.big && !p.big.cls.includes(' off') && !reduced) {
        assert.equal(p.big.still, !p.big.cls.includes(' pre'));
      }
      events.push([this.data.big.cls.split(' ')[1] || 'visible', time()]);
    }
  };
  const push = x.sets.push.bind(x.sets);
  x.sets.push = p => { if (p.big) def.methods._show.call(box, { big: p.big }); return push(p); };
  await x.until('wait');
  flow.cast();
  if (pauseAt != null) {
    assert.equal(await x.until('sum'), 'sum');
    // 停在下一帧的 flow.tick 之前。与 playWin 内停顿共用落定时钟。
    const now = x.base.now, lag = pauseAt - time() - 16;
    x.base.now = () => now() + lag;
  }
  assert.equal(await x.until('show'), 'show');
  if (action === 'cancel') x.s.hand.up(true);
  if (action === 'back' || action === 'free') x.s[action]();
  for (let ms = 0; ms < 4000; ms += 16) {
    await x.go(16);
    if (timer && time() >= timer.at) { timer.fn(); timer = null; }
  }
  const exit = action === 'back' || action === 'free';
  assert.equal(x.sent.length, 1);
  assert.equal(x.wins.length, 1);
  assert.equal(x.done.length, exit ? 0 : 1);
  assert.equal(events.filter(([k]) => k === 'hand').length, clue ? 1 : 0);
  if (exit) return;
  assert.equal(x.done[0][1].ok, n === 13);
  events.push(['done', x.done[0][0] - flow.landed]);
  t.diagnostic(JSON.stringify(events));
  assert.equal(new Set(events.map(([k]) => k)).size, events.length);
  return Object.fromEntries(events);
}

for (const reduced of [false, true]) {
  test('开局正常时序 ' + reduced, async t => {
    const v = await opening(t, undefined, { reduced });
    assert.deepEqual(v, reduced ? { visible: 128, off: 1664, hand: 1824, done: 1872 }
      : { pre: 192, visible: 224, off: 1728, hand: 2272, done: 2272 });
  });
  for (const ms of reduced ? [1699, 1700] : [2085, 2086]) test('首帧交接前后 ' + ms, async t => {
    const v = await opening(t, ms, { reduced, action: 'cancel' });
    assert.ok(v.visible < v.off && v.off <= v.done);
    assert.ok(v.off - (v.pre ?? v.visible) >= 360);
    assert.ok(readable(v) >= 360);
    assert.ok(v.done >= 2686 && v.done + 1264 <= 4000);
  });
}

for (const at of [945, 946, 947, 1100]) test('落定后剩余展示时间 ' + at, async t => {
  const v = await opening(t, at - 180);
  assert.equal(v.pre, at);
  const hide = Math.min(at + 1540, 2686 - 200);
  assert.ok(v.visible < v.off && v.off >= hide && v.off < hide + 16);
  assert.ok(v.done >= hide + 200 && v.done + 1264 <= 4000);
});

for (const n of [4, 13]) test('没有物件仍展示结果 ' + n, async t => {
  const v = await opening(t, 3012, { n, clue: false });
  assert.ok(v.visible < v.off && v.off <= v.done && v.done <= 4000);
});

for (const action of ['back', 'free']) test('留屏时退出 ' + action, t => opening(t, 2086, { action }));

// index.wxss：大字 340，分数延后 120 再过渡 300。两行都到位才开始计时。
function readable(v) {
  const ready = v.visible + (v.pre == null ? 0 : Math.max(340, 120 + 300));
  return v.off - ready;
}

for (const at of [946, 947, 1819, 1820, 2264, 2265, 2266, 2267]) {
  test('调度前停到落定后 ' + at, async t => {
    const v = await opening(t, undefined, { pauseAt: at });
    assert.equal(v.pre ?? v.visible, at);
    assert.ok(v.done + 1264 <= 4000);
    assert.ok(v.off <= v.done);
    if (at <= 947) assert.ok(readable(v) >= 1000);
    else {
      assert.equal(v.visible, at);
      assert.ok(readable(v) >= 2686 - at);
    }
  });
}

test('只在留给横幅的时间不足时直接显示两行', async t => {
  const normal = await opening(t, 1446 - 180);
  const short = await opening(t, 1447 - 180);
  assert.equal(normal.pre, 1446);
  assert.equal(short.visible, 1447);
  assert.ok(readable(short) >= 1200);
  assert.ok(short.done + 1264 <= 4000);
});

// 晚得过了时限（掷完切出去几秒再回来）：结果至少停够点了快进那么久。有物件的时限是 2686，没有的是 4000。
for (const [n, clue, at] of [[13, true, 2600], [13, true, 2700], [13, true, 6000], [4, false, 3900], [4, false, 6000]]) {
  test('过了时限不一闪而过 ' + at + ' 点数 ' + n, async t => {
    const v = await opening(t, undefined, { pauseAt: at, n, clue });
    assert.equal(v.visible, at);
    assert.ok(readable(v) >= BIG.fast, '只停了 ' + readable(v));
    assert.ok(v.done <= at + BIG.fast + BIG.out, '收得太慢 ' + v.done);
  });
}
