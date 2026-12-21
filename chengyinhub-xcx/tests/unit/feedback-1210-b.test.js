'use strict';
// 车道 FEEDBACK 1210 · B(推理组:排序 / 连线 / 分类 / 以物换物 / 指认 / 时间轴对照):判对 / 判错的反馈照原型
// (games.js gameApi.ok / bad,moregames.js KIT.accusation / KIT.compare),每一次新的判定都完整重播,
// 同值回流 / 重进旧视图不重播(原型重开是新的一局)。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const KIT = 'pages/playkit/components/';
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const judgeHaptic = require(path.join(ROOT, 'pages/playkit/utils/judge-haptic.js'));

function load(name) {
  let def = null;
  const prevC = global.Component, prevB = global.Behavior;
  global.Behavior = (b) => b; global.Component = (d) => { def = d; };
  const file = path.join(ROOT, KIT + name + '/index.js');
  delete require.cache[require.resolve(file)];
  try { require(file); } finally { global.Component = prevC; global.Behavior = prevB; }
  return def;
}

/** 假定时器 + 假时钟(gk-result / judge-haptic / 台面的去重都看 Date.now)+ 假 wx.vibrateShort */
function env() {
  const real = { s: global.setTimeout, c: global.clearTimeout, i: global.setInterval, ci: global.clearInterval, now: Date.now, wx: global.wx };
  let seq = 0, now = 1e6; const q = new Map(); const vib = [];
  global.setTimeout = (fn, ms) => { q.set(++seq, { fn, at: now + (ms || 0) }); return seq; };
  global.clearTimeout = (id) => { q.delete(id); };
  global.setInterval = () => ++seq; global.clearInterval = () => {};
  Date.now = () => now;
  global.wx = { vibrateShort(o) { vib.push(o.type); } };
  judgeHaptic.reset();
  return {
    vib,
    advance(ms) {
      const end = now + ms;
      for (;;) {
        const due = [...q.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        q.delete(due[0]); now = Math.max(now, due[1].at); due[1].fn();
      }
      now = end;
    },
    restore() {
      judgeHaptic.reset();
      Object.assign(global, { setTimeout: real.s, clearTimeout: real.c, setInterval: real.i, clearInterval: real.ci });
      Date.now = real.now; global.wx = real.wx;
    },
  };
}

function inst(def, props) {
  const stage = { nudges: 0, rings: [], begin() {}, nudge() { this.nudges += 1; }, ring(bad) { this.rings.push(!!bad); } };
  const comp = Object.assign({
    data: Object.assign({ reducedMotion: false }, def.data, props),
    setData(p, cb) {
      Object.keys(p).forEach((k) => {
        if (k.indexOf('.') < 0 && k.indexOf('[') < 0) this.data[k] = p[k];
        else { const [a, b] = k.split('.'); this.data[a] = Object.assign({}, this.data[a], { [b]: p[k] }); }
      });
      if (typeof cb === 'function') cb();
    },
    selectComponent(sel) { return sel === '#cy-play-stage' ? stage : null; },
    triggerEvent() {},
  }, def.methods);
  comp.stage = stage;
  return comp;
}
const VERDICT = 'attempts, passed, lastCorrect';
function receipt(def, c, attempts, passed) { Object.assign(c.data, { attempts, passed, lastCorrect: passed }); def.observers[VERDICT].call(c, attempts, passed, passed); }

/* ---------------- 排序 ---------------- */

test('排序:每一次新的判错都重播 —— 重震 + 红波 + ✗ 重建(fbSeq 换键);判错那句留着不淡(真机 1219)', () => {
  const t = env();
  try {
    const def = load('playkit-sort');
    const c = inst(def, { show: true, items: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], attempts: 0, passed: false, finished: false });
    def.observers['show, items'].call(c, true, c.data.items);
    c.onSubmit();
    receipt(def, c, 1, false);
    assert.equal(c.data.verdict, 'no'); assert.equal(c.data.fbSeq, 1);
    assert.deepEqual(t.vib, ['heavy']); assert.equal(c.stage.nudges, 1);
    t.advance(1000);
    c.onSubmit();
    receipt(def, c, 2, false);
    assert.equal(c.data.fbSeq, 2, '第二次判错 ✗ 一行重建');
    assert.deepEqual(t.vib, ['heavy', 'heavy']); assert.equal(c.stage.nudges, 2, '第二次判错红波再扫一遍');
    t.advance(5000); assert.equal(c.data.fbFade, false); assert.equal(c.data.verdict, 'no', '真机 1219:判错那句留到下一次判定');
  } finally { t.restore(); }
});

