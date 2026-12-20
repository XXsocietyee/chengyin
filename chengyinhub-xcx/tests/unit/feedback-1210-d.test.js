'use strict';
// 车道 FEEDBACK 1210 · D(挑战 / 决定 / 营销 + 超时 / 抢跑 / 放弃):判对与判错的反馈照原型、每次都放。
// 原型:prototype/web/src/world/games.js gameApi(:71-80)、KIT.react / stopwatch(:173-176、:204-207)、dice3d.js landed → finish(:319-343)、games.css .gres(:38-39、:329-331)。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const KIT = 'pages/playkit/components/';
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const judgeHaptic = require('../../pages/playkit/utils/judge-haptic.js');

function load(rel) {
  let def = null;
  const prevC = global.Component, prevB = global.Behavior;
  global.Behavior = (b) => b; global.Component = (d) => { def = d; };
  const file = path.join(ROOT, rel);
  delete require.cache[require.resolve(file)];
  try { require(file); } finally { global.Component = prevC; global.Behavior = prevB; }
  return def;
}
/** 假定时器:收着,按时长从短到长放 */
function fakeTimers() {
  const real = { s: global.setTimeout, c: global.clearTimeout };
  let seq = 0; const q = new Map();
  global.setTimeout = (fn, ms) => { q.set(++seq, { fn, ms: ms || 0 }); return seq; };
  global.clearTimeout = (id) => { q.delete(id); };
  return {
    pending: () => [...q.values()].map((t) => t.ms),
    run(upTo) { [...q.entries()].filter(([, t]) => t.ms <= upTo).sort((a, b) => a[1].ms - b[1].ms).forEach(([id, t]) => { if (q.delete(id)) t.fn(); }); },
    restore() { global.setTimeout = real.s; global.clearTimeout = real.c; },
  };
}
/** 震动替身:wx.vibrateShort 记下类型 */
function fakeWx() {
  const prev = global.wx; const buzz = [];
  global.wx = { vibrateShort: (o) => { buzz.push(o.type); } };
  judgeHaptic.reset();
  return { buzz, restore() { global.wx = prev; judgeHaptic.reset(); } };
}
function stageSpy() {
  const calls = [];
  return {
    calls, data: { triesLeft: 0, verdict: '' },
    win(t, o) { calls.push(['win', t, o || null]); this.data.verdict = 'win'; },
    fail(t) { calls.push(['fail', t]); },
    ring(bad) { calls.push(['ring', !!bad]); },
    nudge() { calls.push(['nudge']); },
    miss() { return false; },
    begin() {}, _stopAll() {},
  };
}
function inst(def, data, stage) {
  return Object.assign({
    data: Object.assign({}, def.data, data),
    setData(p, cb) { Object.keys(p).forEach((k) => { if (k.indexOf('.') < 0) this.data[k] = p[k]; else { const [a, b] = k.split('.'); this.data[a] = Object.assign({}, this.data[a], { [b]: p[k] }); } }); if (cb) cb(); },
    selectComponent: (sel) => (sel === '#cy-play-stage' ? stage : null),
    triggerEvent() {},
  }, def.methods);
}
function ruleBody(css, sel) {
  const i = css.indexOf(sel + ' {');
  assert.ok(i >= 0, 'missing rule ' + sel);
  return css.slice(css.indexOf('{', i) + 1, css.indexOf('}', i));
}

/* ---------- 结果行入场 + 淡出(原型 .gres animation:gkIn .4s;.gres.fade opacity 0 / .45s) ---------- */
const WRAPS = [['steps', 'sp'], ['reaction', 'rk'], ['ballshake', 'bl'], ['quiethold', 'qt'], ['shout', 'sh'], ['countdown', 'oc'], ['stopwatch', 'sw'], ['typein', 'ti']];

const SKY_NOFILL = ['steps', 'reaction', 'quiethold', 'shout', 'stopwatch', 'typein'];

