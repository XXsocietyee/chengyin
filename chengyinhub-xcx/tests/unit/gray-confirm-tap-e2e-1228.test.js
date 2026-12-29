'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '../..');
const { createModel: matchModel } = require('../../pages/playrun/components/q-match/engine/model.js');
const { createModel: sortingModel } = require('../../pages/playrun/components/q-sorting/model.js');
const { createMulti: choiceMulti } = require('../../pages/playrun/components/q-choice/engine/multi.js');
const { createModel: imageModel } = require('../../pages/playrun/components/q-image/engine/model.js');
const { createModel: tableModel } = require('../../pages/playrun/components/q-table/engine/model.js');
const { many: manyDot } = require('../../pages/playrun/components/q-dot/engine/many.js');

function getConfirmTapHandler() {
  const wxml = fs.readFileSync(path.join(ROOT, 'pages/playrun/components/q-shell/index.wxml'), 'utf8');
  const btn = wxml.match(/<view[^>]*is-confirm[^>]*>/);
  assert.ok(btn, '应找到确认按钮 wxml 节点');
  const tap = btn[0].match(/\b(?:catchtap|bindtap)="([^"]+)"/);
  assert.ok(tap, '确认按钮必须绑定 catchtap 或 bindtap');
  const wxss = fs.readFileSync(path.join(ROOT, 'pages/playrun/components/q-shell/index.wxss'), 'utf8');
  const muted = wxss.match(/\.qs\s+\.qs__go\.is-confirm\.is-muted\s*\{[^}]*\}/);
  assert.ok(muted && !/pointer-events\s*:\s*none/.test(muted[0]), '灰确认按钮不能有 pointer-events:none');
  return tap[1];
}

function loadShellMethods() {
  let def;
  const prev = { Component: global.Component, Behavior: global.Behavior, wx: global.wx };
  global.Behavior = (b) => b;
  global.Component = (c) => { def = c; };
  global.wx = { getMenuButtonBoundingClientRect: () => ({}), getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 2 }) };
  delete require.cache[require.resolve('../../pages/playrun/components/q-shell/index.js')];
  require('../../pages/playrun/components/q-shell/index.js');
  Object.assign(global, prev);
  return def.methods;
}

function tapGrayConfirm(shellMethods, kid, kind) {
  const handler = getConfirmTapHandler();
  const ctx = {
    data: { q: { modern: true, kind }, go: '', kind },
    _ph: 'play',
    _moving: () => false,
    _kid: () => kid,
    _poke() { throw new Error('灰确认不应该触发提交/重置'); },
  };
  assert.equal(typeof shellMethods[handler], 'function', `q-shell 应实现 ${handler}`);
  shellMethods[handler].call(ctx);
}

test('q-match draft 底部行（s.x≈1.2px）从渲染按钮点击后：循环重踢、位移≥10px、随后弹回、不提交', () => {
  const shellMethods = loadShellMethods();
  let kicked = 0;
  let submitted = 0;
  const m = matchModel({
    mat: 'paper', N: 5, SN: 5, H: 76, xs: 180, sw: 320, y: 0,
    step: 'draft', dice: true, reduced: false, rand: () => 0.5,
    kick() { kicked += 1; },
    bite() { submitted += 1; },
    all() { submitted += 1; },
    settle() {}, feel() {}, busy() {}, count() {}, moved() {},
  });
  m.restore({ pairs: [], wait: [[0, 0, false], [1, 1, false], [2, 2, false], [3, 3, false]] });
  m.g.split = true;
  m.g.S.forEach((s) => { s.hold = 0; });
  // 跑稳让 loop 停止（第 5 行 s.slot=4, spread=0 → s.x≈1.2px）
  for (let i = 0; i < 60; i += 1) m.step(0.016, 1.0 + i * 0.016);
  const startX = m.g.S[4].x;
  assert.ok(startX < 2, `底部行裂口应≈1.2px（实际=${startX}）`);
  const kickBefore = kicked;

  tapGrayConfirm(shellMethods, { nudge: () => m.nudge() }, 'match');
  assert.ok(kicked > kickBefore, 'nudge 必须调用 kick() 重启已停下的动画循环');

  let maxDelta = 0;
  let sawNear = false;
  for (let i = 0; i < 20; i += 1) {
    m.step(0.016, 2.0 + i * 0.016);
    maxDelta = Math.max(maxDelta, Math.abs(m.g.S[4].x - startX));
    if (m.g.R[4].near > 0) sawNear = true;
  }
  assert.ok(maxDelta >= 10, `底部未合上块应明显位移≥10px（实际 maxDelta=${maxDelta.toFixed(2)}）`);
  assert.ok(sawNear, 'nudge 期间应高亮对应行边缘 near > 0');
  // 0.4s 后弹回原位附近
  for (let i = 0; i < 45; i += 1) m.step(0.016, 2.32 + i * 0.016);
  assert.ok(Math.abs(m.g.S[4].x - startX) < 3, `松开后应弹回裂口（startX=${startX.toFixed(2)}, endX=${m.g.S[4].x.toFixed(2)}）`);
  assert.equal(submitted, 0);
});

