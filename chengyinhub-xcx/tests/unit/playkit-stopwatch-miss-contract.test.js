'use strict';

/* playkit-stopwatch · 没停准那一屏要给结论:偏差单列、还剩几次、底部换「再来一局」。
 * 停准了走台面判定屏,这一屏不该出现。 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');

const ROOT = path.resolve(__dirname, '../..');
const DIR = path.join(ROOT, 'pages/playkit/components/playkit-stopwatch');
const COMPONENT_PATH = path.join(DIR, 'index.js');
const WXML = fs.readFileSync(path.join(DIR, 'index.wxml'), 'utf8');

global.setInterval = () => ({ fake: true });
global.clearInterval = () => {};
global.setTimeout = () => ({ fake: true });

function load(triesLeft, source = fs.readFileSync(COMPONENT_PATH, 'utf8')) {
  let definition = null;
  global.Component = (config) => { definition = config; };
  global.Behavior = (b) => b;
  global.wx = { vibrateShort() {}, getStorageSync: () => '' };
  delete require.cache[require.resolve(COMPONENT_PATH)];
  const m = new Module(COMPONENT_PATH, null);
  m.filename = COMPONENT_PATH;
  m.paths = Module._nodeModulePaths(DIR);
  m._compile(source, COMPONENT_PATH);
  const props = { show: true, kicker: '', targetSeconds: 10, toleranceMs: 300, tries: 3 };
  const calls = [];
  const stage = {
    data: { triesLeft },
    miss() { this.data.triesLeft -= 1; return this.data.triesLeft === 0; },
    win(t) { calls.push(['win', t]); },
    fail() { calls.push(['fail']); },
  };
  const vm = Object.assign({}, definition.methods, {
    data: Object.assign(JSON.parse(JSON.stringify(definition.data)), props),
    properties: props,
  });
  vm.setData = (patch) => Object.assign(vm.data, patch);
  vm.triggerEvent = () => {};
  vm.selectComponent = () => stage;
  vm.calls = calls;
  vm.observeDisplay = definition.observers['show, kicker, targetSeconds, toleranceMs, tries'];
  return vm;
}

function stopAt(vm, elapsedMs) {
  vm.onRun();
  const real = Date.now;
  vm._t0 = real() - elapsedMs;
  vm.onStop();
}

test('没停准还有机会:phase=over,偏差单列,还剩次数取自台面', () => {
  const vm = load(3);
  stopAt(vm, 7600);
  assert.equal(vm.data.phase, 'over');
  assert.match(vm._dev, /^早 2\.\d\d\d 秒$/);
  assert.equal(vm._left, 2);
  assert.deepEqual(vm.calls, [], '没停准且还有机会，不出判定屏');
  // 2026-12-08 kitsB: 原型 api.bad('差了 X 秒') —— 没停准是读数下面一行红叉 + 一句(2.2s 淡出)
  assert.deepEqual(vm.data.gres, { ok: false, t: '差了 2.40 秒', quiet: false, fade: false });
});

// 2026-12-08 kitsB: 原型 api.ok('差 X 秒') —— 停准是绿勾 + 一句 +「继续」的结果行;台面照常记判定(stage.win),但 self-result 不盖判定屏
test('负控:停准了不进 over,台面记通过 + 出原型的结果行(绿勾 + 差 X 秒 + 继续)', () => {
  const vm = load(3);
  stopAt(vm, 10000);
  assert.notEqual(vm.data.phase, 'over');
  assert.equal(vm.calls[0][0], 'win');
  assert.equal(vm.data.gres.ok, true);
  assert.match(vm.data.gres.t, /^差 0\.0\d 秒$/);
  assert.match(WXML, /self-result="\{\{gres\.ok === true\}\}"/);
  assert.match(WXML, /wx:if="\{\{gres\.ok\}\}" catchtap="onClose"[\s\S]*?>继续</);
});

// 2026-12-08 kitsB: 两位小数会把判定写反时才给三位(容差 ±0.300,差 0.304 不能写成「差了 0.30 秒」)
test('结果行的偏差按原型两位小数;贴着容差边界时给三位', () => {
  const vm = load(3);
  stopAt(vm, 10304);
  assert.match(vm.data.gres.t, /^差了 0\.30[3-5] 秒$/);
  const far = load(3);
  stopAt(far, 4170);
  assert.equal(far.data.gres.t, '差了 5.83 秒');
});

test('次数用完(原型没有这一态):仍走台面失败屏,不出结果行', () => {
  const vm = load(1);
  stopAt(vm, 7600);
  assert.deepEqual(vm.calls, [['fail']]);
  assert.equal(vm.data.gres, null);
});

// 2026-12-07 业主:与 HTML 原型一致(kitsC · games.js KIT.stopwatch):没停准时同一颗圆钮变「再来一次」,
// 原型是星尘深色整屏,不再套 #kit2 浅色玻璃皮肤
// 2026-12-08 kitsB: 原型没停准只有结果行一句「差了 X 秒」(红叉,2.2s 淡出);还剩几次由台面右上角那排点记,容差跟在那一句后面
// 2026-12-09 games-c: 业主定「照原型」—— 原型 G:206 没停准只有「差了 X 秒」,不跟容差,所以改断言
test('over 屏:结果行一句(不跟容差) + 圆钮变「再来一次」,按钮接的是 onBtn → onStop(开下一局)', () => {
  assert.match(WXML, /class="sw__res-t"[^>]*>\{\{gres\.t\}\}<\/view>/);
  assert.doesNotMatch(WXML, /允许差|tolText/);
  assert.doesNotMatch(WXML.replace(/aria-label="[^"]*"/g, ''), /次机会/, '还剩几次只进读屏标签,屏上由台面那排点表示');
  // kitsB 1208:剩余次数不再写进按钮的读屏标签(只进无障碍属性的 setData 字段过不了死数据门禁);次数是台面右上角那排点
  assert.match(WXML, /aria-label="[^"]*再来一次/);
  assert.match(WXML, /class="sw__b" bindtap="onBtn"[\s\S]*?phase === 'over' \? '再来一次' : '停'/);
  const vm = load(3);
  vm.onRun(); vm._t0 = Date.now() - 7600; vm.onBtn();
  assert.equal(vm.data.phase, 'over');
  vm.onBtn();
  assert.equal(vm.data.phase, 'run', '再点一下开下一局');
  // FEEDBACK 1210-d:原型 KIT.stopwatch 再来一次只把表走起来,api.bad 那行照自己的 2.2s / 2.7s 定时器淡掉、收掉,不当场撤
  assert.equal(vm.data.gres && vm.data.gres.ok, false, '上一句「差了 X 秒」照原型留到自己淡掉');
});


test('规则显示保留毫秒精度；非整十毫秒容差不能被四舍五入', () => {
  function assertDisplay(source) {
    const vm = load(3, source);
    for (const toleranceMs of [50, 51, 300, 999, 5000]) {
      Object.assign(vm.data, { targetSeconds: 3.125, toleranceMs });
      vm.observeDisplay.call(vm, true, '', 3.125, toleranceMs);
      assert.equal(vm.data.targetText, '3.125');
      assert.equal(vm.data.toleranceMs, toleranceMs, '显示格式不能改写判定属性');
    }
  }
  const source = fs.readFileSync(COMPONENT_PATH, 'utf8');
  assertDisplay(source);
  // 2026-12-09 games-c: 容差不再上屏(原型 G:206),负控锚点改成目标秒数的显示精度
  const rounded = source.replace('targetText: Number(target || 0).toFixed(3)',
    'targetText: Number(target || 0).toFixed(2)');
  assert.notEqual(rounded, source, '负控锚点必须存在');
  assert.throws(() => assertDisplay(rounded), assert.AssertionError);
});
