// AUDIT-GAMES lane C(2026-12-09 games-c-1):走够了 / 精准停表 / 限时打字 照原型 games.js 的流程。
//  · steps G:172 —— 一句「以微信运动 / 健康的步数为准」,步数打原数(600 / 6000,不加千分位)
//  · stopwatch G:206 —— 没停准只有「差了 X 秒」,不跟容差
//  · typeIn G:235 —— 服务端确认开局后直接开跑,不数 3-2-1
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const DIR = path.join(__dirname, '../../pages/playkit/components');
const read = (kit, ext) => fs.readFileSync(path.join(DIR, kit, 'index.' + ext), 'utf8');

function loadSpec(kit, requireStub) {
  let spec;
  vm.runInNewContext(read(kit, 'js'), {
    Component: value => { spec = value; }, Behavior: v => v,
    require: name => name === '../../utils/stage-verdict.js' ? require('../../pages/playkit/utils/stage-verdict.js') : requireStub(name), setTimeout, clearTimeout, console,
  });
  return spec;
}

test('steps: 一句照原型,且与 walk 外壳同一句', () => {
  const steps = read('playkit-steps', 'wxml');
  assert.match(steps, /<view class="sp__s">以微信运动 \/ 健康的步数为准<\/view>/);
  assert.match(read('playkit-walk', 'wxml'), /以微信运动 \/ 健康的步数为准/);
  assert.doesNotMatch(steps, /以微信运动的步数为准/);
});

test('steps: 环里打原数,不加千分位(VERDICT 1210-6 起内嵌不收成一条)', () => {
  const spec = loadSpec('playkit-steps', id => (/group-thousands/.test(id)
    ? { groupThousands: n => String(n).replace(/\B(?=(\d{3})+$)/g, ',') }
    : new Proxy({}, { get: () => () => {} })));
  const raw = spec.methods._rawCount;
  assert.equal(raw(6000), '6000');
  assert.equal(raw(600.7), '600');
  assert.equal(raw(-3), '0');
  assert.equal(raw('x'), '0');
  const src = read('playkit-steps', 'js');
  assert.match(src, /stepsLabel: rawCount\(steps\)/);
  assert.match(src, /goalLabel: rawCount\(goal\)/);
});

test('stopwatch: 没停准那一句不跟容差,也不再算 tolText', () => {
  const m = read('playkit-stopwatch', 'wxml');
  assert.match(m, /<view class="sw__res-t" wx:if="\{\{gres\.t\}\}">\{\{gres\.t\}\}<\/view>/);
  assert.doesNotMatch(m, /允许差/);
  assert.doesNotMatch(read('playkit-stopwatch', 'js'), /tolText/);
});

test('typeIn: 台面不数 3-2-1,确认开局即开跑(普通与终端样式同一条)', () => {
  assert.doesNotMatch(read('playkit-typein', 'wxml'), /\bcount-in\b/);
  const spec = loadSpec('playkit-typein', () => ({ haptic() {} }));
  const begins = [];
  const c = { data: JSON.parse(JSON.stringify(spec.data)), ...spec.methods,
    setData(patch) { Object.assign(this.data, patch); },
    selectComponent: () => ({ begin(o) { begins.push(o); }, _stopAll() {} }), triggerEvent() {} };
  for (const [k, p] of Object.entries(spec.properties)) c.data[k] = p.value;
  Object.assign(c.data, { show: true, r5: true, startConfirmed: true, target: 'hello', terminalSkin: false });
  c.onStart();
  assert.equal(JSON.stringify(begins), '[{"immediate":true}]');
  c.data.phase = 'arming';
  spec.observers.startConfirmed.call(c, true);
  assert.equal(begins[1].immediate, true);
});
