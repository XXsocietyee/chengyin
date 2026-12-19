'use strict';
// 车道 FEEDBACK 1210 · A(问答组:选项 / 听歌 / 文字 / 多选 / 逐字猜词 / 分支 / 盲品 / 拍照打卡 + 故事流内嵌选项题)。
// 判对与判错的反馈要分得开、每一次都要播(首答、连错、重进不重放)。原型 web/src/world/games.js gameApi / markIn、v4.css shake2。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const KIT = 'pages/playkit/components/';
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const judgeHaptic = require(path.join(ROOT, 'pages/playkit/utils/judge-haptic.js'));

function load(rel) {
  let def = null;
  const prevC = global.Component, prevB = global.Behavior;
  global.Behavior = (b) => b; global.Component = (d) => { def = d; };
  const file = path.join(ROOT, rel);
  delete require.cache[require.resolve(file)];
  try { require(file); } finally { global.Component = prevC; global.Behavior = prevB; }
  return def;
}
function timers() {
  const real = { s: global.setTimeout, c: global.clearTimeout };
  const q = [];
  global.setTimeout = (fn, ms) => { q.push({ fn, ms: ms || 0 }); return q.length; };
  global.clearTimeout = (id) => { if (id && q[id - 1]) q[id - 1].off = true; };
  return {
    q,
    live: () => q.filter((t) => !t.off),
    /** 跑掉延时 ≤ ms 的(含它们新挂的) */
    run(ms) { let t; while ((t = q.find((x) => !x.off && x.ms <= ms))) { t.off = true; t.fn(); } },
    restore() { global.setTimeout = real.s; global.clearTimeout = real.c; },
  };
}
function fakeWx() {
  const prev = global.wx;
  const buzz = [];
  global.wx = { vibrateShort(o) { buzz.push(o.type); } };
  return { buzz, restore() { global.wx = prev; } };
}
function inst(def, data, extra) {
  return Object.assign({
    data: Object.assign({}, def.data, data),
    setData(p, cb) {
      for (const k of Object.keys(p)) {
        const at = k.indexOf('.');
        if (at > 0 && this.data[k.slice(0, at)]) this.data[k.slice(0, at)] = Object.assign({}, this.data[k.slice(0, at)], { [k.slice(at + 1)]: p[k] });
        else this.data[k] = p[k];
      }
      if (cb) cb();
    },
    selectComponent() { return null; },
    triggerEvent() {},
  }, def.methods, extra || {});
}
const row = (state) => ({ id: state + Math.random(), state });

/* ---------- 选项问答 / 听歌识曲 / 故事流内嵌选项题(playkit-qa) ---------- */

test('playkit-qa:observers 里只有一个 optionList(原来第二个同名键把弹回 + 判对那一下整条盖掉)', () => {
  const src = read(KIT + 'playkit-qa/index.js');
  const body = src.slice(src.indexOf('observers: {'), src.indexOf('lifetimes: {'));
  assert.equal((body.match(/\n\s{4}optionList: function/g) || []).length, 1);
  const def = load(KIT + 'playkit-qa/index.js');
  assert.match(def.observers.optionList.toString(), /hasRight/);
  assert.match(def.observers.optionList.toString(), /_popRow/);
});

test('playkit-qa:判对那一行 → 触感(轻 + 55ms 后中)+ 彩色波 + 从 .95 弹回;判错那一行只弹回(红波 / 重震走 attempts)', () => {
  const def = load(KIT + 'playkit-qa/index.js');
  const t = timers(); const w = fakeWx();
  judgeHaptic.reset();
  try {
    const rings = [];
    const stage = { ring: (bad) => rings.push(bad), nudge() {} };
    const c = inst(def, { mode: 'pick', inline: true, reducedMotion: false }, { selectComponent: (s) => (s === '#cy-play-stage' ? stage : null) });
    const obs = def.observers.optionList;
    // 挂上后的第一张列表只记底
    obs.call(c, [row(''), row(''), row('')]);
    assert.equal(c.data.popIdx, -1); assert.deepEqual(w.buzz, []); assert.deepEqual(rings, []);
    // 判错 B:B 弹回,不给判对的触感 / 彩色波
    obs.call(c, [row(''), row('is-wrong'), row('')]);
    assert.equal(c.data.popIdx, 1); assert.equal(c.data.popPhase, 'is-pop');
    t.run(40); assert.equal(c.data.popPhase, 'is-back');
    t.run(600); assert.equal(c.data.popIdx, -1);
    assert.deepEqual(w.buzz, []); assert.deepEqual(rings, []);
    // 又错 C:C 弹回(每一次判错都弹)
    obs.call(c, [row(''), row('is-wrong'), row('is-wrong')]);
    assert.equal(c.data.popIdx, 2);
    t.run(700);
    // 判对 A:A 弹回 + 轻震,55ms 后中震 + 台面彩色波
    obs.call(c, [row('is-right'), row('is-wrong'), row('is-wrong')]);
    assert.equal(c.data.popIdx, 0); assert.equal(c.data.hasRight, true);
    assert.deepEqual(rings, [false]);
    assert.deepEqual(w.buzz, ['light']);
    t.run(55); assert.deepEqual(w.buzz, ['light', 'medium']);
  } finally { t.restore(); w.restore(); judgeHaptic.reset(); }
});

