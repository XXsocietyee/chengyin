const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ROOT = path.resolve(__dirname, '../..');
const BALL = 'pages/playkit/components/playkit-ballshake/index';
const STAGE = 'pages/playkit/components/play-stage/index';

// Load both production components. The view host preserves keyed child instances,
// so a stopped old stage can still deliver its captured callbacks in negative controls.
const GK_RESULT = {
  ok(c, t) { c.setData({ gres: { ok: true, t: String(t || ''), fade: false } }); },
  bad(c, t) { c.setData({ gres: { ok: false, t: String(t || ''), fade: false } }); },
  reset(c) { if (c.data.gres) c.setData({ gres: null }); }, clearTimers() {},
};
function host(options = {}) {
  let now = 1000, serial = 0, stage;
  const tasks = new Map(), history = [], listeners = new Set(), removed = [], starts = [], events = [], toasts = [];
  const timer = (fn, ms, repeat) => { const id = ++serial; const t = { id, fn, due: now + ms, ms, repeat }; tasks.set(id, t); history.push(t); return id; };
  const wx = {
    getSystemInfoSync: () => ({ windowWidth: 375, windowHeight: 700 }),
    onAccelerometerChange(fn) { listeners.add(fn); if (options.listenThrow) throw Error('listen'); },
    offAccelerometerChange(fn) { removed.push(fn); listeners.delete(fn); },
    startAccelerometer(arg) { starts.push(arg); if (options.startThrow) throw Error('start'); if (options.syncFail) arg.fail(); },
    stopAccelerometer() {},
  };
  if (options.missingStart) delete wx.startAccelerometer;
  if (options.missingListen) delete wx.onAccelerometerChange;
  if (options.missingOff) delete wx.offAccelerometerChange;
  if (options.missingStop) delete wx.stopAccelerometer;
  function load(file) {
    let def;
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, file + '.js'), 'utf8'), {
      Component: x => { def = x; }, require: name => name === '../../utils/stage-verdict.js' ? require('../../pages/playkit/utils/stage-verdict.js') : name.endsWith('/motion-scale.js') ? require('../../pages/playkit/utils/motion-scale.js') /* MOTION-GAMES 慢放钩子 */ : name.endsWith('/sensor-contract.js') ? require('../../pages/play/utils/sensor-contract.js') : name.endsWith('/play-shake.js') ? require('../../pages/playkit/utils/play-shake.js') /* L02-031:共用传感器 */ : name.endsWith('/toast.js') ? title => toasts.push({title}) : name.endsWith('/gk-result.js') ? GK_RESULT /* 2026-12-08 kitsB: 原型 KIT.shake 撞够了走结果行(utils/gk-result.js);替身不带定时器,只记 gres */ : ({ haptic() {}, ok() {}, bad() {} }), wx,
      Date: { now: () => now }, Math, Number,
      setTimeout: (fn, ms) => timer(fn, ms, false), clearTimeout: id => tasks.delete(id),
      setInterval: (fn, ms) => timer(fn, ms, true), clearInterval: id => tasks.delete(id),
    }, { filename: file });
    return def;
  }
  const ballDef = load(BALL), stageDef = load(STAGE);
  const keyed = /wx:for="{{stageKeys}}"[\s\S]*?wx:key="\*this"/.test(fs.readFileSync(path.join(ROOT, BALL + '.wxml'), 'utf8'));
  function instance(def, props) {
    const data = {};
    for (const [k, v] of Object.entries(def.properties)) data[k] = v.value;
    Object.assign(data, JSON.parse(JSON.stringify(def.data)), props);
    return Object.assign({ data, setData(patch, cb) { Object.assign(data, patch); if (cb) cb(); } }, def.methods);
  }
  const ball = instance(ballDef, { show: true, timed: true, seconds: 12, ...options.props });
  function mount() {
    const key = ball.data.stageKeys ? ball.data.stageKeys[0] : 0;
    const child = instance(stageDef, { show: true, limitSeconds: ball.data.timed ? ball.data.seconds : 0, calibrateLabel: '校准', reducedMotion: true });
    child.triggerEvent = (name, detail) => {
      const e = { detail, currentTarget: { dataset: { stageKey: key } } };
      if (name === 'run') ball.onRun(e);
      if (name === 'verdict') ball.onVerdict(e);
      if (name === 'back') ball.onClose(e);
    };
    stage = child;
    return child;
  }
  mount();
  ball.selectComponent = () => stage;
  ball.triggerEvent = (name, detail) => events.push({ name, detail });
  ball.setData = (patch, cb) => {
    const old = ball.data.stageKeys && ball.data.stageKeys[0];
    Object.assign(ball.data, patch);
    if (keyed && ball.data.stageKeys && old !== ball.data.stageKeys[0]) mount();
    if (cb) cb();
  };
  function tick(ms) {
    const end = now + ms;
    let count = 0;
    while (true) {
      const next = [...tasks.values()].filter(t => t.due <= end).sort((a,b) => a.due - b.due || a.id - b.id)[0];
      if (!next) break;
      if (++count > 100000) throw Error('timer loop');
      now = next.due;
      if (next.repeat) next.due += next.ms; else tasks.delete(next.id);
      next.fn();
    }
    now = end;
  }
  return { ball, ballDef, wx, tasks, history, listeners, removed, starts, events, toasts, tick,
    get stage() { return stage; },
    run() { ball.onStart(); stage.onCalibrated(); stage.onCountedIn(); },
    sample(value) { for (const fn of [...listeners]) fn(value); },
    interrupt(kind) {
      if (kind === 'hide') ballDef.pageLifetimes.hide.call(ball);
      if (kind === 'close') ball.onClose();
      if (kind === 'false') { ball.data.show = false; ballDef.observers.show.call(ball, false); }
      if (kind === 'detach') ballDef.lifetimes.detached.call(ball);
    },
    resume(kind) {
      if (kind === 'false' || kind === 'close') { ball.data.show = true; ballDef.observers.show.call(ball, true); }
      if (kind === 'hide' && ballDef.pageLifetimes.show) ballDef.pageLifetimes.show.call(ball);
    },
    jump(ms) { now += ms; },
  };
}
const writes = h => h.events.filter(e => e.name === 'submit' || e.name === 'verdict');