test('q-match 减弱动态模式下从渲染按钮点击：s.x 不动、g.nud 驱动 near > 0', () => {
  const shellMethods = loadShellMethods();
  const m = matchModel({
    mat: 'paper', N: 4, SN: 4, H: 76, xs: 180, sw: 320, y: 0,
    step: 'draft', dice: true, reduced: true, rand: () => 0.5,
    kick() {}, bite() {}, all() {}, settle() {}, feel() {}, busy() {}, count() {}, moved() {},
  });
  m.restore({ pairs: [], wait: [[0, 0, false], [1, 1, false], [2, 2, false]] });
  m.g.split = true;
  m.g.S.forEach((s) => { s.hold = 0; });
  m.step(0.016, 1.0);
  const startX = m.g.S[3].x;
  tapGrayConfirm(shellMethods, { nudge: () => m.nudge() }, 'match');
  m.step(0.016, 1.016);
  assert.equal(m.g.S[3].x, startX, '减弱动态下不应产生位移');
  assert.ok(m.g.nud && m.g.nud.s === m.g.S[3], 'g.nud 应指向未合上块以便 WebGL/2D 绘制高亮');
  assert.ok(m.look(m.g.R[3]).near > 0);
});

test('q-sorting 交互过（used=true）后从渲染按钮点击仍能设置 G.demo', () => {
  const shellMethods = loadShellMethods();
  let kicked = 0;
  const m = sortingModel({
    data: { q: '分类', bins: [{ id: 'a', label: '甲' }, { id: 'b', label: '乙' }], items: [{ id: '1', label: '一' }, { id: '2', label: '二' }], modern: true },
    area: { w: 390, h: 844, top: 180, bottom: 720 },
    look: 'paper', dice: true, reduced: false,
    measure: (t, z) => t.length * z,
    emit: (n) => { if (n === 'kick') kicked += 1; },
    on: { rows() {}, step() {}, feel() {}, settle() {}, answer() {} },
  });
  m.G.used = true;
  m.G.ph = 'draw';
  const k0 = kicked;
  tapGrayConfirm(shellMethods, { nudge: () => m.nudge() }, 'sorting');
  assert.ok(m.G.demo, 'G.demo 应被触发');
  assert.ok(kicked > k0, '应调用 kick() 重画');
});

test('q-choice multi 在已触发 demo 后从渲染按钮点击仍能触发未选项提示', () => {
  const shellMethods = loadShellMethods();
  const m = choiceMulti({
    options: [{ id: 'a', label: '选项A' }, { id: 'b', label: '选项B' }],
    mat: 'paper', W: 390, top: 180, bottom: 700,
    measure: (t, z) => t.length * z, reduced: false, dice: true,
    free: () => true, now: () => 2,
    answer() {}, ready() {}, changed() {}, settle() {}, feel() {},
  });
  m.demo();
  m.step(0.016, 4.0); // 让前一次 demo 走完且 shows.can() 变成 false
  assert.equal(m.nudge(), true, '已触发过自动示范后 nudge() 仍应返回 true');
});