test('playkit-qa:重进一个早就判对的站(第一张列表已是 ✓)不弹、不震、不扫波;减弱动态仍走判对(触感由 haptic 自己挡)但不弹', () => {
  const def = load(KIT + 'playkit-qa/index.js');
  const t = timers(); const w = fakeWx();
  judgeHaptic.reset();
  try {
    const rings = [];
    const stage = { ring: (bad) => rings.push(bad), nudge() {} };
    const c = inst(def, { mode: 'pick', inline: true, reducedMotion: false }, { selectComponent: () => stage });
    c._markSig = null;   // _syncProps 在换站 / 重进(fresh)时这样置
    def.observers.optionList.call(c, [row('is-right'), row('is-dim')]);
    assert.equal(c.data.popIdx, -1); assert.deepEqual(w.buzz, []); assert.deepEqual(rings, []);
    assert.equal(c.data.hasRight, true);
    const r = inst(def, { mode: 'pick', reducedMotion: true }, { selectComponent: () => stage });
    def.observers.optionList.call(r, [row('')]);
    def.observers.optionList.call(r, [row('is-right')]);
    assert.equal(r.data.popIdx, -1, '减弱动态不弹');
  } finally { t.restore(); w.restore(); judgeHaptic.reset(); }
  assert.match(read(KIT + 'playkit-qa/index.js'), /if \(fresh\) this\._markSig = null;/);
});