test('local notice is visible after an interruption, not while awaiting or after authoritative completion', () => {
  const wxml = fs.readFileSync(path.join(ROOT, BALL + '.wxml'), 'utf8');
  assert.doesNotMatch(wxml, /撞击根据本机动作测量/);   // 2026-11-21 业主:不留系统说明行
  assert.match(wxml, /calibrate-label="拿成你打算玩的姿势"/);
  const condition = wxml.match(/wx:if="{{([^}]+)}}"[^>]*>{{localNotice}}/)[1];
  const visible = (state) => vm.runInNewContext(condition, state);
  const state = { localNotice: '动作读取已中断', awaitingResult: false, challenge: null };
  assert.equal(!!visible(state), true);
  for (const patch of [{ localNotice: '' }, { awaitingResult: true }, { challenge: { success: true } }, { challenge: { disabledReason: 'CHALLENGE_LIMIT' } }]) {
    assert.equal(!!visible({ ...state, ...patch }), false);
  }
});

test('explicit retry clears the notice only when a new keyed calibration can begin', () => {
  const h = host(); h.run(); h.interrupt('hide');
  const notice = h.ball.data.localNotice;
  assert.match(notice, /已中断.*重新校准/);
  h.ball.onStart(); assert.equal(h.ball.data.localNotice, notice);
  h.resume('hide'); assert.equal(h.ball.data.localNotice, notice);
  h.ball.onStart();
  assert.equal(h.ball.data.localNotice, '');
  assert.equal(h.stage.data.calibrating, true);
  assert.equal(h.ball.data.running, false);
  assert.equal(h.listeners.size, 0);
});

test('authoritative challenge completion clears a prior notice without submitting a local score', () => {
  const h = host(); h.run(); const oldFail = h.starts[0].fail; oldFail();
  assert.match(h.ball.data.localNotice, /方向键/);
  h.ball.data.challenge = { success: true };
  h.ballDef.observers.challenge.call(h.ball, h.ball.data.challenge);
  assert.equal(h.ball.data.localNotice, '');
  assert.equal(h.stage.data.verdict, 'win');
  oldFail(); assert.equal(h.ball.data.localNotice, '');
  assert.equal(writes(h).length, 0);
});

