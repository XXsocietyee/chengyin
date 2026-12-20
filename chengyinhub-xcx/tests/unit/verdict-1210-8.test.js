'use strict';
// 车道 VERDICT 1210 · 8(verdict: barter wrong fits):判定之后结果行露在屏上 —— 原型 gameApi 追加 .gres 后 60ms
// r.scrollIntoView({ block: 'nearest' })(games.js:75)。内嵌卡判定后卡底落在故事滚动区下面,就把故事推到正好露出卡底。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const STAGE = 'pages/playkit/components/play-stage/';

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
  const q = new Map(); let seq = 0;
  global.setTimeout = (fn, ms) => { q.set(++seq, { fn, ms: ms || 0 }); return seq; };
  global.clearTimeout = (id) => { q.delete(id); };
  return { q, run(ms) { [...q.entries()].filter(([, t]) => t.ms === ms).forEach(([id, t]) => { q.delete(id); t.fn(); }); }, restore() { global.setTimeout = real.s; global.clearTimeout = real.c; } };
}
/** 假 wx:台面根 .st 的位置 + 故事滚动区(屏高 667 / 812 时滚动区底边) */
function fakeWx(card, view, scrolls) {
  const mk = (pick) => {
    const qs = [];
    const api = {
      in() { return api; },
      select(sel) { qs.push(sel); return api; },
      boundingClientRect() { return api; },
      fields() { return api; },
      exec(cb) { cb(qs.map(pick)); },
    };
    return api;
  };
  return { createSelectorQuery: () => mk((sel) => (sel === '.st' ? card : (view ? Object.assign({ node: { scrollTo: (o) => scrolls.push(o) } }, view) : null))) };
}
function stage(def, data) {
  return Object.assign({
    data: Object.assign({}, def.data, { show: true, reducedMotion: false, card: true }, data),
    setData(p) { Object.assign(this.data, p); },
    selectOwnerComponent() { return null; },
    triggerEvent() {},
  }, def.methods);
}

test('判错 / 判对后 80ms 量一次:卡底在滚动区下面 → 推上来正好露出卡底 + 16px;已在屏上不动', () => {
  const def = load(STAGE + 'index.js');
  const prev = global.wx;
  for (const H of [667, 812]) {
    const t = fakeTimers();
    const scrolls = [];
    try {
      // 以物换物判错:卡从 300px 开始、高 760px,✗ 一行在卡底 —— 两种屏高都落在屏外
      global.wx = fakeWx({ top: 300, bottom: 1060 }, { top: 0, bottom: H, scrollTop: 500 }, scrolls);
      const st = stage(def);
      st.nudge();
      t.run(80);
      assert.deepEqual(scrolls, [{ top: 500 + (1060 + 96 - H), animated: true }], 'H=' + H);   // 真机 1219 R2(K-R2-3):让出底部渐隐 + 右下圆钮 160rpx(375 宽 = 80px)+ 16px
      scrolls.length = 0;
      global.wx = fakeWx({ top: 100, bottom: H - 120 }, { top: 0, bottom: H, scrollTop: 500 }, scrolls);
      const st2 = stage(def, { reducedMotion: true });
      st2.ring(false);
      t.run(80);
      assert.deepEqual(scrolls, [], '卡底已经在屏上');
    } finally { t.restore(); }
  }
  global.wx = prev;
});

test('减弱动态:照样露出,只是不带动画;整屏不量;不在故事流里(查不到滚动区)不动', () => {
  const def = load(STAGE + 'index.js');
  const prev = global.wx;
  const t = fakeTimers();
  const scrolls = [];
  try {
    global.wx = fakeWx({ top: 300, bottom: 900 }, { top: 0, bottom: 667, scrollTop: 0 }, scrolls);
    const rm = stage(def, { reducedMotion: true });
    rm.ring(true);
    t.run(80);
    assert.deepEqual(scrolls, [{ top: 329, animated: false }]);   // 900 + 96 − 667
    scrolls.length = 0;
    const full = stage(def, { card: false });
    full.ring(false);
    assert.equal([...t.q.values()].filter((x) => x.ms === 80).length, 0, '整屏不排');
    global.wx = fakeWx({ top: 300, bottom: 900 }, null, scrolls);
    stage(def).ring(false);
    t.run(80);
    assert.deepEqual(scrolls, []);
  } finally { t.restore(); global.wx = prev; }
});

test('源码:对照原型 scrollIntoView nearest;卸载时清掉定时器', () => {
  const js = fs.readFileSync(path.join(ROOT, STAGE + 'index.js'), 'utf8');
  assert.match(js, /scrollIntoView\(\{ block: 'nearest' \}\)\(games\.js:75\)/);
  assert.match(js, /detached\(\) \{[^}]*clearTimeout\(this\._revealT\)/);
});

test('排版:以物换物判定那一行(✓ / ✗ 与冷却)排在「重来」上面;连线内嵌档判定块排在「确认连线」上面', () => {
  const kit = (n) => fs.readFileSync(path.join(ROOT, 'pages/playkit/components/' + n + '/index.wxml'), 'utf8');
  const bt = kit('playkit-barter');
  const undo = bt.indexOf('<view class="bt__undo"');
  assert.ok(undo > 0);
  for (const k of ['<view class="gres gres--ok"', '<view class="gres gres--bad', '<view class="pk-cd"']) assert.ok(bt.indexOf(k) > 0 && bt.indexOf(k) < undo, k);
  const ma = kit('playkit-match');
  const inl = ma.indexOf('<view class="ma__res {{won ?');
  const cta = ma.indexOf('class="g-btn gk-btn {{inline ? \'ma__cta--in\'');
  assert.ok(inl > 0 && cta > 0 && inl < cta);
  const cf = kit('playkit-classify');
  assert.ok(cf.indexOf('<view class="cf__res') < cf.indexOf('class="g-btn gk-btn'), '分类本来就在按钮上面');
});