test('playkit-qa:判定那一句按「第几次判 / 判对」换键重建(原型 api.bad 摘旧追加新,gkIn 每次重播);入场动画不压住 2.2s 的淡出', () => {
  const wxml = read(KIT + 'playkit-qa/index.wxml');
  assert.match(wxml, /<block wx:for="\{\{\[passed \? 'ok' : attempts\]\}\}" wx:for-item="fbKey" wx:key="\*this">\n\s*<view class="qa__fb qa__fb-enter /);
  const css = read(KIT + 'playkit-qa/index.wxss');
  const enter = css.match(/\.qa__fb-enter \{ animation: ([^;]+);/)[1];
  assert.equal(enter, 'qa-fb .4s ease');
  assert.doesNotMatch(enter, /both|forwards/, '填充 both 会把 opacity:1 压在 .qa__fb--fade 上');
  assert.match(css, /\.qa__fb \{[\s\S]*?transition: opacity \.45s ease;/);
  assert.match(css, /\.qa__fb--fade \{ opacity: 0; \}/);
  // 原型 gameApi.bad 2200 / 2700
  const def = load(KIT + 'playkit-qa/index.js');
  const t = timers();
  try {
    const c = inst(def, { fbFade: false, fbGone: false, mode: 'pick' });
    def.observers['feedback, attempts, passed'].call(c, '不是这首，再听听。', 1, false);
    t.run(2200); assert.equal(c.data.fbFade, true); assert.equal(c.data.fbGone, false);
    t.run(2700); assert.equal(c.data.fbGone, true);
    def.observers['feedback, attempts, passed'].call(c, '不是这首，再听听。', 2, false);
    assert.equal(c.data.fbGone, false, '第二次判错那一句回来');
    def.observers['feedback, attempts, passed'].call(c, '对。', 2, true);
    t.run(9999); assert.equal(c.data.fbFade, false, '判对那一句一直留着');
    // 真机 1219:文字题判错那句不定时淡掉,留到玩家再输入(onInput 收掉)
    const ty = inst(def, { fbFade: false, fbGone: false, mode: 'type' });
    def.observers['feedback, attempts, passed'].call(ty, '不对，再想想', 1, false);
    t.run(9999); assert.equal(ty.data.fbFade, false); assert.equal(ty.data.fbGone, false);
  } finally { t.restore(); }
});

/* ---------- 逐字猜词 ---------- */

test('逐字猜词:判错那一块留到玩家再动手(真机 1219,不再 2.7s 自己收),每判错一次换键重建;填进去的字按原型 shake2 五段抖(每段 80ms)', () => {
  const def = load(KIT + 'playkit-hangman/index.js');
  const t = timers();
  try {
    const c = inst(def, { reducedMotion: false });
    const seen = [];
    const set = c.setData;
    c.setData = function (p, cb) { if ('shake' in p) seen.push(p.shake); return set.call(this, p, cb); };
    def.observers.verdict.call(c, 'no');
    assert.equal(c.data.errOn, true); assert.equal(c.data.errSeq, 1); assert.equal(c.data.shake, 0);
    t.run(30); assert.equal(c.data.shake, 1, '30ms 后第一段');
    t.run(80); assert.equal(c.data.shake, 0, '五段走完回 0');
    assert.deepEqual(seen, [0, 1, 2, 3, 4, 5, 0]);
    assert.equal(t.q.filter((x) => x.ms === 80).length, 5, '后五段各 80ms(.4s ÷ 5)');
    // 玩家接着改字:verdict 回到 '',那一块不跟着没
    def.observers.verdict.call(c, '');
    assert.equal(c.data.errOn, true);
    t.run(5000); assert.equal(c.data.errFade, false); assert.equal(c.data.errOn, true, '不再定时收');
    c._dropErr(); assert.equal(c.data.errOn, false, '玩家改字 / 点字 / 清空时才收');
    // 又判错:新的一块(errSeq 换值 → 节点重建,✗ 与入场重播),又抖一遍
    seen.length = 0;
    def.observers.verdict.call(c, 'no');
    assert.equal(c.data.errSeq, 2); assert.equal(c.data.errOn, true);
    t.run(5000);
    assert.deepEqual(seen, [0, 1, 2, 3, 4, 5, 0]);
    const r = inst(def, { reducedMotion: true });
    def.observers.verdict.call(r, 'no'); t.run(5000);
    assert.equal(r.data.shake, 0, '减弱动态不抖');
  } finally { t.restore(); }
  const wxml = read(KIT + 'playkit-hangman/index.wxml');
  assert.match(wxml, /<block wx:for="\{\{\[errSeq\]\}\}" wx:for-item="errKey" wx:key="\*this">\n\s*<view class="hm__res hm__res--bad pk-in \{\{errFade \? 'hm__res--fade' : ''\}\}" wx:if="\{\{!solved && errOn\}\}">/);
  assert.match(wxml, /\{\{shake \? 'hm__board--sh' \+ shake : ''\}\}/);
});

test('逐字猜词 WXSS:结果块 .pk-in 只留起帧(backwards,不压淡出)+ 原型 gkIn 值;抖动 = 原型 shake2 逐值 ×750/390,不加关键帧', () => {
  const css = read(KIT + 'playkit-hangman/index.wxss');
  assert.match(css, /\.hm__res\.pk-in \{ animation-duration: \.4s; animation-timing-function: ease; animation-fill-mode: backwards; --pk-in-y: 23rpx; --pk-in-f: blur\(6px\); \}/);
  assert.match(css, /\.hm__board--sh5 \.hm__cell\.is-typed \{ transition: transform 80ms ease; \}/);
  const xs = [1, 2, 3, 4].map((k) => css.match(new RegExp('\\.hm__board--sh' + k + ' \\.hm__cell\\.is-typed \\{ transform: translateX\\((-?\\d+)rpx\\); \\}'))[1]);
  assert.deepEqual(xs, ['-13', '12', '-8', '4']);
  assert.match(css, /\.hm__board--sh5 \.hm__cell\.is-typed \{ transform: none; \}/);
  assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ''), /@keyframes/);
  assert.match(css, /\.hm__res--fade \{ opacity: 0; \}/);
});

test('逐字猜词:收起(show=false)把还挂着的判错块与抖动一起收掉', () => {
  const def = load(KIT + 'playkit-hangman/index.js');
  const t = timers();
  try {
    const c = inst(def, { reducedMotion: false });
    def.observers.verdict.call(c, 'no'); t.run(30);
    def.observers['show, slots, solved, inputMode, pool'].call(c, false, [], false, '', []);
    assert.equal(c.data.errOn, false); assert.equal(c.data.shake, 0);
    assert.equal(t.live().filter((x) => x.ms === 2700).length, 0);
  } finally { t.restore(); }
});

/* ---------- 盲品 ---------- */

test('盲品:结果行带 .pk-in(走公用 gkIn + backwards),按「第几次判 / 判对」换键重建', () => {
  const wxml = read(KIT + 'playkit-blindtaste/index.wxml');
  assert.match(wxml, /<block wx:for="\{\{\[selectedKey \? 'ok' : attempts\]\}\}" wx:for-item="resKey" wx:key="\*this">\n\s*<view class="gres gres--quiet \{\{gres\.ok \? 'gres--ok' : 'gres--bad'\}\} \{\{gres\.fade \? 'gres--fade' : ''\}\} pk-in"/);
  assert.match(wxml, /\{\{reducedMotion \? 'pk--reduced' : ''\}\}/, '用了 pk-in 就要挂组件自己的减弱开关');
  const kit = read('pages/playkit/style/gk-kit.wxss');
  assert.match(kit, /\.gres\.pk-in[^{]*\{[^}]*animation-fill-mode: backwards;/);
});

test('盲品:判错 → 重震 + 红波 + 「不是这一种」(2.2s 淡 / 2.7s 收);判对 → 触感 + 彩色波 + 「继续」;重进已判对不重放', () => {
  const def = load(KIT + 'playkit-blindtaste/index.js');
  const t = timers(); const w = fakeWx();
  judgeHaptic.reset();
  try {
    const calls = [];
    const stage = { ring: (b) => calls.push('ring' + b), nudge: () => calls.push('nudge') };
    const c = inst(def, { show: true, attempts: 0, reducedMotion: false, stage: 2 }, { selectComponent: () => stage });
    def.observers['show, selectedKey, locked'].call(c, true, '', false);
    def.observers.attempts.call(c, 1);
    assert.deepEqual(w.buzz, ['heavy']); assert.deepEqual(calls, ['nudge']);
    assert.equal(c.data.gres.ok, false); assert.equal(c.data.gres.t, '不是这一种');
    t.run(2200); assert.equal(c.data.gres.fade, true);
    t.run(2700); assert.equal(c.data.gres, null);
    c.data.answering = true;
    def.observers['show, selectedKey, locked'].call(c, true, 'B', false);
    assert.equal(w.buzz[1], 'light'); assert.ok(calls.includes('ringfalse'));
    assert.equal(c.data.gres.ok, true);
    judgeHaptic.reset(); w.buzz.length = 0; calls.length = 0;
    const again = inst(def, { show: true, attempts: 1, reducedMotion: false }, { selectComponent: () => stage });
    def.observers['show, selectedKey, locked'].call(again, true, 'B', false);
    assert.deepEqual(w.buzz, []); assert.deepEqual(calls, []);
  } finally { t.restore(); w.restore(); judgeHaptic.reset(); }
});

/* ---------- 分支剧情 ---------- */

test('分支剧情:走到结局是原型 api.done —— 不震、不出 ✓ 行(neutral + noHaptic)', () => {
  const def = load(KIT + 'playkit-branch/index.js');
  const wins = [];
  const stage = { win: (text, opts) => wins.push(opts), begin() {} };
  const c = inst(def, { show: true, ended: true, body: '你们在路口分开。' }, { selectComponent: () => stage });
  def.observers['show, body, ended, writable, stepId, failureSeq'].call(c, true);
  assert.deepEqual(wins, [{ neutral: true, noHaptic: true }]);
});

/* ---------- 拍照打卡(qaShot → photoCheck 那一屏) ---------- */

test('拍照打卡:服务端判「还差一点」的那一下 → 重震 + 红闪;判过 → 轻 + 中震 + 彩色波;重进已有次数不震', () => {
  const def = load(KIT + 'playkit-photocheck/index.js');
  const t = timers(); const w = fakeWx();
  judgeHaptic.reset();
  try {
    const calls = [];
    const stage = { ring: (b) => calls.push('ring' + b), nudge: () => calls.push('nudge') };
    const c = inst(def, { show: true, passed: false }, { selectComponent: () => stage, replayMotion() {} });
    const v = def.observers['show, tries, maxTries, passed, flagged, degraded, fallback, lastReason'];
    v.call(c, true, 1, 3, false, false, false, false, '没拍到梧桐');   // 挂上时已经错过一次:只记底
    assert.deepEqual(w.buzz, []); assert.deepEqual(calls, []);
    assert.equal(c.data.verdict, '还差一点，再拍一张');
    v.call(c, true, 2, 3, false, false, false, false, '还是没有');
    assert.deepEqual(w.buzz, ['heavy']); assert.deepEqual(calls, ['nudge']);
    v.call(c, true, 2, 3, false, false, false, false, '还是没有');   // 同一次回执又刷一遍:不重复
    assert.deepEqual(w.buzz, ['heavy']);
    v.call(c, true, 3, 3, false, false, true, false, '');   // 降级「没能审」不是判错
    assert.deepEqual(w.buzz, ['heavy']);
    const p = def.observers['show, passed'];
    p.call(c, true, false);
    c.data.passed = true; p.call(c, true, true);
    assert.equal(w.buzz[1], 'light'); assert.ok(calls.includes('ringfalse'));
    v.call(c, true, 3, 3, true, false, false, false, '');
    assert.equal(c.data.verdict, '通过审核，照片收进证据卡');
  } finally { t.restore(); w.restore(); judgeHaptic.reset(); }
});