for (const kind of ['hide', 'close', 'false', 'detach']) {
  for (const phase of ['calibrate', 'count', 'run']) test(`${kind} interrupts ${phase}, stops real stage and emits no result`, () => {
    const h = host(); h.ball.onStart();
    if (phase !== 'calibrate') h.stage.onCalibrated();
    if (phase === 'run') h.stage.onCountedIn();
    const old = h.stage;
    h.interrupt(kind);
    assert.equal(h.ball.data.running, false);
    assert.match(h.ball.data.localNotice, /已中断.*重新校准/);
    assert.equal(h.listeners.size, 0);
    assert.equal(h.tasks.size, 0);
    assert.equal(old.data.calibrating, false);
    assert.equal(old.data.countingIn, false);
    // Force callbacks even though timer cancellation succeeded.
    old.onCalibrated(); old.onCountedIn(); old.failByTime(); h.tick(20000);
    assert.equal(writes(h).length, 0);
    assert.equal(h.ball.data.running, false);
    assert.equal(h.listeners.size, 0);
  });
}
for (const kind of ['hide', 'close', 'false']) test(`${kind}: original start control can retry; old stage/sensor/failure cannot affect retry`, () => {
  const h = host(); h.run();
  const oldStage = h.stage, oldListener = [...h.listeners][0], oldFail = h.starts[0].fail;
  h.interrupt(kind); h.resume(kind); h.run();
  assert.equal(h.ball.data.running, true);
  assert.notEqual(h.stage, oldStage);
  oldListener({ x: 500, y: 500 }); oldFail(); oldStage.onCountedIn(); oldStage.fail(true); oldStage.onBack();
  assert.equal(h.ball.data.running, true);
  assert.equal(h.listeners.size, 1);
  assert.equal(writes(h).length, 0);
  assert.equal(h.events.filter(e => e.name === 'start').length, 2);
});
// 真机 1219 z24:读不到倾斜不再中断这一局 —— 放掉传感器、倾斜归零,改用方向键推球;仍报一次 readfail(跳过听服务端)
const buttonsMode = (h) => {
  assert.equal(h.ball.data.running, true); assert.equal(h.ball._attempt.buttons, true);
  assert.equal(h.listeners.size, 0); assert.equal(writes(h).length, 0);
  assert.equal(h.toasts.length, 1); assert.match(h.ball.data.localNotice, /读不到手机倾斜.*方向键/);
  assert.equal(h.events.filter(e => e.name === 'readfail').length, 1);
};
for (const option of ['missingStart','missingListen','missingOff','missingStop','startThrow','listenThrow','syncFail']) test(`${option}: falls back to arrow keys, no listener survives, no verdict`, () => {
  const h = host({ [option]: true });
  assert.doesNotThrow(() => h.run());
  buttonsMode(h);
  h.interrupt('hide'); assert.equal(h.tasks.size, 0); assert.equal(h.listeners.size, 0);
});
test('async start failure falls back to arrow keys and the arrows move the ball', () => {
  const h = host(); h.run(); h.starts[0].fail();
  buttonsMode(h);
  const x0 = h.ball._x;
  h.ball.onNudge({ currentTarget: { dataset: { ax: '1', ay: '0' } } }); h.tick(160);
  assert.ok(h.ball._x > x0 + 5, 'pushed right');
  assert.notEqual(h.ball.data.ball.x, Math.round(x0));
  h.starts[0].fail(); assert.equal(h.toasts.length, 1, 'a late duplicate fail is ignored');
});
test('arrows move the ball before the first sensor frame arrives', () => {
  const h = host(); h.run();
  const x0 = h.ball._x;
  h.ball.onNudge({ currentTarget: { dataset: { ax: '-1', ay: '0' } } }); h.tick(160);
  assert.ok(h.ball._x < x0 - 5); assert.equal(h.ball._attempt.buttons, undefined);
});
test('first frame watchdog and malformed frames fall back to arrow keys', () => {
  for (const value of [undefined, {}, {x:true,y:0}, {x:'1',y:0}, {x:NaN,y:0}, {x:0,y:Infinity}, {x:[],y:0}]) {
    const h = host(); h.run(); h.sample(value); h.tick(3500);
    buttonsMode(h);
    assert.equal(h.ball._tx, 0); assert.equal(h.ball._ty, 0);
  }
});
test('valid zero sample calibrates; a stalled stream drops the tilt and continues on arrow keys', () => {
  const h = host(); h.run(); h.sample({x:0,y:0});
  assert.equal(h.ball._zero.x, 0); assert.equal(h.ball._zero.y, 0);
  h.sample({x:1,y:1}); assert.notEqual(h.ball._tx, 0);
  h.jump(3500); h.ball._step();
  buttonsMode(h); assert.equal(h.ball._tx, 0); assert.equal(h.ball._ty, 0);
});
test('invalid frames do not refresh watchdog after valid stream', () => {
  const h = host(); h.run(); h.sample({x:0,y:0}); h.tick(2000);
  h.sample({x:0,y:'0'}); h.tick(1500);
  buttonsMode(h);
});
test('normal finite frames score and submit unchanged payload exactly once', () => {
  const h = host({props:{goal:1,challenge:{},sharedChallenge:true}}); h.run(); h.sample({x:0,y:0});
  h.ball._x = 0; h.ball._vx = -5; h.ball._step();
  const submit = h.events.filter(e=>e.name==='submit');
  assert.equal(submit.length,1); assert.equal(submit[0].detail.hits,1); assert.equal(submit[0].detail.passed,undefined);
  assert.deepEqual(Object.keys(submit[0].detail).sort(),['hits']);
  h.ball.onSubmitHits(); assert.equal(h.events.filter(e=>e.name==='submit').length,1);
  assert.equal(h.ball.data.awaitingResult,true);
  h.interrupt('hide'); h.resume('hide'); h.ball.onStart();
  assert.equal(h.ball.data.awaitingResult,true); assert.equal(h.events.filter(e=>e.name==='start').length,1);
});
test('real visible deadline submits partial hits with existing fail protocol', () => {
  const h = host({props:{seconds:3,challenge:{},sharedChallenge:true}}); h.run(); h.sample({x:0,y:0}); h.tick(3060);
  const submit=h.events.filter(e=>e.name==='submit'); assert.equal(submit.length,1); assert.equal(submit[0].detail.hits,1); // MOTION-GAMES 1209:原型球有 .05 的向下重力,3 秒里平放也会落到底边弹一次(之后速度不足 1.5 不再计) assert.equal(submit[0].detail.passed,undefined);
});
test('duplicate taps during calibration do not begin twice, challenge success/disabled block start', () => {
  const h=host(); h.ball.onStart(); const attempt=h.ball._attempt; h.ball.onStart(); assert.equal(h.ball._attempt,attempt);
  for(const challenge of [{success:true},{disabledReason:'不可开始'}]) { const b=host({props:{challenge}}); b.ball.onStart(); assert.equal(b.stage.data.calibrating,false); }
});
test('finite pure tilt calculation rejects coercible and malformed coordinates', () => {
  const h=host();
  for(const x of [true,'1',[],{},NaN,Infinity]) { const a=h.ball._tiltAccel({x,y:0},{x:0,y:0}); assert.equal(a.gx,0); assert.equal(a.gy,0); }
  // MOTION-GAMES 1209:原型 TILT = 角度 / 25°,夹在 ±1;撞边须反弹后速度 > 1.5 才算一次,所以下面的用例都给球一个朝墙的速度
  assert.equal(h.ball._tiltAccel({x:0,y:1},{x:0,y:0}).gy,1); assert.ok(Math.abs(h.ball._tiltAccel({x:0,y:.2},{x:0,y:0}).gy - .2/Math.sin(25*Math.PI/180)) < 1e-9);
});
test('finished free-play retry also replaces old stage and ignores its queued callbacks', () => {
  const h=host({props:{goal:1}}); h.run(); h.sample({x:0,y:0}); const old=h.stage, fail=h.starts[0].fail;
  h.ball._x = 0; h.ball._vx = -5; h.ball._step(); const count=writes(h).length;
  fail(); assert.equal(h.toasts.length,0);
  h.run(); assert.notEqual(h.stage,old); old.fail(true); old.onCountedIn();
  assert.equal(h.ball.data.running,true); assert.equal(writes(h).length,count); assert.equal(h.listeners.size,1);
});
test('UNKNOWN awaiting result survives every interruption and show transition', () => {
  for(const kind of ['hide','close','false','detach']) {
    const h=host({props:{challenge:{},sharedChallenge:true}}); h.run(); h.sample({x:0,y:0}); h.ball.onSubmitHits();
    h.interrupt(kind); h.resume(kind); h.ball.onStart();
    assert.equal(h.ball.data.awaitingResult,true); assert.equal(h.events.filter(e=>e.name==='submit').length,1); assert.equal(h.events.filter(e=>e.name==='start').length,1);
    assert.equal(h.ball.data.localNotice, '');
  }
});
test('queued old physics/watchdog callbacks do not touch next attempt', () => {
  const h=host(); h.run(); h.sample({x:0,y:0}); const old=h.history.map(t=>t.fn);
  h.interrupt('hide'); h.resume('hide'); h.run(); h.sample({x:0,y:0});
  const before=JSON.stringify(h.ball.data); for(const fn of old) fn();
  assert.equal(JSON.stringify(h.ball.data),before); assert.equal(h.ball.data.running,true); assert.equal(h.listeners.size,1);
});
test('ongoing healthy stream renews watchdog beyond 3.5 seconds and manual partial submit remains valid', () => {
  const h=host({props:{sharedChallenge:true,challenge:{}}}); h.run();
  for(let i=0;i<5;i++){h.sample({x:0,y:0}); h.tick(1000);}
  assert.equal(h.ball.data.running,true); h.ball.onSubmitHits();
  const submit=h.events.filter(e=>e.name==='submit'); assert.equal(submit.length,1); assert.equal(submit[0].detail.passed,undefined);
  assert.equal(h.listeners.size,0); assert.equal(h.tasks.size,0);
});
test('current challenge success/disabled readback cancels active work without submitting local result', () => {
  for(const challenge of [{success:true},{disabledReason:'CHALLENGE_LIMIT'}]) {
    const h=host(); h.run(); h.ball.data.challenge=challenge; h.ballDef.observers.challenge.call(h.ball,challenge);
    assert.equal(h.ball.data.running,false); assert.equal(h.listeners.size,0); assert.equal(h.tasks.size,0); assert.equal(writes(h).length,0);
    if(challenge.success) assert.equal(h.stage.data.verdict,'win');
    h.ball.onStart(); assert.equal(h.events.filter(e=>e.name==='start').length,1);
  }
});
test('a frame arriving after an expired gap does not revive tilt; the run continues on arrow keys', () => {
  for(const first of [true,false]) {
    const h=host(); h.run(); if(!first) h.sample({x:0,y:0}); h.jump(3500); h.sample({x:1,y:1});
    buttonsMode(h); assert.equal(h.ball._tx,0);
  }
});
test('submitted UNKNOWN ignores a late stage failure without forwarding another verdict', () => {
  const h=host({props:{challenge:{},sharedChallenge:true}}); h.run(); h.sample({x:0,y:0}); h.ball.onSubmitHits();
  const before=writes(h).length; h.stage.fail(true); h.starts[0].fail();
  assert.equal(writes(h).length,before); assert.equal(h.ball.data.awaitingResult,true);
});
test('a close blocks a queued start tap until the original entry opens the component again', () => {
  const h=host(); h.run(); h.ball.onClose(); h.ball.onStart(); assert.equal(h.ball._attempt,null);
  h.resume('close'); h.run(); assert.equal(h.ball.data.running,true);
});
// 真机 1219 z24:方向键也是正经玩法 —— 没有新鲜读数也照常交撞击数(真伪由服务端按经过时间封顶),交一次就停
for (const mode of ['manual-before-first-frame', 'three-second-deadline-before-first-frame', 'manual-after-expired-frame', 'stage-before-delayed-watchdog']) test(`${mode}: submits the hits once without a fresh measurement`, () => {
  const h = host({props:{seconds:3,challenge:{},sharedChallenge:true}}); h.run();
  if (mode.includes('expired') || mode === 'stage-before-delayed-watchdog') { h.sample({x:0,y:0}); h.jump(3500); }
  if (mode.startsWith('manual')) h.ball.onSubmitHits();
  else if (mode.startsWith('three-second')) h.tick(3060);
  else h.stage.failByTime();
  const submit = h.events.filter(e => e.name === 'submit');
  assert.equal(submit.length,1); assert.deepEqual(Object.keys(submit[0].detail),['hits']);
  assert.equal(h.ball.data.running,false);
  assert.equal(h.ball.data.awaitingResult,true);
  assert.equal(h.listeners.size,0);
  assert.equal(h.tasks.size,0);
});

