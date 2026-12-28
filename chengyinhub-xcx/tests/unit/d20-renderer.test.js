const test = require('node:test');
const assert = require('node:assert/strict');
const { createD20Renderer, faces, orientFace, rotate } = require('../../pages/playkit/utils/d20-renderer.js');

test('D20 是闭合的二十面体，每个权威点数都能朝向玩家且相对面之和为 21', () => {
  assert.equal(faces.length, 20);
  const edges = new Map();
  const vertices = new Set();
  for (const face of faces) {
    face.points.forEach((p, i) => {
      vertices.add(p.join(','));
      const edge = [p.join(','), face.points[(i + 1) % 3].join(',')].sort().join('|');
      edges.set(edge, (edges.get(edge) || 0) + 1);
    });
    const q = orientFace(face.value);
    const normal = rotate(q, face.normal);
    assert.ok(Math.abs(normal[0]) < 1e-10 && Math.abs(normal[1]) < 1e-10 && normal[2] > .999);
    const top = rotate(q, face.up);
    assert.ok(top[1] > .999, '正面的数字必须朝上');
    const opposite = faces.find((f) => f.normal.every((n, i) => Math.abs(n + face.normal[i]) < 1e-10));
    assert.equal(face.value + opposite.value, 21);
  }
  assert.equal(vertices.size, 12);
  assert.equal(edges.size, 30);
  assert.ok([...edges.values()].every((count) => count === 2));
  assert.deepEqual(faces.map((f) => f.value).sort((a, b) => a - b), Array.from({ length: 20 }, (_, i) => i + 1));
});

test('双骰落面后未选中者渐隐，权威骰移至中央放大，减少动态和销毁均停止动画', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 });
  function surface() {
    let calls = [];
    let id = 0;
    const frames = new Map();
    const ctx = { clearRect() { calls = []; }, createRadialGradient() { return { addColorStop() {} }; } };
    for (const method of ['setTransform', 'save', 'restore', 'translate', 'scale', 'fillRect', 'beginPath',
      'moveTo', 'lineTo', 'closePath', 'fill', 'stroke', 'clip', 'transform', 'fillText']) {
      ctx[method] = (...args) => calls.push([method].concat(args));
    }
    Object.defineProperty(ctx, 'globalAlpha', { set(value) { calls.push(['alpha', value]); } });
    return {
      getContext() { return ctx; },
      requestAnimationFrame(fn) { frames.set(++id, fn); return id; },
      cancelAnimationFrame(key) { frames.delete(key); },
      step() { const [key, fn] = frames.entries().next().value; frames.delete(key); fn(); },
      get calls() { return calls; }, get pending() { return frames.size; },
    };
  }
  const canvas = surface();
  let done = 0;
  let error = null;
  const dice = createD20Renderer(canvas, 320, 220, 2, 2, () => done++, (e) => { error = e; });
  const before = canvas.calls;
  dice.roll(false);
  t.mock.timers.tick(250); canvas.step();
  assert.notDeepEqual(canvas.calls, before, '旋转必须改变投影面的坐标');
  // 2026-12-07 业主:与 HTML 原型一致(kitsC)—— dice3d.js 掷出那一段走满 ROLL_MS = 220π 毫秒才落定;回执在这之后到
  t.mock.timers.tick(450); canvas.step();
  dice.settle([1, 20], 20, false);
  t.mock.timers.tick(1200); canvas.step();
  assert.equal(done, 0, '双骰落面后应先展示选择动画，再完成');
  t.mock.timers.tick(500); canvas.step();
  assert.ok(canvas.calls.some((c) => c[0] === 'alpha' && c[1] > 0 && c[1] < 1), '另一颗逐渐淡出');
  const centers = canvas.calls.filter((c) => c[0] === 'translate').map((c) => c[1]);
  assert.ok(centers.some((x) => x > 160 && x < 240), '选中的骰子在移向中间');
  t.mock.timers.tick(500); canvas.step();
  assert.equal(done, 1);
  assert.equal(canvas.pending, 0);
  assert.deepEqual(canvas.calls.filter((c) => c[0] === 'translate').map((c) => c[1]), [160]);
  assert.ok(canvas.calls.find((c) => c[0] === 'scale')[1] > 320 / 2 * .33, '中央骰子放大');
  const expected = surface();
  createD20Renderer(expected, 320, 220, 2, 2, () => {}).settle([1, 20], 20, true);
  assert.deepEqual(canvas.calls, expected.calls, '动画终态与恢复页面一致，保留权威选中的骰子');
  assert.ok(!canvas.calls.some((c) => c[0] === 'fillText' && c[1] === '取用'));
  assert.ok(canvas.calls.some((c) => c[0] === 'fillText' && c[1] === '20'));
  dice.roll(true);
  assert.equal(canvas.pending, 0);
  dice.settle([20, 1], 1, true);
  assert.equal(done, 2);
  assert.deepEqual(canvas.calls.filter((c) => c[0] === 'translate').map((c) => c[1]), [160]);
  assert.ok(canvas.calls.some((c) => c[0] === 'fillText' && c[1] === '1'), '劣势仍按权威取小，不改成取大');
  assert.throws(() => dice.settle([21, 1], 1, true), /1–20/);
  dice.roll(false);
  canvas.getContext().fill = () => { throw new Error('canvas unavailable'); };
  canvas.step();
  assert.match(error.message, /canvas unavailable/);
  assert.equal(canvas.pending, 0, '动画帧异常必须停止并回调可见错误处理');
  dice.dispose();
  assert.equal(canvas.pending, 0);
});

