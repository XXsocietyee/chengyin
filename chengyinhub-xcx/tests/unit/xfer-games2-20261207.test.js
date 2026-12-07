// 2026-12-07 原型 → 正式 · 玩法通道第二波(xfer/games2):
// 硬币 / 六面骰上共用画布渲染器、拍照打卡取景弹出、听歌识曲拖动定位、故事流入口卡种类角标、陪伴宠物 / 角色。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const renderer = require('../../pages/playkit/utils/d20-renderer.js');

/** 假画布:记录每帧画了什么,rAF 手动推进 */
function surface() {
  let calls = [];
  let id = 0;
  const frames = new Map();
  const ctx = { clearRect() { calls = []; }, createRadialGradient() { return { addColorStop() {} }; }, createLinearGradient() { return { addColorStop() {} }; } };
  for (const m of ['setTransform', 'save', 'restore', 'translate', 'scale', 'rotate', 'fillRect', 'beginPath', 'moveTo', 'lineTo',
    'closePath', 'fill', 'stroke', 'clip', 'transform', 'fillText', 'arc', 'setLineDash']) {
    ctx[m] = (...args) => calls.push([m].concat(args));
  }
  return {
    getContext() { return ctx; },
    requestAnimationFrame(fn) { frames.set(++id, fn); return id; },
    cancelAnimationFrame(key) { frames.delete(key); },
    step() { const [key, fn] = frames.entries().next().value; frames.delete(key); fn(); },
    get calls() { return calls; }, get pending() { return frames.size; },
  };
}

test('D6 网格:六个点数面各一,相对两面之和为 7,每个点数都能转到正对玩家且点位朝上', () => {
  const mesh = renderer.meshD6();
  const valued = mesh.faces.filter((f) => f.value);
  assert.deepEqual(valued.map((f) => f.value).sort(), [1, 2, 3, 4, 5, 6]);
  for (const face of valued) {
    const opposite = valued.find((o) => o.normal.every((n, i) => Math.abs(n + face.normal[i]) < 1e-9));
    assert.equal(face.value + opposite.value, 7);
    const q = renderer.orientSolid(face);
    const n = renderer.rotate(q, face.normal);
    assert.ok(n[2] > .999, '点数面正对镜头');
    assert.ok(renderer.rotate(q, face.up)[1] > .999, '点位朝上');
  }
  assert.equal(mesh.faces.length, 6 + 12 + 8, '六个面 + 十二条倒角棱 + 八个角');
});

test('D6 渲染器:roll 转起来,settle 落到服务端点数后才回调;减少动态效果直接落定;颗数跟着点数走', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 });
  const canvas = surface();
  let done = 0;
  const dice = renderer.createD6Renderer(canvas, 320, 220, 1, 2, () => done++, (e) => { throw e; });
  const before = JSON.stringify(canvas.calls);
  dice.roll(false);
  t.mock.timers.tick(300); canvas.step();
  assert.notEqual(JSON.stringify(canvas.calls), before, '旋转必须改变投影');
  dice.settle([4], false);
  t.mock.timers.tick(600); canvas.step();
  assert.equal(done, 0, '还在落');
  t.mock.timers.tick(700); canvas.step();
  assert.equal(done, 1, '落定那一刻回调一次');
  assert.equal(canvas.pending, 0, '落定后不再请求帧');
  dice.roll(true);
  assert.equal(canvas.pending, 0, '减少动态效果:不转');
  dice.settle([2, 5], true);
  assert.equal(done, 2);
  assert.throws(() => dice.settle([7], true), /1–6/);
  assert.throws(() => dice.settle([1, 2, 3], true), /数量/);
  dice.roll(false); dice.dispose();
  assert.equal(canvas.pending, 0, '销毁即停');
});

test('硬币渲染器:翻 2.2 秒落到那一面才回调;rest 直接摆好不回调;减少动态效果不自转', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 });
  const canvas = surface();
  let done = 0;
  const coin = renderer.createCoinRenderer(canvas, 300, 230, 2, () => done++, (e) => { throw e; });
  assert.ok(canvas.calls.some((c) => c[0] === 'fillText' && c[1] === '正'), '开局正面朝人');
  coin.idle(true);
  assert.equal(canvas.pending, 0);
  coin.idle(false);
  assert.equal(canvas.pending, 1, '停着时慢慢自转');
  coin.flip('TAILS', false);
  t.mock.timers.tick(1000); canvas.step();
  assert.equal(done, 0);
  t.mock.timers.tick(1300); canvas.step();
  assert.equal(done, 1);
  assert.ok(canvas.calls.some((c) => c[0] === 'fillText' && c[1] === '反'), '落定反面朝上');
  coin.rest('HEADS');
  assert.equal(done, 1, 'rest 不回调');
  assert.ok(canvas.calls.some((c) => c[0] === 'fillText' && c[1] === '正'));
  coin.flip('HEADS', true);
  assert.equal(done, 2, '减少动态效果:直接落定并回调');
  coin.idle(false); coin.dispose();
  assert.equal(canvas.pending, 0);
});

test('硬币 / 六面骰组件不再占关键帧,画布坏了有静态兜底', () => {
  for (const kit of ['playkit-coinflip', 'playkit-diceroll']) {
    const wxss = read('pages/playkit/components/' + kit + '/index.wxss');
    assert.ok(!/@keyframes/.test(wxss), kit + ' 不再有 @keyframes');
    assert.ok(!/animation:/.test(wxss), kit + ' 不再有 CSS 动画');
  }
  const coin = read('pages/playkit/components/playkit-coinflip/index.wxml');
  assert.match(coin, /id="coinCanvas"/);
  assert.match(coin, /wx:else class="cf__disc"/);
  const dice = read('pages/playkit/components/playkit-diceroll/index.wxml');
  assert.equal((dice.match(/id="d6Canvas"/g) || []).length, 2, '整屏与内嵌各一块画布(两套构图互斥)');
  assert.match(dice, /wx:if="\{\{d6Error\}\}" wx:for="\{\{dice\}\}"/, '画布坏了才出静态点位骰子');
  assert.ok(!fs.existsSync(path.join(ROOT, 'pages/playkit/components/playkit-coinflip/faces.js')), 'SVG 币面模块已删');
});