test('排序:判错那一行不定时淡掉,留到玩家动手;一挪就收起,「确认顺序」回到眼前(z25 真机:被挤出屏外)', () => {
  const t = env();
  try {
    const def = load('playkit-sort');
    const c = inst(def, { show: true, items: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], attempts: 0, passed: false, finished: false });
    def.observers['show, items'].call(c, true, c.data.items);
    c.onSubmit(); receipt(def, c, 1, false);
    t.advance(5000); assert.equal(c.data.fbFade, false); assert.equal(c.data.verdict, 'no', '真机 1219:不再定时淡掉');
    c.onMove({ currentTarget: { dataset: { i: 0, d: 'down' } } });
    assert.equal(c.data.rows[0].id, 'b');
    assert.equal(c.data.verdict, '', 'z25:动手改了就收起判错那一块');
  } finally { t.restore(); }
});

test('排序:同值回流 / 重进旧视图不重播判错(不震、不扫;✗ 与回复静态留着);判对后回流也不再震', () => {
  const t = env();
  try {
    const def = load('playkit-sort');
    // 重进:打开时 attempts 已是 2(上次错过),之后回执同值
    const c = inst(def, { show: true, items: [{ id: 'a', label: 'A' }], attempts: 2, passed: false, finished: false });
    def.observers['show, items'].call(c, true, c.data.items);
    receipt(def, c, 2, false);
    // 真机 1219 z23 业主:判错那一块(✗ + 失败回复)留到下一次作答,同问答 —— 重进时静态摆着,但不震、不扫波
    assert.equal(c.data.verdict, 'no'); assert.deepEqual(t.vib, []); assert.equal(c.stage.nudges, 0);
    // 之后真的再交一次、判对:照常出
    c.onSubmit(); receipt(def, c, 3, true);
    assert.equal(c.data.verdict, 'ok'); assert.deepEqual(c.stage.rings, [false]);
    t.advance(60); assert.deepEqual(t.vib, ['light', 'medium'], '判对 = [15,40,25]:轻一下,55ms 后稍重一下');
    t.advance(2000);
    receipt(def, c, 3, true);   // 回流
    assert.deepEqual(t.vib, ['light', 'medium']); assert.deepEqual(c.stage.rings, [false]);
  } finally { t.restore(); }
});

/* ---------------- 连线 ---------------- */

test('连线:没连满点「确认连线」= 原型 api.bad(\'还有没连上的\'):重震 + 红波,每点一次 ✗ 都重建', () => {
  const t = env();
  try {
    const def = load('playkit-match');
    const c = inst(def, { show: true, total: 3, attempts: 0, passed: false });
    c._pairedCount = 1;
    c.onSubmit();
    assert.equal(c.data.verdict, 'inc'); assert.equal(c.data.fbSeq, 1);
    assert.deepEqual(t.vib, ['heavy']); assert.equal(c.stage.nudges, 1);
    t.advance(800);
    c.onSubmit();
    assert.equal(c.data.fbSeq, 2); assert.deepEqual(t.vib, ['heavy', 'heavy']); assert.equal(c.stage.nudges, 2);
  } finally { t.restore(); }
});

test('连线:判错那一行不定时淡掉、回流同值不重播;玩家一改线就收起(z25 真机:「确认连线」被挤出屏外)', () => {
  const t = env();
  try {
    const def = load('playkit-match');
    const c = inst(def, { show: true, left: [{ id: 'a' }, { id: 'b' }], right: [{ id: '1' }, { id: '2' }], attempts: 0, passed: false });
    def.observers['show, left, right'].call(c, true, c.data.left, c.data.right);
    c._pairedCount = 2; c._pairs = [['a', '1'], ['b', '2']];
    c.onSubmit(); receipt(def, c, 1, false);
    assert.equal(c.data.verdict, 'no'); assert.equal(c.stage.nudges, 1);
    t.advance(1000);
    receipt(def, c, 1, false);
    assert.equal(c.stage.nudges, 1); assert.deepEqual(t.vib, ['heavy']);
    t.advance(1700); assert.equal(c.data.verdict, 'no', '真机 1219:判错那句不再定时淡掉');
    c._paintPairs([['a', '1']], '', null, null, '', '');
    assert.equal(c.data.verdict, '', 'z25:改了线就收起判错那一块');
  } finally { t.restore(); }
});

