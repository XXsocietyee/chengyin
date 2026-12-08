'use strict';
// 2026-12-08 kitsB 第 2 轮(AUDIT §3–§4):判对 / 判错触感只出一次图案、加速度计走引用计数、整屏玩法吃物理返回、答对记号读 look_json.answer。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..', '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const judgeHaptic = require('../../pages/playkit/utils/judge-haptic.js');
const answerSkin = require('../../pages/playkit/utils/answer-skin.js');
const themeLook = require('../../pages/play/utils/theme-look.js');

function fakeHaptics() { const calls = []; return { calls, vibrateShort(o) { calls.push(o.type); } }; }
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('判对 = 原型 [15,40,25]:一下轻的,55ms 后一下稍重的;同一次判定两处都调只出一次', async () => {
  judgeHaptic.reset();
  const h = fakeHaptics();
  assert.equal(judgeHaptic.ok({ data: {} }, { haptics: h }), true);
  assert.equal(judgeHaptic.ok({ data: {} }, { haptics: h }), false, '台面 win 与结果行同一下:第二处不再震');
  assert.deepEqual(h.calls, ['light']);
  await wait(judgeHaptic.OK_GAP_MS + 30);
  assert.deepEqual(h.calls, ['light', 'medium']);
  judgeHaptic.reset();
});

test('判错 = 原型 vibrate(60) 一下重的;减少动态效果不震', () => {
  judgeHaptic.reset();
  const h = fakeHaptics();
  assert.equal(judgeHaptic.bad({ data: {} }, { haptics: h }), true);
  assert.equal(judgeHaptic.bad({ data: {} }, { haptics: h }), false);
  assert.deepEqual(h.calls, ['heavy']);
  judgeHaptic.reset();
  const q = fakeHaptics();
  assert.equal(judgeHaptic.ok({ data: { reducedMotion: true } }, { haptics: q }), false);
  assert.equal(judgeHaptic.bad({ data: { reducedMotion: true } }, { haptics: q }), false);
  assert.deepEqual(q.calls, []);
  judgeHaptic.reset();
});

test('判错可以连着来:过了 300ms 的下一次失误照震', () => {
  judgeHaptic.reset();
  const h = fakeHaptics();
  let t = 1000;
  judgeHaptic.bad({ data: {} }, { haptics: h, now: () => t });
  t += judgeHaptic.BAD_DEDUPE_MS + 1;
  judgeHaptic.bad({ data: {} }, { haptics: h, now: () => t });
  assert.deepEqual(h.calls, ['heavy', 'heavy']);
  judgeHaptic.reset();
});

