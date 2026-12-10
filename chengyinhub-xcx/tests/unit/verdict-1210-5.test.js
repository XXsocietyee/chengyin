'use strict';
// 车道 VERDICT 1210 · 5:整屏玩法判对也不盖判定屏(原型 fullShell 走同一个 gameApi.ok:卡里追加 ✓ + 一句 + 「继续」)。
const { test } = require('node:test');
const { zhSource } = require('../helpers/i18n-zh-source.js');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const STAGE = 'pages/playkit/components/play-stage/';
const read = (p) => zhSource(path.join(ROOT, p));

function load(rel) {
  let def = null;
  const prevC = global.Component, prevB = global.Behavior;
  global.Behavior = (b) => b; global.Component = (d) => { def = d; };
  const file = path.join(ROOT, rel);
  delete require.cache[require.resolve(file)];
  try { require(file); } finally { global.Component = prevC; global.Behavior = prevB; }
  return def;
}
function fakeTimers() {
  const real = { s: global.setTimeout, c: global.clearTimeout };
  let seq = 0; const q = new Map();
  global.setTimeout = (fn, ms) => { q.set(++seq, { fn, ms: ms || 0 }); return seq; };
  global.clearTimeout = (id) => { q.delete(id); };
  return {
    run(upTo) { [...q.entries()].filter(([, t]) => t.ms <= upTo).sort((a, b) => a[1].ms - b[1].ms).forEach(([id, t]) => { if (q.delete(id)) t.fn(); }); },
    restore() { global.setTimeout = real.s; global.clearTimeout = real.c; },
  };
}
function stage(def, data) {
  const events = [];
  const st = Object.assign({
    data: Object.assign({}, def.data, { show: true, selfResult: false, cardInline: false, reducedMotion: true }, data),
    setData(p) { Object.keys(p).forEach((k) => { if (k.indexOf('.') < 0) this.data[k] = p[k]; else { const [a, b] = k.split('.'); this.data[a] = Object.assign({}, this.data[a], { [b]: p[k] }); } }); },
    selectOwnerComponent() { return null; },
    triggerEvent(name, detail) { events.push([name, detail]); },
    _stopTick() {}, _stopDeadline() {},
  }, def.methods);
  st.events = events;
  return st;
}

test('整屏判对:不出判定屏,出 ✓ + 那一句 + 继续;点继续仍走原来的 verdicttap', () => {
  const def = load(STAGE + 'index.js');
  const t = fakeTimers();
  try {
    const st = stage(def);
    st.win('走够了');
    t.run(200);
    assert.equal(st.data.verdict, 'win');
    assert.equal(st.data.rowWin, true);
    assert.equal(st.data.rowFull, true);
    assert.deepEqual(st.data.rcpt, { ok: true, t: '走够了', fade: false, inl: false });
    st.onStageTap();
    assert.deepEqual(st.events.find((e) => e[0] === 'verdicttap'), ['verdicttap', { kind: 'win', timedOut: false }]);
    st.begin({ immediate: true });
    assert.equal(st.data.rowFull, false);
  } finally { t.restore(); }
});

test('内嵌卡不出这颗继续(FLOW 管卡后面);分支结局(neutral)和结果自己画的照旧', () => {
  const def = load(STAGE + 'index.js');
  const t = fakeTimers();
  try {
    let st = stage(def, { cardInline: true }); st.win('x'); t.run(200);
    assert.equal(st.data.rowWin, true); assert.equal(st.data.rowFull, false);
    st = stage(def); st.win('结局', { neutral: true }); t.run(200);
    assert.equal(st.data.rowWin, false); assert.equal(st.data.rowFull, false);
    st = stage(def, { selfResult: true }); st.win('x'); t.run(200);
    assert.equal(st.data.rowFull, false); assert.equal(st.data.rcpt, null);
  } finally { t.restore(); }
});

test('模板:继续是台面里一颗没有自己 handler 的钮(冒泡到 st 的 onStageTap);判定屏让位给 rowWin;不用 .length', () => {
  const wxml = read(STAGE + 'index.wxml');
  assert.match(wxml, /<view wx:if="\{\{rowFull\}\}" class="st__go" aria-role="button" aria-label="继续"[^>]*>继续<\/view>/);
  assert.doesNotMatch(wxml.match(/<view wx:if="\{\{rowFull\}\}"[^>]*>/)[0], /bindtap|catchtap/);
  assert.match(wxml, /<view class="st [^"]*" wx:if="\{\{show\}\}" bindtap="onStageTap"/);
  assert.match(wxml, /<cy-play-verdict show="\{\{verdict !== '' && !selfResult && !rowWin\}\}"/);
  assert.doesNotMatch(wxml, /\.length/);
  const css = read(STAGE + 'index.wxss');
  const rule = css.slice(css.indexOf('.st__go {'), css.indexOf('.st__go--press'));
  assert.match(rule, /background: var\(--gk-hi/);
  assert.doesNotMatch(rule, /@keyframes|transition:[^;]*(height|margin|top|bottom|all)/);
});