/* ---------------- 分类 ---------------- */

test('分类:判错保留放法(真机 1219 K5),点小标签拿回再分;回流同值不动玩家正在改的牌', () => {
  const t = env();
  try {
    const def = load('playkit-classify');
    const items = [{ id: 'x', label: 'X' }, { id: 'y', label: 'Y' }], bins = [{ id: 'b1', label: '一' }, { id: 'b2', label: '二' }];
    const c = inst(def, { show: true, items, bins, attempts: 0, passed: false });
    def.observers['show, items, bins'].call(c, true, items, bins);
    c.onDropTop({ currentTarget: { dataset: { b: 'b1' } } });
    t.advance(40);
    c.onDropTop({ currentTarget: { dataset: { b: 'b1' } } });   // 最后一张放下就交
    receipt(def, c, 1, false);
    assert.equal(c.data.verdict, 'no'); assert.equal(c.data.placed, 2, '判错不收牌'); assert.equal(c.data.stack.length, 0);
    assert.deepEqual(t.vib, ['heavy']); assert.equal(c.stage.nudges, 1);
    c.onTakeBack({ currentTarget: { dataset: { i: 1 } } });
    assert.equal(c.data.placed, 1);
    assert.equal(c.data.verdict, 'no', '拿回一张不撤掉 ✗ 一行');
    receipt(def, c, 1, false);   // 回流
    assert.equal(c.data.placed, 1, '回流不收牌'); assert.equal(c.stage.nudges, 1);
  } finally { t.restore(); }
});

/* ---------------- 时间轴对照 ---------------- */

test('时间轴对照:标对 = [15,40,25] + 彩色波(原型 api.ok);标错 = 重震 + 红波;回流不重播', () => {
  const t = env();
  try {
    const def = load('playkit-compare');
    const left = { items: [{ id: 'l1' }] }, right = { items: [{ id: 'r1' }] };
    const c = inst(def, { show: true, left, right, attempts: 0, passed: false, finished: false, lastMarked: [] });
    def.observers['show, left, right'].call(c, true, left, right);
    c.onToggle({ currentTarget: { dataset: { id: 'l1' } } });
    t.vib.length = 0;
    c.onSubmit(); t.vib.length = 0;
    receipt(def, c, 1, false);
    assert.equal(c.data.verdict, 'no'); assert.deepEqual(t.vib, ['heavy']); assert.equal(c.stage.nudges, 1);
    receipt(def, c, 1, false);
    assert.deepEqual(t.vib, ['heavy']); assert.equal(c.stage.nudges, 1);
    t.advance(1000);
    c.onSubmit(); t.vib.length = 0;
    receipt(def, c, 2, true);
    assert.equal(c.data.verdict, 'ok'); assert.deepEqual(c.stage.rings, [false]);
    t.advance(60); assert.deepEqual(t.vib, ['light', 'medium'], '标对以前没有触感');
  } finally { t.restore(); }
});

/* ---------------- 指认 ---------------- */

function accuse() {
  const def = load('playkit-accusation');
  const c = inst(def, { show: true, inline: true, suspects: [{ id: 'a', name: '甲' }, { id: 'b', name: '乙' }], cur: 0, confirmOpen: true });
  const outcome = Object.keys(def.observers).find((k) => k.startsWith('outcome, pending, show'));
  return { def, c, outcome: (o) => def.observers[outcome].call(c, o, false, true) };
}

