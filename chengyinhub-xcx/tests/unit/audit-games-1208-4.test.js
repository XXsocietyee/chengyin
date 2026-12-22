'use strict';
// AUDIT-GAMES 1208 · 第 4 组(问答 / 推理,业主 2026-12-09「全部照原型」):docs/handoff/proto-parity-1208/AUDIT-GAMES.md 第 A 部分。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const KIT = 'pages/playkit/components/';
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('触感只此一处:gk-result 的判对 / 判错转给 judge-haptic.js,不再自己串 vibrateShort', () => {
  const src = read('pages/playkit/utils/gk-result.js').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(src, /require\('\.\/judge-haptic\.js'\)/);
  assert.match(src, /function hapticOk\(comp\) \{ return !!comp && judgeHaptic\.ok\(comp\); \}/);
  assert.match(src, /function hapticBad\(comp\) \{ return !!comp && judgeHaptic\.bad\(comp\); \}/);
  assert.ok(!/motion\.haptic/.test(src), 'gk-result 里不再直接震');
});

test('文字题答对:「答对了：X」(原型 qaText api.ok),服务端反馈照原样在下面', () => {
  const wxml = read(KIT + 'playkit-qa/index.wxml');
  assert.match(wxml, /wx:if="\{\{passed && mode === 'type' && okAnswer\}\}">答对了：\{\{okAnswer\}\}</);
  assert.match(read(KIT + 'playkit-qa/index.js'), /const okAnswer = this\._wonAnswer\(\);/);
});

test('听音题答对后音频停(原型 music p.stop())', () => {
  assert.match(read(KIT + 'playkit-qa/index.js'), /if \(this\.data\.playing\) \{ this\.setData\(\{ playing: false \}\); this\.triggerEvent\('audio', \{ playing: false \}\); \}/);
});

test('卡里「要个提示」→ 宿主 hint → 页面开提示弹层(原型 hints.js .hintlnk;真机 1219 N3:文字题 / 排序 / 连线 / 分类 / 猜词也有)', () => {
  assert.match(read(KIT + 'playkit-qa/index.wxml'), /class="qa__hint" wx:if="\{\{hintOn && !passed && !finished\}\}" bindtap="onHint"/);
  for (const k of ['playkit-sort', 'playkit-match', 'playkit-classify', 'playkit-hangman', 'playkit-estimate']) {   // 真机 1219 R2:猜数字也有
    assert.match(read(KIT + k + '/index.wxml'), /class="gk-hint" wx:if="\{\{hintOn && [^"]*\}\}" bindtap="onHint"/, k);
    assert.match(read(KIT + k + '/index.js'), /onHint\(\) \{ this\.triggerEvent\('hint'\); \}/, k);
  }
  // review-1221 K-P2-2:对照 / 猜图 / 找物 / 以物换物 / 混音 / 指认也接上(tests/unit/review1221-kits-hint-row.test.js),6 → 12
  assert.equal((read(KIT + 'playkit/index.wxml').match(/hint-on="\{\{hintOn\}\}" bind:hint="onHint"/g) || []).length, 15);   // r17 L14 round-2:卷宗 / 证言 / 街道序列也接上,12 → 15
  assert.match(read(KIT + 'playkit/index.wxml'), /hint-on="\{\{hintOn\}\}" bind:hint="onHint"/);
  assert.match(read(KIT + 'playkit/index.js'), /onHint\(\) \{ this\._emit\('hint'\); \}/);
  assert.match(read('pages/play/index.js'), /case 'hint': this\.openHelpPanel\(\); return;/);
  const page = read('pages/play/index.wxml');
  assert.equal((page.match(/<cy-playkit [^>]*hint-on="\{\{helpHere\.on\(helpPanel, advancedPlay, playKit\)\}\}"/g) || []).length, 2);
});

test('以物换物判对那句「换到了 目标」(原型 barter api.ok)', () => {
  assert.match(read(KIT + 'playkit-barter/index.js'), /stage\.win\(goal \? '换到了' \+ goal : ''\)/);
});

test('分类:放下最后一张就交;判错保留放法(真机 1219 K5,不再整副收回)', () => {
  const js = read(KIT + 'playkit-classify/index.js');
  assert.match(js, /if \(canSubmit\(this\.data\.placed, this\.data\.total\)\) \{ this\.onSubmit\(\); return; \}/);
  assert.doesNotMatch(js, /this\.setData\(\{ placed: 0, stack: stackOf\(rows\), binRows: binView\(this\.data\.bins, rows\) \}\);/);
});

test('分支走到终点:不盖判定屏,下面一颗「就这样」(原型 branch x.end)', () => {
  const wxml = read(KIT + 'playkit-branch/index.wxml');
  assert.match(wxml, /self-result="\{\{isEnd\}\}"/);
  assert.match(wxml, /wx:if="\{\{isEnd\}\}" bindtap="onEndTap"[\s\S]*?>就这样<\/view>/);
  assert.ok(!/>结局</.test(wxml));
  let def = null;
  const prevC = global.Component, prevB = global.Behavior;
  global.Behavior = (b) => b; global.Component = (d) => { def = d; };
  const file = path.join(ROOT, KIT + 'playkit-branch/index.js');
  delete require.cache[require.resolve(file)];
  try { require(file); } finally { global.Component = prevC; global.Behavior = prevB; }
  const taps = [];
  const inst = Object.assign({ data: {}, selectComponent: () => ({ onStageTap() { taps.push(1); } }) }, def.methods);
  inst.onEndTap();
  assert.equal(taps.length, 1);
});