test('画布错误不拦截检定请求；慢回包进入落面动画时取消请求超时', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'], now: 1000 });
  const fs = require('node:fs');
  const vm = require('node:vm');
  let definition;
  vm.runInNewContext(fs.readFileSync(require.resolve('../../pages/playkit/components/playkit-diceroll/index.js'), 'utf8'), {
    // 2026-12-08 kitsB: 原型 dice3d.js throwNow() 掷出那一下 vibrate(20) —— 组件在这里走 motion.haptic,桩补上这个出口
    Component(config) { definition = config; }, require() { return { haptic() {} }; }, setTimeout, clearTimeout,
  });
  function instance(renderer) {
    return Object.assign({ data: { mode: 'd20', d20Rolling: false, result: null }, _d20: renderer,
      setData(patch) { Object.assign(this.data, patch); }, sent: 0, triggerEvent() { this.sent++; },
    }, definition.methods);
  }
  const broken = instance({ roll() { throw new Error('canvas lost'); }, dispose() {} });
  broken.onRoll();
  assert.equal(broken.sent, 1);
  assert.equal(broken.data.d20Rolling, false);
  assert.equal(broken.data.d20Error, true);
  const activeRenderer = { dispose() { throw new Error('结果回填不应销毁画布'); } };
  const active = instance(activeRenderer);
  Object.assign(active.data, { show: true, rollMode: 'advantage', d20Rolling: true });
  active._d20Mounted = true;
  active._d20Key = 'true:d20:advantage';
  definition.observers['show, mode, rollMode'].call(active);
  assert.equal(active._d20, activeRenderer);
  assert.equal(active.data.d20Rolling, true, '相同属性的重复通知不能打断动画');
  const slow = instance({ roll() {}, settle() {}, dispose() {} });
  slow.onRoll();
  slow.onRoll();
  assert.equal(slow.sent, 1, '转动中不能重复发请求');
  t.mock.timers.tick(7500);
  definition.observers.result.call(slow, { values: [20], kept: 20 });
  t.mock.timers.tick(600);
  assert.equal(slow.data.d20Rolling, true, '旧的请求超时不能提前解除落面动画');
  slow._destroyD20();
});

/* ---------- 2026-12-08 kitsB:与原型 dice3d.js 逐像素对过之后钉下来的几条 ---------- */
test('二十面骰停在 20 时邻面的排布与原型一致:左上 15、右上 19、正下 18(面上的「上」取翻转绕序前的第一个顶点)', () => {
  const { faces: all, orientFace: orient, rotate: rot } = require('../../pages/playkit/utils/d20-renderer.js');
  const q = orient(20);
  const top = all.find((f) => f.value === 20);
  const shared = (a, b) => a.points.filter((p) => b.points.some((o) => o.every((v, i) => Math.abs(v - p[i]) < 1e-9))).length;
  const around = all.filter((f) => f !== top && shared(f, top) === 2).map((f) => ({ value: f.value, c: rot(q, f.center) }));
  assert.equal(around.length, 3);
  const below = around.slice().sort((a, b) => a.c[1] - b.c[1])[0];
  const upper = around.filter((f) => f !== below).sort((a, b) => a.c[0] - b.c[0]);
  assert.deepEqual([upper[0].value, upper[1].value, below.value], [15, 19, 18]);
});