test('自定的结果行:入场是原型 gkIn(.4s ease、上浮 12px、blur 6px),fill 只到 backwards —— 不压住同一节点上的淡出', () => {
  for (const [k, c] of WRAPS) {
    const css = read(KIT + 'playkit-' + k + '/index.wxss');
    const body = ruleBody(css, '.' + c + '__res.pk-in');
    assert.match(body, /animation-duration: \.4s;/, k);
    assert.match(body, /animation-timing-function: ease;/, k);
    /* Skyline 的 animation-fill-mode 一律按 forwards(skyline/wxss.html):这几个不再写 backwards(pk-in 末帧 = 基础态);
       淡出在外层 __fade(quiethold / shout / typein),或 __res--fade 同时摘掉动画(reaction / stopwatch),steps 只有判对不淡出 */
    if (SKY_NOFILL.includes(k)) assert.doesNotMatch(body, /animation-fill-mode/, k);
    else assert.match(body, /animation-fill-mode: backwards;/, k);
    assert.match(body, /--pk-in-y: 23rpx;/, k);
    assert.match(body, /--pk-in-f: blur\(6px\);/, k);
    assert.doesNotMatch(body, /animation-name|animation:/, k + ':不改动画名,减弱动态的 .pk--reduced .pk-in { animation: none } 照样关得掉');
    const wxml = read(KIT + 'playkit-' + k + '/index.wxml');
    assert.match(wxml, new RegExp('class="' + c + '__res pk-in'), k + ' 结果行挂着 pk-in');
  }
  for (const k of ['diceroll', 'journey-check']) {
    const body = ruleBody(read(KIT + 'playkit-' + k + '/index.wxss'), '.gk-res.pk-in');
    assert.match(body, /animation-duration: \.4s;[\s\S]*animation-fill-mode: backwards;/, k);
  }
});

test('抢跑「太早了」/ 没停准「差了 X 秒」:淡出类与 pk-in 在同一节点,backwards 让 2.2s 的淡出真的看得见', () => {
  for (const [k, c] of [['reaction', 'rk'], ['stopwatch', 'sw']]) {
    const wxml = read(KIT + 'playkit-' + k + '/index.wxml');
    assert.match(wxml, new RegExp('class="' + c + '__res pk-in \\{\\{gres\\.fade \\? \'' + c + '__res--fade\' : \'\'\\}\\}"'), k);
    const css = read(KIT + 'playkit-' + k + '/index.wxss');
    assert.match(ruleBody(css, '.' + c + '__res--fade'), /opacity: 0;/, k);
    assert.match(ruleBody(css, '.' + c + '__res--fade'), /animation: none;/, k + ':淡出时摘掉 pk-in,Skyline 的 forwards 末帧不再压住 opacity');
    assert.match(ruleBody(css, '.' + c + '__res'), /transition: opacity \.45s ease;/, k);
  }
});

/* ---------- 反复判错:✗ 每次重新显出(原型 api.bad 先删旧行再追加) ---------- */
test('变色就点:连着抢跑,每一次都 重震 + 台面 nudge(红波 + 红圈)+ ✗ 换号重显,色块当下回到「等它变色…」', () => {
  const t = fakeTimers(); const w = fakeWx();
  const realNow = Date.now; let now = 50000; Date.now = () => now;
  try {
    const def = load(KIT + 'playkit-reaction/index.js');
    const st = stageSpy();
    const vm = inst(def, { show: true, rounds: 3, goalMs: 320, autoArm: true }, st);
    assert.match(read(KIT + 'playkit-reaction/index.wxml'), /<cy-gk-mark class="rk__res-m" ok="\{\{gres\.ok\}\}" size="big" seq="\{\{badN\}\}" \/>/);
    vm._arm();
    assert.equal(vm.data.phase, 'wait');
    vm.onTap();
    assert.equal(vm.data.badN, 1);
    assert.deepEqual([vm.data.gres.ok, vm.data.gres.t], [false, '太早了']);
    assert.equal(vm.data.phase, 'wait', '原型 arm():立刻重新等');
    now += 400;   // 隔 400ms 再抢跑(judge-haptic 判错去重窗口 300ms 只挡同一下的两处调用)
    vm.onTap();
    assert.equal(vm.data.badN, 2, '第二次抢跑:记号换号,✗ 再显一遍');
    assert.deepEqual(w.buzz, ['heavy', 'heavy'], '每次都震一下重的');
    assert.deepEqual(st.calls.filter((c) => c[0] === 'nudge').length, 2);
  } finally { Date.now = realNow; t.restore(); w.restore(); }
});