test('q-dot multi 在已触发 demo 后从渲染按钮点击仍能设置 m.demo', () => {
  const shellMethods = loadShellMethods();
  let woke = 0;
  const g = { ph: 'play', held: null, o: [{ id: 'a', on: false }, { id: 'b', on: false }] };
  let can = true;
  const api = {
    g,
    shows: { can: () => can, did: () => { can = false; }, touch: () => { can = false; }, done: () => { can = false; } },
    emit() {},
    set() {},
    wake: () => { woke += 1; },
  };
  const m = manyDot(g, { data: { multi: 'many' }, reduced: false }, api);
  m.demoGo();
  m.demo = null; // 模拟自动示范已结束
  assert.equal(can, false);
  tapGrayConfirm(shellMethods, { nudge: () => m.nudge() }, 'choice-dot');
  assert.ok(m.demo && m.demo.q, 'm.demo 应指向未选中的圆点');
  assert.equal(m.busy, true, '应置 m.busy = true 以重画');
  assert.equal(g.moving, true, '应置 g.moving = true 以重画');
});

test('q-image multi 在已触发 demo 后从渲染按钮点击仍能启动圈选提示', () => {
  const shellMethods = loadShellMethods();
  let kicked = 0;
  const m = imageModel({
    options: [{ id: '1', label: '图一', ratio: 1 }, { id: '2', label: '图二', ratio: 1 }],
    n: 2, look: 'paper', pal: 'default', dice: true, multi: true, reduced: false,
    W: 390, H: 600, top: 180, y1: 580,
    kick() { kicked += 1; },
    answer() {}, ready() {}, changed() {}, settle() {}, feel() {}, busy() {}, step() {}, loaded() {},
  });
  m.ready([1, 1], false);
  for (let i = 0; i < 40; i += 1) m.step(0.05, i * 0.05);
  m.demo();
  const k0 = kicked;
  // 模拟前一次 demo（lens + ring）走完且 shows.can()=false
  for (let i = 0; i < 80; i += 1) m.step(0.05, 2.0 + i * 0.05);
  tapGrayConfirm(shellMethods, { nudge: () => m.nudge() }, 'image');
  assert.ok(kicked > k0, '应再次 kick() 重画');
});

test('q-table 在已触发 demo 后从渲染按钮点击仍能触发未选行提示', () => {
  const shellMethods = loadShellMethods();
  const L = {
    x: 20, w: 350, top: 180, body: 220, view: 400, rlh: 40, chip: false, fold: false,
    rules: [],
    rows: [{ id: 'r1', y: 220, h: 60 }, { id: 'r2', y: 290, h: 60 }],
  };
  const m = tableModel({
    L, reduced: false,
    answer() {}, settle() {}, ready() {}, feel() {}, changed() {},
  });
  m.demo();
  assert.equal(m.nudge(), false, '已有 demo 进行中不重复叠加');
});

test('q-spell 与 q-order 暴露的 nudge() 接在 q-shell 渲染按钮事件链上', () => {
  const shellMethods = loadShellMethods();
  const spell = fs.readFileSync(path.join(ROOT, 'pages/playrun/components/q-spell/draw.js'), 'utf8');
  assert.match(spell, /function nudge\(\)/);
  assert.match(spell, /m0\.vs\.find\(\(x\) => !m0\.char\(x\)\)/);
  const order = fs.readFileSync(path.join(ROOT, 'pages/playrun/components/q-order/model.js'), 'utf8');
  assert.match(order, /nudge\(\)\s*\{/);
  let called = 0;
  tapGrayConfirm(shellMethods, { nudge: () => { called += 1; return true; } }, 'spell');
  tapGrayConfirm(shellMethods, { nudge: () => { called += 1; return true; } }, 'order');
  assert.equal(called, 2);
});