// DOC2 FXA:弹球同口径 —— 开表后服务端新发的号随撞击数交,旧号/没有号就不带。
const { serverPayload } = require('../../pages/play/utils/playkit-view.js');
const plain = x => JSON.parse(JSON.stringify(x)); // vm 里造的对象跨 realm,按值比
test('ballshake submits the attemptId issued after this run started, never the stale one', () => {
  const h = host({props:{goal:1,attemptId:11}}); h.run(); h.sample({x:0,y:0});
  assert.equal(h.events.filter(e=>e.name==='start').length,1);
  h.ball.data.attemptId = 33;                    // START_CHALLENGE 回包刷新 kit.attemptId
  h.ball._x = 0; h.ball._vx = -5; h.ball._step();
  const detail = h.events.find(e=>e.name==='submit').detail;
  assert.equal(detail.attemptId,33);
  assert.deepEqual(plain(serverPayload('ballshake','submit',detail)),{hits:1,attemptId:33});
  const stale = host({props:{goal:1,attemptId:11}}); stale.run(); stale.sample({x:0,y:0});
  stale.ball._x = 0; stale.ball._vx = -5; stale.ball._step();
  const legacy = stale.events.find(e=>e.name==='submit').detail;
  assert.deepEqual(Object.keys(legacy).sort(),['hits']);
  assert.deepEqual(plain(serverPayload('ballshake','submit',legacy)),{hits:1});
});