test('台面 win / fail 的触感走 judge-haptic,不再自己震一下 medium', () => {
  const js = read('pages/playkit/components/play-stage/index.js');
  assert.match(js, /win\(text, opts\) \{[\s\S]{0,400}judgeHaptic\.ok\(this\)/);
  assert.match(js, /fail\(timedOut\) \{[\s\S]{0,300}judgeHaptic\.bad\(this\)/);
  assert.doesNotMatch(js, /motion\.haptic\(/, '台面里不留第二处触感');
});

test('本车道玩法:判定那一下不再各自另震(与台面叠成两三下)', () => {
  for (const name of ['quiethold', 'shout', 'steps', 'countdown', 'walk', 'reaction', 'stopwatch', 'photocheck']) {
    const js = read('pages/playkit/components/playkit-' + name + '/index.js');
    assert.match(js, /judgeHaptic\.(ok|bad)\(/, name);
  }
  // 罗盘:本地保持满不震,触感跟着服务端 done 后的结果行
  assert.match(read('pages/playkit/components/playkit-compass/index.js'), /stage\.win\([^\n]*noHaptic: true/);
});

test('骰子 / 硬币:点下去就震(原型 vibrate(20)),落地不震;检定只在「没过线还能重掷」时一下重的', () => {
  const dice = read('pages/playkit/components/playkit-diceroll/index.js');
  const land = /_land\(type, canvas\) \{([\s\S]*?)\n    \},/.exec(dice)[1];
  assert.doesNotMatch(land, /haptic/);
  assert.match(dice, /type: 'medium' \}\);\s+\/\/ 原型 roll\(\):vibrate\(20\)/);
  const coin = read('pages/playkit/components/playkit-coinflip/index.js');
  assert.match(coin, /onFlip\(\) \{[\s\S]{0,200}type: 'medium'/);
  const check = read('pages/playkit/components/playkit-journey-check/index.js');
  assert.match(check, /fresh && !r\.success && canReroll\(r\)\) motion\.haptic\([^)]*'heavy'/);
});

test('拍照:快门拍下那一下震,提交不震', () => {
  const js = read('pages/playkit/components/playkit-photocheck/index.js');
  const emit = js.slice(js.indexOf('拍下那一下:轻震'));
  assert.match(emit.slice(0, 200), /motion\.haptic\([^)]*'light'/);
  assert.match(js, /提交这一下不震/);
});

test('AU-B9:提示充能与留白仪式都走 holdAccelerometer,不直接 start / stop 传感器', () => {
  const help = read('pages/play/utils/play-help-panel.js');
  const page = read('pages/play/index.js');
  for (const src of [help, page]) {
    assert.doesNotMatch(src, /wx\.(start|stop)Accelerometer\(/);
    assert.doesNotMatch(src, /wx\.o(n|ff)AccelerometerChange\(/);
    assert.match(src, /holdAccelerometer\(wx, /);
  }
});

test('AU-B9:提示充能放手后,还握着传感器的摇球照常收读数', () => {
  const { holdAccelerometer } = require('../../utils/play-shake.js');
  const log = []; let cb = null;
  const api = { startAccelerometer() { log.push('start'); }, stopAccelerometer() { log.push('stop'); },
    onAccelerometerChange(f) { cb = f; }, offAccelerometerChange() { cb = null; } };
  const ball = []; const hint = [];
  const releaseBall = holdAccelerometer(api, (r) => ball.push(r.x));
  const releaseHint = holdAccelerometer(api, (r) => hint.push(r.x));
  cb({ x: 1 });
  releaseHint();
  assert.equal(log.includes('stop'), false, '摇球还握着,传感器不能关');
  cb({ x: 2 });
  assert.deepEqual(hint, [1]);
  assert.deepEqual(ball, [2]);
  releaseBall();
  assert.equal(log.filter((x) => x === 'stop').length, 1);
});

test('AU-B7:整屏玩法 / 整屏检定开着时挂返回守卫,返回 = 玩法的退出', () => {
  const wxml = read('pages/play/index.wxml');
  assert.match(wxml, /<cy-back-guard show="\{\{\(playKit\.show && !playKit\.pop\) \|\| \(journeyCheck\.show && journeyCheck\.present !== 'inline'\)\}\}" bind:back="onGameStageBack" \/>/);
  const js = read('pages/play/index.js');
  const body = /onGameStageBack\(\) \{([\s\S]*?)\n  \},/.exec(js)[1];
  assert.match(body, /closeJourneyCheck\(\)/);
  assert.match(body, /closePlayKit\(\)/);
});

test('答对记号:与 themeLook.skinOf(look, \'answer\') 同值;没单独设时跟外观走', () => {
  for (const style of ['STARDUST', 'PAPER', 'SURVIVAL', 'CYBER']) {
    for (const answer of ['', 'STARDUST', 'PAPER', 'SURVIVAL', 'CYBER']) {
      const look = answer ? { style, answer } : { style };
      const got = answerSkin.fromLookClass(themeLook.lookClass(look));
      assert.equal(got.skin, themeLook.skinOf(look, 'answer').toLowerCase(), style + '/' + answer);
      assert.equal(got.explicit, !!answer);
    }
  }
  assert.deepEqual(answerSkin.fromLookClass(''), { skin: '', explicit: false });
});

test('答对记号:记号组件沿宿主读 lookClass;四种皮肤各有形,判定色不变', () => {
  const page = { data: { lookClass: themeLook.lookClass({ style: 'STARDUST', answer: 'PAPER' }) } };
  const kit = { data: {}, selectOwnerComponent: () => page };
  const mark = { selectOwnerComponent: () => kit };
  assert.deepEqual(answerSkin.ofHost(mark), { skin: 'paper', explicit: true });
  const wxss = read('pages/playkit/components/gk-mark/index.wxss');
  for (const s of ['stardust', 'paper', 'survival', 'cyber']) assert.match(wxss, new RegExp('\\.gkm--a-' + s + '\\b'));
  const shaped = wxss.split('\n').filter((l) => /gkm--a-\w+ \.gkm__g/.test(l));
  assert.equal(shaped.length, 3);
  shaped.forEach((l) => assert.match(l, /fill='%2334C759'/));
  assert.match(read('pages/playkit/components/gk-mark/index.wxml'), /ok && skin \? 'gkm--a-' \+ skin : ''/);
});

test('答对记号:选项尾标的形状变量也认 look-answer--*,且排在 look--* 之后', () => {
  const css = read('pages/play/flow.wxss');
  for (const s of ['stardust', 'paper', 'survival', 'cyber']) {
    const own = css.indexOf('.play.look-answer--' + s + '{ --pk-ans-r:');   // 并入 master 后用 theme 车道那四行(.play 前缀,权重更高)
    assert.ok(own > css.indexOf('.look--' + s + '{ --pk-ans-r:'), s);
    // 两行的值逐字相同:同一枚记号,只是换了由谁决定
    const val = (sel) => new RegExp(sel.replace(/[.]/g, '\\.') + '\\{([^}]*)\\}').exec(css)[1];
    assert.equal(val('.play.look-answer--' + s), val('.look--' + s));
  }
});