test('落定的压扁回弹照原型弹簧采样;读回来全透明的底色不当成黑', () => {
  const { thudFrames, playThud, paletteOf } = require('../../pages/playkit/utils/d20-renderer.js');
  const t = thudFrames();
  assert.deepEqual(t.frames[0], { offset: 0, scale: [1.07, .93] }, '原型 thud 起点 x 1.07 / y .93');
  assert.deepEqual(t.frames[t.frames.length - 1], { offset: 1, scale: [1, 1] });
  assert.ok(t.frames.every((f, i) => !i || f.offset > t.frames[i - 1].offset), '关键帧按时间递增');
  assert.ok(t.frames.some((f) => f.scale[0] < 1) && t.frames.some((f) => f.scale[1] > 1), '欠阻尼:会过冲再回来');
  assert.ok(t.duration > 600 && t.duration <= 1500);
  assert.equal(playThud({}, '#x'), false, '没有 this.animate 的基础库:交回类切换那条路');
  const calls = [];
  assert.equal(playThud({ animate(sel, frames, ms) { calls.push([sel, frames.length, ms]); } }, '#jcCanvas'), true);
  assert.deepEqual(calls, [['#jcCanvas', t.frames.length, t.duration]]);
  assert.deepEqual(paletteOf({ color: 'rgb(30, 30, 30)', borderTopColor: 'rgba(0, 0, 0, 0)' }).bg, [14, 14, 14], '透明底色落到兜底色');
  assert.deepEqual(paletteOf({ color: 'rgb(30, 30, 30)', borderTopColor: 'rgba(245, 246, 248, 1)' }).bg, [245, 246, 248]);
});

/** 组件挂载(同 xfer-games2 的 mount):observer 按字段触发 */
function mountKit(file, props = {}) {
  let def;
  global.getApp = () => ({ globalData: {} });
  global.wx = { showToast() {}, vibrateShort() {}, getStorageSync() {}, setStorageSync() {}, getSystemInfoSync: () => ({}),
    getWindowInfo: () => ({ windowWidth: 375, windowHeight: 812, pixelRatio: 2 }), nextTick: (fn) => fn() };
  global.Component = (d) => { def = d; };
  global.Behavior = (b) => b;
  const resolved = require.resolve(file);
  delete require.cache[resolved];
  require(file);
  const data = {};
  (def.behaviors || []).forEach((b) => Object.assign(data, JSON.parse(JSON.stringify((b && b.data) || {}))));
  Object.assign(data, JSON.parse(JSON.stringify(def.data || {})));
  Object.entries(def.properties || {}).forEach(([k, v]) => { data[k] = JSON.parse(JSON.stringify(v.value === undefined ? null : v.value)); });
  const rings = [];
  const vm = { data, def, rings, triggered: [], triggerEvent(name, detail) { this.triggered.push([name, detail]); },
    selectComponent: () => ({ ring: (bad) => rings.push(bad) }),
    createSelectorQuery: () => ({ select() { return { fields() { return { exec(cb) { cb([null]); } }; } }; } }) };
  Object.entries(def.methods || {}).forEach(([k, fn]) => { vm[k] = fn.bind(vm); });
  const observers = Object.entries(def.observers || {});
  vm.setData = (patch) => { Object.keys(patch).forEach((k) => { if (k.includes('.')) throw new Error('路径写法不在这个桩里'); }); Object.assign(vm.data, patch); };
  vm.setProps = (patch) => {
    Object.assign(vm.data, patch);
    const keys = Object.keys(patch);
    observers.forEach(([spec, fn]) => {
      const fields = spec.split(',').map((s) => s.trim());
      if (fields.some((f) => keys.includes(f))) fn.apply(vm, fields.map((f) => vm.data[f]));
    });
  };
  vm.setProps(props);
  return vm;
}