// 2026-12-08 kitsB: 原型 KIT.shake —— 本机撞够了是 api.ok('撞够了 N 次') 的结果行(绿勾 + 一句 + 继续),不弹整屏判定,限时也一并收掉
test('local goal reached shows the prototype result row, stops the stage deadline, and 继续 closes', () => {
  const wxml0 = fs.readFileSync(path.join(ROOT, BALL + '.wxml'), 'utf8');
  const h = host({ props: { goal: 1 } }); h.run(); h.sample({ x: 0, y: 0 });
  h.ball._x = 0; h.ball._vx = -5; h.ball._step();
  assert.equal(h.stage.data.verdict, 'win', '台面照常记判定(self-result 只是不盖判定屏)');
  assert.equal(h.ball.data.gres.ok, true); assert.equal(h.ball.data.gres.t, '撞够了 1 次');
  assert.deepEqual(writes(h).map(e => e.name), ['verdict', 'submit']);
  h.tick(20000); assert.equal(h.stage.data.verdict, 'win', '撞够之后限时到点不再判负');
  assert.match(wxml0, /self-result="{{gres\.ok === true}}"/);
  const wxml = wxml0;
  assert.match(wxml, /<cy-gk-mark[^>]*ok="{{gres\.ok}}"[^>]*size="big"/);
  assert.match(wxml, /wx:if="{{gres\.ok}}" catchtap="onContinue"[\s\S]*?>继续</);
  h.ball.onContinue();
  assert.equal(h.ball.data.gres, null); assert.equal(h.events.filter(e => e.name === 'close').length, 1);
});

