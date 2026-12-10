'use strict';
// 车道 VERDICT 1210 · 7(verdict ripple):原型 ditherWave 每一下判对 / 判错都有 —— 点阵波 + 判定圈 + 色差抖字。
// 这边玩法只在「自己交的那一下」才扫;回执从别处来(重进 / 预览 / harness / 别的路径)什么都没有。
// 现在分发器看见任何玩法刚判,都交台面补一下;同一下经几层进来只画一次;不带卡框的内嵌玩法也圈;整屏不圈(原型同)。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const STAGE = 'pages/playkit/components/play-stage/';
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const R = require('../../pages/playkit/utils/verdict-receipt.js');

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
    next() { const e = [...q.entries()].sort((a, b) => a[1].ms - b[1].ms)[0]; if (!e) return null; q.delete(e[0]); e[1].fn(); return e[1].ms; },
    size() { return q.size; },
    restore() { global.setTimeout = real.s; global.clearTimeout = real.c; },
  };
}
function stage(def, data) {
  const log = [];
  const st = Object.assign({
    data: Object.assign({}, def.data, { show: true, reducedMotion: false, card: false, cardInline: false }, data),
    setData(p) { log.push(p); Object.assign(this.data, p); },
    selectOwnerComponent() { return null; },
    triggerEvent() {},
  }, def.methods);
  st.log = log;
  return st;
}

test('任何玩法刚判对 / 判错都出信号(不看兜底名单);第一次见到、换了一局不算', () => {
  for (const type of ['qa', 'sort', 'accusation', 'barter', 'compare', 'typein', 'estimate']) {
    const a = R.snap(true, { type, sessionId: 1 });
    assert.deepEqual(R.judged(a, R.snap(true, { type, sessionId: 1, passed: true })), { ok: true }, type);
    assert.deepEqual(R.judged(a, R.snap(true, { type, sessionId: 1, failureSeq: 1 })), { ok: false }, type);
    assert.equal(R.judged(null, a), null);
    assert.equal(R.judged(a, R.snap(true, { type, sessionId: 2, passed: true })), null);
  }
});

test('分发器:回执一判就叫台面 judged(),兜底名单外的玩法也叫', () => {
  const calls = [];
  const host = { _pkStage: { judged: (ok) => calls.push(['judged', ok]), receipt: (ok) => calls.push(['receipt', ok]) } };
  R.watch(host, true, { type: 'qa', sessionId: 3 });
  R.watch(host, true, { type: 'qa', sessionId: 3, passed: true });
  assert.deepEqual(calls, [['judged', true]]);
  calls.length = 0;
  R.watch(host, true, { type: 'pricepair', sessionId: 4 });
  R.watch(host, true, { type: 'pricepair', sessionId: 4, failureSeq: 1 });
  assert.deepEqual(calls, [['judged', false], ['receipt', false]]);
});

test('台面:判对 = 色差(ok → ok2 → 收)+ 内嵌卡外一圈;同一下经几层进来只画一次', () => {
  const def = load(STAGE + 'index.js');
  const t = fakeTimers();
  try {
    const st = stage(def, { card: true });
    st.judged(true);
    assert.equal(st.data.chroma, 'ok');
    assert.equal(st.data.ringOn, true); assert.equal(st.data.ringBad, false);
    const n = st.log.length;
    st.ring(false); st.judged(true);   // 玩法自己的那一下 + 兜底:不重画
    assert.equal(st.log.length, n);
    assert.equal(t.next(), 80);   // VERDICT 1210-8:先是露出卡底那一下(这里没有 wx,不动)
    t.next(); assert.equal(st.data.chroma, 'ok2');
    t.next(); assert.equal(st.data.chroma, 'ok-end');   // FEEDBACK 1210:最后一段 240ms 退干净再摘类
    t.next(); assert.equal(st.data.chroma, '');
  } finally { t.restore(); }
});

test('台面:判错 = 红色差 + 淡红闪 + 红圈;不带卡框的内嵌玩法也圈(ringHost);整屏不圈但照样扫波 / 色差', () => {
  const def = load(STAGE + 'index.js');
  const t = fakeTimers();
  try {
    let st = stage(def, { cardInline: true });
    st.judged(false);
    assert.equal(st.data.chroma, 'bad'); assert.equal(st.data.flash, true);
    assert.equal(st.data.ringHost, true); assert.equal(st.data.ringOn, true); assert.equal(st.data.ringBad, true);
    st = stage(def, {});
    st.judged(true);
    assert.equal(st.data.chroma, 'ok');
    assert.equal(st.data.ringOn, false); assert.equal(st.data.ringHost, false);
    st = stage(def, { reducedMotion: true, card: true });
    st.judged(true);
    assert.equal(st.data.chroma, ''); assert.equal(st.data.ringOn, false);
  } finally { t.restore(); }
});

test('模板:色差类挂在台面根上;判定圈在卡框或自画卡的内嵌玩法上都在;WXSS 不加关键帧、只过渡 text-shadow', () => {
  const wxml = read(STAGE + 'index.wxml');
  assert.match(wxml, /\{\{chroma \? 'st--chroma-' \+ chroma : ''\}\}/);
  assert.match(wxml, /<view wx:if="\{\{card \|\| ringHost\}\}" class="gk-ring/);
  assert.match(wxml, /<canvas wx:if="\{\{waveOn\}\}" type="2d" id="st-wave"/);
  assert.doesNotMatch(wxml, /\.length/);
  const css = read(STAGE + 'index.wxss');
  const part = css.slice(css.indexOf('.st__body { transition: text-shadow'));
  for (const c of ['ok', 'ok2', 'bad']) assert.match(part, new RegExp('\\.st--chroma-' + c + ' \\.st__body \\{ text-shadow:'));
  assert.doesNotMatch(part, /@keyframes|transition:[^;]*(height|margin|top|bottom|all)/);
});