test('六面骰:落定只留点数,520ms 后出原型 api.ok 那一行并亮判定圈;内嵌再过 750ms 收成「骰子 n」', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const vm = mountKit('../../pages/playkit/components/playkit-diceroll/index.js', { mode: 'd6', inline: true, show: true, reducedMotion: true, faces: ['买咖啡', '拍招牌', '数梧桐树'] });
  vm._rollPending = true;   // 自己刚掷的才演;重进时直接是结果
  vm.setProps({ values: [3] });
  assert.equal(vm.data.sum, 3);
  assert.equal(vm.data.done, '', '落定那一拍还没有结果行');
  t.mock.timers.tick(120);   // 减少动态 120ms(原型 rm() ? 120 : 520)
  assert.equal(vm.data.done, '掷到 3：数梧桐树');
  assert.deepEqual(vm.rings, [false], '结果行出来那一拍台面亮判定圈');
  assert.equal(vm.data.won, '');
  t.mock.timers.tick(750);
  assert.equal(vm.data.won, '骰子 3');
  assert.equal(vm.data.flash, false, '减少动态:不闪绿圈');
  vm.setProps({ values: [] });
  assert.deepEqual([vm.data.sum, vm.data.done, vm.data.won], [0, '', ''], '重新开局:结果行与收起都撤掉');
  // 两颗只报点数怎么来的,不对应任务;整屏不收卡
  const full = mountKit('../../pages/playkit/components/playkit-diceroll/index.js', { mode: 'd6', inline: false, show: true, reducedMotion: true, faces: ['a', 'b', 'c', 'd', 'e', 'f'] });
  full._rollPending = true;
  full.setProps({ values: [5, 4] });
  t.mock.timers.tick(120);
  assert.equal(full.data.done, '5 + 4，两颗只比大小');
  t.mock.timers.tick(2000);
  assert.equal(full.data.won, '', '整屏不收');
  const wxml = require('node:fs').readFileSync(require.resolve('../../pages/playkit/components/playkit-diceroll/index.wxml'), 'utf8');
  assert.match(wxml, /class="dzi__lab[^"]*">掷骰子</, '卡里的眉标(原型 KIT_LABEL.dice)');
  assert.equal((wxml.match(/bindtap="onClose"[\s\S]{0,120}?>继续</g) || []).length >= 3, true, '内嵌 / 整屏 / D20 都有「继续」');
});

test('D20 检定:结算后那张卡写原型那两行,算式行拆成「运算符 + 绝对值」;成败只读回执', () => {
  const vm = mountKit('../../pages/playkit/components/playkit-journey-check/index.js', { inline: true });
  const base = { settled: true, success: true, total: 21, dc: 12, nat: '' };
  assert.equal(vm._wonTag(base), 'D20 21');
  assert.equal(vm._doneLine(base), '检定成功，过线 9 点');
  assert.equal(vm._doneLine(Object.assign({}, base, { total: 12 })), '检定成功，正好过线');
  assert.equal(vm._doneLine(Object.assign({}, base, { nat: 'CRIT' })), '天然 20，大成功！');
  assert.equal(vm._doneLine(Object.assign({}, base, { total: 9 })), '检定成功', '回执判成功但点数没过线(规则另有放行):不写「差几点」');
  const fail = { settled: true, success: false, total: 6, dc: 12, nat: '' };
  assert.equal(vm._wonTag(fail), 'D20 失败');
  assert.equal(vm._doneLine(fail), '失败了，但故事继续');
  assert.equal(vm._doneLine(Object.assign({}, fail, { nat: 'FUMBLE' })), '天然 1。失败了，但故事继续');
  assert.equal(vm._wonTag({ settled: false, success: true, total: 21 }), '', '没结算不收卡');
  assert.equal(vm._wonTag({ settled: true, success: true, detailsHidden: true }), '', '明细隐藏时不写点数');
  assert.deepEqual(vm._lineRows({ breakdownRows: [{ label: '骰子', value: 19 }, { label: '敏捷', value: '+2' }, { label: '雨天路滑', value: '-1' }, { label: '一项隐藏的加成', value: '已计入' }] }),
    [{ k: 0, head: '骰面 ', value: '19' }, { k: 1, head: ' + 敏捷 ', value: '2' }, { k: 2, head: ' − 雨天路滑 ', value: '1' }, { k: 3, head: ' + 一项隐藏的加成 ', value: '已计入' }]);   // k:位次作 wx:key(真机 Q107c)
  // 结算回执刚到:亮判定圈 + 收卡;重进页面看到的旧结算不亮
  vm.setProps({ show: true, receipt: { settled: false, success: true, total: 21, dc: 12, dice: [19], nat: '' } });
  assert.deepEqual(vm.rings, []);
  vm.setProps({ receipt: Object.assign({}, base, { dice: [19] }) });
  assert.deepEqual(vm.rings, [false]);
  assert.equal(vm.data.won, 'D20 21');
  const again = mountKit('../../pages/playkit/components/playkit-journey-check/index.js', { inline: true });
  again.setProps({ show: true, receipt: Object.assign({}, base, { dice: [19] }) });
  assert.deepEqual(again.rings, [], '重进页面的旧结算不亮圈');
  vm.def.lifetimes.detached.call(vm); again.def.lifetimes.detached.call(again);
});