// 真机 1219 z24(Q43):官方 wx.onAccelerometerChange「接口调用后会自动开始监听」—— 共用传感器先 start(game)再挂监听;
// 同步回 fail 时不再挂监听。整局只用方向键也能撞够、交上去。
test('shared accelerometer starts before it listens; a synchronous fail never registers the listener', () => {
  const { holdAccelerometer } = require('../../utils/play-shake.js');
  const calls = [];
  const api = { startAccelerometer(o) { calls.push('start:' + o.interval); }, onAccelerometerChange() { calls.push('on'); },
    offAccelerometerChange() { calls.push('off'); }, stopAccelerometer() { calls.push('stop'); } };
  const release = holdAccelerometer(api, () => {}); release();
  assert.deepEqual(calls, ['start:game', 'on', 'off', 'stop']);
  const calls2 = []; let failed = 0;
  const api2 = { startAccelerometer(o) { calls2.push('start'); o.fail(); }, onAccelerometerChange() { calls2.push('on'); },
    offAccelerometerChange() {}, stopAccelerometer() { calls2.push('stop'); } };
  holdAccelerometer(api2, () => {}, () => { failed++; });
  assert.deepEqual(calls2, ['start', 'stop']); assert.equal(failed, 1);
});
test('arrows alone reach the goal after the sensor fails and submit the hits once', () => {
  const h = host({ props: { goal: 6, timed: false } }); h.run(); h.starts[0].fail();
  const dirs = [['1','0'],['-1','0'],['0','-1'],['0','1']];
  for (let i = 0; i < 400 && !h.events.some(e => e.name === 'submit'); i++) {
    const [ax, ay] = dirs[i % 4]; h.ball.onNudge({ currentTarget: { dataset: { ax, ay } } }); h.tick(300);
  }
  const submit = h.events.filter(e => e.name === 'submit');
  assert.equal(submit.length, 1); assert.ok(submit[0].detail.hits >= 6);
  assert.equal(h.ball.data.gres.ok, true); assert.equal(h.listeners.size, 0);
});

