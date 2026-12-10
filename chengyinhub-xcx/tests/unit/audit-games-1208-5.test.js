'use strict';
// AUDIT-GAMES 1208 · 第 5 组(互动,业主 2026-12-09「全部照原型」):docs/handoff/proto-parity-1208/AUDIT-GAMES.md 第 B 部分。
const { test } = require('node:test');
const { zhSource } = require('../helpers/i18n-zh-source.js');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const KIT = 'pages/playkit/components/';
const read = (p) => zhSource(path.join(ROOT, p));

function load(kit) {
  let def = null;
  const prevC = global.Component, prevB = global.Behavior;
  global.Behavior = (b) => b; global.Component = (d) => { def = d; };
  const file = path.join(ROOT, KIT + 'playkit-' + kit + '/index.js');
  delete require.cache[require.resolve(file)];
  try { require(file); } finally { global.Component = prevC; global.Behavior = prevB; }
  return def;
}

test('慢任务:刮开后就地一颗「继续」(原型 scratch onReveal → api.ok(…, true))', () => {
  const body = read(KIT + 'playkit-slowtask/body.wxml');
  assert.match(body, /<cy-scratch label="今日进度" threshold="0\.4" bind:reveal="onRevealed">/);
  assert.equal((body.match(/wx:elif="\{\{revealed\}\}"[^>]*bindtap="onClose"/g) || []).length, 2);
  const def = load('slowtask');
  const inst = Object.assign({ data: Object.assign({}, def.data, { reducedMotion: true }), setData(p) { Object.assign(this.data, p); } }, def.methods);
  inst.onRevealed();
  assert.equal(inst.data.revealed, true);
});

test('今日城市签收下后主钮是「继续」(原型 accept → api.ok 的继续)', () => {
  assert.match(read(KIT + 'playkit-dailysign/index.wxml'), /\{\{claimed \? '继续' : '收下这张签'\}\}/);
});

test('随手抽:抽牌请求失败,点中的那张放回去、能再点;翻牌 0.9s 从点下去算', () => {
  assert.match(read(KIT + 'playkit/index.wxml'), /draw-count="\{\{kit\.drawCount\}\}" failure-seq="\{\{kit\.failureSeq\}\}"/);
  const def = load('random');
  const inst = Object.assign({ data: Object.assign({}, def.data, { picked: 2, deck: [] }), setData(p) { Object.assign(this.data, p); }, _deck: [] }, def.methods);
  inst._waiting = true; inst._tapped = 2;
  def.properties.failureSeq.observer.call(inst, 1);
  assert.equal(inst.data.picked, -1);
  assert.equal(inst._waiting, false);
  assert.match(read(KIT + 'playkit-random/index.js'), /Math\.max\(0, ms\(FLIP_MS\) - \(Date\.now\(\) - \(this\._tapAt \|\| 0\)\)\)/);
});

test('盲品:错 =「不是这一种」就地一句;对 = 就地「继续」(原型 api.bad / api.ok(…, true))', () => {
  const js = read(KIT + 'playkit-blindtaste/index.js');
  assert.match(js, /gkResult\.bad\(this, '不是这一种', \{ quiet: true, silent: true \}\)/);
  assert.match(js, /gkResult\.ok\(this, '', \{ quiet: true, silent: true \}\)/);
  assert.match(read(KIT + 'playkit-blindtaste/index.wxml'), /class="gres gres--quiet \{\{gres\.ok/);
});

test('拍物成卡 / 建档选图被系统拒权:给去设置的引导', () => {
  assert.match(read(KIT + 'playkit-objectcard/index.js'), /fail: \(err\) => \{ this\.setData\(\{ busy: false \}\); mediaDenied\.guideIfDenied\(err\); \}/);
  assert.match(read(KIT + 'playkit-profile/index.js'), /fail: \(err\) => \{ mediaDenied\.guideIfDenied\(err\); \}/);
});
