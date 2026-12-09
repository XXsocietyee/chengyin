'use strict';
// GAMES-B 1209 · 第 2 组:盲品 / 跨日慢任务 / 时间轴对照 的结果句与「继续」。docs/handoff/proto-parity-1208/AUDIT-GAMES.md lane B。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const KIT = 'pages/playkit/components/';
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

function load(kit) {
  let def = null;
  const prevC = global.Component, prevB = global.Behavior;
  global.Behavior = (b) => b;
  global.Component = (d) => { def = d; };
  const file = path.join(ROOT, KIT + 'playkit-' + kit + '/index.js');
  delete require.cache[require.resolve(file)];
  try { require(file); } finally { global.Component = prevC; global.Behavior = prevB; }
  return def;
}
function mount(def, props) {
  const events = [];
  const inst = Object.assign({ data: Object.assign({}, def.data, { reducedMotion: true }, props),
    setData(p) { Object.assign(this.data, p); }, triggerEvent(name, detail) { events.push({ name, detail }); },
    selectComponent: () => null }, def.methods);
  return { inst, events };
}

test('盲品:答错 → 就地红字「不是这一种」(原型 api.bad(…, true)),2.7s 收', () => {
  const def = load('blindtaste');
  const { inst } = mount(def, { show: true, options: [{ key: 'A', label: '乌龙' }], attempts: 0, mistakeCooldownSec: 0 });
  def.observers['show, selectedKey, locked'].call(inst, true, '', false);
  inst.data.attempts = 1;
  def.observers.attempts.call(inst, 1);
  assert.deepEqual(inst.data.gres, { ok: false, t: '不是这一种', quiet: true, fade: false });
  def.lifetimes.detached.call(inst);
});

test('盲品:答对 → 就地无字 + 「继续」(原型 api.ok(d.okText || \'\', …, true))', () => {
  const def = load('blindtaste');
  const { inst } = mount(def, { show: true, options: [{ key: 'A', label: '乌龙' }], answering: true });
  def.observers['show, selectedKey, locked'].call(inst, true, 'A', true);
  assert.equal(inst.data.gres.ok, true);
  assert.equal(inst.data.gres.quiet, true);
  const wxml = read(KIT + 'playkit-blindtaste/index.wxml');
  assert.match(wxml, /class="sbtn2 pri" wx:if="\{\{gres\.ok\}\}" bindtap="onClose"[^>]*>继续</);
  def.lifetimes.detached.call(inst);
});

test('跨日慢任务:刮开 → 「继续」(原型 scratch onReveal → api.ok)', () => {
  const def = load('slowtask');
  const { inst } = mount(def, { show: true, started: true, claimed: true });
  inst.onRevealed();
  assert.equal(inst.data.gres.ok, true);
  const body = read(KIT + 'playkit-slowtask/body.wxml');
  assert.match(body, /threshold="0\.4" bind:reveal="onRevealed"/);
  assert.match(body, /wx:elif="\{\{gres && gres\.ok\}\}" class="sbtn2 pri pk-in" bindtap="onClose"/);
  assert.match(body, /<cy-btn wx:elif="\{\{gres && gres\.ok\}\}" variant="primary" bindtap="onClose">继续<\/cy-btn>/);
});

test('时间轴对照:内嵌标对 / 次数用完,卡里有「继续」(原型 api.ok / api.done)', () => {
  const wxml = read(KIT + 'playkit-compare/index.wxml');
  assert.match(wxml, /wx:if="\{\{inline && \(verdict === 'ok' \|\| finished\)\}\}" class="g-btn gk-btn so__cta--in pe pe--up" bindtap="onClose"/);
});