test('精准停表:没停准 = 重震 + nudge + ✗「差了 X 秒」;再来一次不当场撤掉那一句,再没停准时 ✗ 换号重显', () => {
  const t = fakeTimers(); const w = fakeWx();
  const realNow = Date.now;
  try {
    const def = load(KIT + 'playkit-stopwatch/index.js');
    const st = stageSpy();
    const vm = inst(def, { show: true, targetSeconds: 10, toleranceMs: 300, tries: 0 }, st);
    assert.match(read(KIT + 'playkit-stopwatch/index.wxml'), /<cy-gk-mark class="sw__res-m" ok="\{\{gres\.ok\}\}" size="big" seq="\{\{badN\}\}" \/>/);
    let now = 100000; Date.now = () => now;
    vm.onRun(); now += 7600; vm.onBtn();
    assert.equal(vm.data.phase, 'over');
    assert.deepEqual([vm.data.gres.ok, vm.data.gres.t, vm.data.badN], [false, '差了 2.40 秒', 1]);
    assert.deepEqual(w.buzz, ['heavy']);
    assert.ok(st.calls.some((c) => c[0] === 'nudge'));
    vm.onBtn();   // 再来一次
    assert.equal(vm.data.phase, 'run');
    assert.equal(vm.data.gres && vm.data.gres.ok, false, '原型:那一句照自己的定时器淡掉,不当场撤');
    t.run(2200); assert.equal(vm.data.gres.fade, true);
    t.run(2700); assert.equal(vm.data.gres, null);
    now += 400; vm.onRun(); now += 12000; vm.onBtn();
    assert.equal(vm.data.badN, 2);
    // 停准:✓ + 「差 X 秒」,台面 win + 彩波
    vm.onBtn(); now += 10100; vm.onBtn();
    assert.equal(vm.data.gres.ok, true);
    assert.ok(st.calls.some((c) => c[0] === 'win') && st.calls.some((c) => c[0] === 'ring' && c[1] === false));
  } finally { Date.now = realNow; t.restore(); w.restore(); }
});

/* ---------- 安静挑战:判错与其他玩法同一套(gk-result.bad → stage.nudge) ---------- */
test('安静挑战:太吵了 = 台面 nudge(红波 + 红圈 + 淡红一闪),够安静 = 彩波 ring(false)', () => {
  const t = fakeTimers();
  try {
    const def = load(KIT + 'playkit-quiethold/index.js');
    const st = stageSpy();
    const vm = inst(def, { show: true }, st);
    vm._result(st, false, '太吵了，再来一次', '');
    assert.deepEqual(st.calls, [['nudge']]);
    assert.deepEqual([vm.data.res.ok, vm.data.res.t], [false, '太吵了，再来一次']);
    st.calls.length = 0;
    vm._result(st, true, '够安静', '安静 8 秒');
    assert.deepEqual(st.calls, [['ring', false]]);
  } finally { t.restore(); }
});

/* ---------- D20(diceroll d20 / journey-check):成败都是 api.ok,停稳一拍后出结算行 ---------- */
test('D20(掷骰子 d20 档):停稳后 720ms 才出结算行 —— 成功 ✓ + 一句,失败安静一句;两种都给「对」的触感与彩波;重进不震', () => {
  const t = fakeTimers(); const w = fakeWx();
  try {
    const def = load(KIT + 'playkit-diceroll/index.js');
    const obs = def.observers['result, d20Rolling, d20Error'];
    const run = (success, total, kept) => {
      const st = stageSpy();
      const vm = inst(def, { show: true, mode: 'd20', dc: 12, modifier: 2, result: null, d20Rolling: false }, st);
      vm._d20 = null;
      vm.onRoll();   // 亲手掷(扔出去那一下 medium,原型 vibrate(20))
      w.buzz.length = 0;
      vm.data.result = { values: [kept], kept, total, success };
      obs.call(vm, vm.data.result, false);
      assert.equal(vm.data.d20Done, false, '停稳当下只出读数,结算行等一拍');
      assert.ok(t.pending().includes(720));
      t.run(720);
      return { vm, st };
    };
    const ok = run(true, 21, 19);
    assert.equal(ok.vm.data.d20Done, true);
    assert.equal(ok.vm.data.d20.settle, '检定成功，过线 9 点');
    assert.ok(ok.st.calls.some((c) => c[0] === 'ring' && c[1] === false));
    t.run(100); judgeHaptic.reset(); w.buzz.length = 0;
    const no = run(false, 8, 6);
    assert.equal(no.vm.data.d20Done, true);
    assert.equal(no.vm.data.d20.settle, '失败了，但故事继续');
    assert.ok(no.st.calls.some((c) => c[0] === 'ring' && c[1] === false), '失败也是 api.ok 的彩波');
    assert.equal(w.buzz[0], 'light', '失败也是 api.ok 的 [15,40,25](轻 + 稍重)');
    // 重进:结果早就在,没有亲手掷 —— 安静摆着
    judgeHaptic.reset(); w.buzz.length = 0;
    const st = stageSpy();
    const back = inst(def, { show: true, mode: 'd20', dc: 12, modifier: 2, result: { values: [19], kept: 19, total: 21, success: true }, d20Rolling: false }, st);
    obs.call(back, back.data.result, false);
    assert.equal(back.data.d20Done, true);
    assert.deepEqual(w.buzz, []);
    assert.deepEqual(st.calls, []);
    const m = read(KIT + 'playkit-diceroll/index.wxml');
    assert.match(m, /<view wx:if="\{\{d20Done\}\}" class="gk-res \{\{d20\.ok \? '' : 'gk-res--quiet'\}\} pk-in"/);
    assert.match(m, /<cy-gk-mark wx:if="\{\{d20\.ok\}\}" class="gk-res__m" ok="\{\{true\}\}" size="big" \/>/, '失败不画叉(原型 inPlace)');
    assert.match(m, /wx:elif="\{\{d20Done \|\| !d20\}\}"[^>]*aria-label="继续"/, '「继续」跟着结算行出来');
    assert.doesNotMatch(read(KIT + 'playkit-diceroll/index.wxss'), /d20__settle/, '旧的绿 / 灰结算句样式删掉');
  } finally { t.restore(); w.restore(); }
});