test('指认结案:[15,40,25] + 彩色波在结局升起 1100ms 后(原型 end(true) → setTimeout(api.ok, 1100))', () => {
  const t = env();
  try {
    const { c, outcome } = accuse();
    c.onConfirmGo(); t.vib.length = 0;
    outcome('SOLVED');
    assert.deepEqual(t.vib, []); assert.deepEqual(c.stage.rings, []);
    t.advance(1099); assert.deepEqual(t.vib, []);
    t.advance(1); assert.deepEqual(c.stage.rings, [false]);
    t.advance(60); assert.deepEqual(t.vib, ['light', 'medium']);
  } finally { t.restore(); }
});

test('指认失败:只重震一下,不扫红波、不闪红圈(原型 end(false) 只有 vibrate(60))', () => {
  const t = env();
  try {
    const { c, outcome } = accuse();
    c.onConfirmGo(); t.vib.length = 0;
    outcome('FAILED');
    t.advance(2000);
    assert.deepEqual(t.vib, ['heavy']); assert.equal(c.stage.nudges, 0); assert.deepEqual(c.stage.rings, []);
  } finally { t.restore(); }
});

test('指错(还能再指):每一次那一行都重新升上来 + 重震 + 红波(原型 judge():摘 is-show → 回流 → 再挂)', () => {
  const t = env();
  try {
    const { def, c } = accuse();
    for (let n = 1; n <= 2; n += 1) {
      c.setData({ confirmOpen: true });
      c.onConfirmGo();
      def.observers.wrongAttempt.call(c, true);
      assert.equal(c.data.errOn, false, '第 ' + n + ' 次:先落回起点');
      t.advance(34); assert.equal(c.data.errOn, true);
      assert.equal(c.stage.nudges, n);
      c._sending = false;   // 回执到了(outcome 观察者 releaseSubmit)
      t.advance(1000);
    }
    assert.deepEqual(t.vib.filter((v) => v === 'heavy'), ['heavy', 'heavy']);
    def.observers.wrongAttempt.call(c, true);   // 回流:没交就不重播
    assert.equal(c.stage.nudges, 2);
  } finally { t.restore(); }
  assert.match(read(KIT + 'playkit-accusation/index.wxml'), /class="ac__err \{\{wrongAttempt && errOn \? 'is-show' : ''\}\}"/);
});

/* ---------------- 契约:结果块入场 / 重建 ---------------- */

test('排序 / 连线 / 分类:结果块按 fbSeq 换键重建,记号 seq 跟 fbSeq;入场 = 原型 gkIn(.4s ease,12px,6px 糊)', () => {
  for (const [name, p, n] of [['sort', 'so', 2], ['match', 'ma', 2], ['classify', 'cf', 1]]) {
    const wxml = read(KIT + 'playkit-' + name + '/index.wxml'), wxss = read(KIT + 'playkit-' + name + '/index.wxss');
    const keyed = wxml.match(new RegExp('<block wx:for="\\{\\{\\[fbSeq\\]\\}\\}" wx:for-item="fbk" wx:key="\\*this"><view class="' + p + '__res ', 'g')) || [];
    assert.equal(keyed.length, n, name);
    assert.doesNotMatch(wxml, /seq="\{\{attempts\}\}"/, name);
    assert.match(wxss, new RegExp('\\.' + p + '__res-b \\{[^}]*--pk-in-y: 23rpx; --pk-in-f: blur\\(6px\\); animation-duration: \\.4s; animation-timing-function: ease; \\}'), name);
  }
});

test('以物换物:判定那一行入场 gkIn,填充 backwards(同节点 .gres--fade 2.2s 淡才看得见);按 attempts 换键重建', () => {
  const wxml = read(KIT + 'playkit-barter/index.wxml'), wxss = read(KIT + 'playkit-barter/index.wxss');
  assert.match(wxss, /\.bt \.gres \{ --pk-in-y: 23rpx; --pk-in-f: blur\(6px\); animation: pk-in \.4s ease backwards; \}/);
  assert.match(wxss, /\.bt--reduced \.gres \{ animation: none; \}/);
  assert.match(wxml, /<block wx:for="\{\{\[attempts\]\}\}" wx:for-item="gk" wx:key="\*this">\s*<view class="gres gres--ok"[\s\S]*?<view class="gres gres--bad[\s\S]*?<\/view>\s*<\/block>/);
});