// 真机 z28 Q56(DevTools 9515 复现):会话回包让页面整块重设 playKit,show 同值再触发一次观察者(官方:值没变也触发)。
// 原来每次都 running:false、球回中心,这一局却还在跑 → 方向键全落空。走真点击处理器(onNudge + wxml 上的 data-ax/ay)。
test('a same-value show re-fire from a session reply does not strand the run; real arrow taps keep moving the ball', () => {
  const wxml = fs.readFileSync(path.join(ROOT, BALL + '.wxml'), 'utf8');
  const keys = [...wxml.matchAll(/<view class="bl__btn" data-ax="(-?\d)" data-ay="(-?\d)" bindtap="onNudge"/g)].map(m => [m[1], m[2]]);
  assert.deepEqual(keys, [['-1','0'],['0','-1'],['0','1'],['1','0']], '◀ ▲ ▼ ▶ 绑的是 bindtap="onNudge",数据在键上');
  const tapKey = (h, i) => h.ball.onNudge({ type: 'tap', currentTarget: { dataset: { ax: keys[i][0], ay: keys[i][1] } } });
  for (const sensor of ['ok', 'failed']) {
    const h = host({ props: { goal: 30, timed: false } });
    h.ballDef.observers.show.call(h.ball, true);                      // 打开这一站(show 假 → 真)
    tapKey(h, 3); h.stage.onCalibrated(); h.stage.onCountedIn();      // 第一下方向键 = 开局(原型没有「开始」)
    if (sensor === 'failed') h.starts[0].fail(); else h.sample({ x: 0, y: 0 });
    assert.equal(h.ball.data.running, true);
    h.ballDef.observers.show.call(h.ball, true);                      // START_CHALLENGE / readfail 回包:show 同值重来
    assert.equal(h.ball.data.running, true, sensor + ': 同值 show 不能把这一局停掉');
    const x0 = h.ball._x;
    for (let i = 0; i < 3; i++) { tapKey(h, 0); h.tick(120); }
    assert.ok(h.ball._x < x0 - 10, sensor + ': ◀ 把球往左推');
    assert.equal(h.ball.data.ball.x, Math.round(h.ball._x), sensor + ': 位置经 setData 画到台面上');
    assert.equal(h.events.filter(e => e.name === 'start').length, 1, '没有因为重设而再开一局');
  }
  // 真关掉再打开仍是一张新台面
  const h = host(); h.run(); h.ball.onClose(); h.resume('close');
  assert.equal(h.ball.data.running, false); assert.equal(h.ball.data.ball.x, Math.round(h.ball._w / 2));
});