test('D20 失败那一句是原型 .gres--quiet:行高 1.7、墨色字(不是灰、不是红);字号沿用 --cy-type-body(全站没有 15.5px 档)', () => {
  for (const k of ['diceroll', 'journey-check']) {
    const body = ruleBody(read(KIT + 'playkit-' + k + '/index.wxss'), '.gk-res--quiet .gk-res__t');
    assert.match(body, /line-height: 1\.7;/, k);
    assert.doesNotMatch(body, /color/, k);
  }
});

/* ---------- 走路 / 弹球团队挑战:判对的彩波,重进不震 ---------- */
test('走一走:领到的那一下 win + 彩波 ring(false);再点一次不重扫', () => {
  const w = fakeWx();
  try {
    const def = load(KIT + 'playkit-walk/index.js');
    const st = stageSpy();
    const vm = inst(def, { show: true, done: true, stepsText: '600' }, st);
    vm.onCta();
    assert.deepEqual(st.calls.map((c) => c[0]), ['win', 'ring']);
    assert.equal(st.calls[1][1], false);
    vm.onCta();
    assert.equal(st.calls.filter((c) => c[0] === 'ring').length, 1);
  } finally { w.restore(); }
});

test('弹球团队挑战:等着的这一局被判成 = win + 彩波;重进时早已完成的不震、不扫', () => {
  const def = load(KIT + 'playkit-ballshake/index.js');
  const mk = (awaiting) => {
    const st = stageSpy();
    const vm = inst(def, { show: true, awaitingResult: awaiting, stageKeys: [1] }, st);
    vm._interrupt = (after) => { if (after) after(); };
    def.observers.challenge.call(vm, { success: true });
    return st.calls;
  };
  assert.deepEqual(mk(true), [['win', '挑战已完成', null], ['ring', false]]);
  assert.deepEqual(mk(false), [['win', '挑战已完成', { noHaptic: true }]]);
});

test('FEEDBACK 1210 CI:变色就点 / 精准停表的结果行按 badN 换 key,判错再判错整行重建(入场 + 记号重出),badN 真被渲染(U4 死字段门禁)', () => {
  const fsx = require('fs'), px = require('path');
  for (const [k, c] of [['reaction', 'rk'], ['stopwatch', 'sw']]) {
    const w = fsx.readFileSync(px.join(__dirname, '..', '..', 'pages/playkit/components/playkit-' + k + '/index.wxml'), 'utf8');
    assert.ok(w.includes('<block wx:for="{{gres ? [badN] : []}}" wx:for-item="rowKey" wx:key="*this"><view class="' + c + '__res pk-in'), k);
    assert.ok(/<\/view><\/block>/.test(w), k + ' 块闭合');
  }
});
