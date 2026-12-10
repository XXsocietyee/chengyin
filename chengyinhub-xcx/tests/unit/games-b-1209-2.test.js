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

// 盲品判对判错句、慢任务刮开给继续已由 master ec557cba 落地(audit-games-1208-5 覆盖),这里只测本 PR 剩下的时间轴对照
test('时间轴对照:内嵌标对 / 次数用完,卡里有「继续」(原型 api.ok / api.done)', () => {
  const wxml = read(KIT + 'playkit-compare/index.wxml');
  assert.match(wxml, /wx:if="\{\{inline && \(verdict === 'ok' \|\| finished\)\}\}" class="g-btn gk-btn so__cta--in pe pe--up" bindtap="onClose"/);
});
