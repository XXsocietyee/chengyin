// AUDIT-GAMES lane C(2026-12-09 games-c-3):喊一嗓子照原型 G:197-199 —— 「按住喊」真的是按住:
// 按下开局 / 接着攒,松手只停攒(按 2 倍速回退,不清零,不断这一局);标签按着时「喊！」,松开「按住喊」。
const test = require('node:test');
const { zhSource } = require('../helpers/i18n-zh-source.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const DIR = path.join(__dirname, '../../pages/playkit/components/playkit-shout');
const WXML = zhSource(path.join(DIR, 'index.wxml'));
const JS = zhSource(path.join(DIR, 'index.js'));

test('圆钮是按住控件:touchstart 开局,touchend / touchcancel 松手,不再是点一下', () => {
  const hold = WXML.match(/<view\b[^>]*class="sh__hold"[^>]*>/)[0];
  assert.match(hold, /bindtouchstart="onHoldDown"/);
  assert.match(hold, /bindtouchend="onHoldUp"/);
  assert.match(hold, /bindtouchcancel="onHoldUp"/);
  assert.doesNotMatch(hold, /bindtap=/);
  assert.match(WXML, /running && pressing \? '喊！' : '按住喊'/);
});

test('只有按着且够响才攒;否则按 2 倍速回退,不清零', () => {
  assert.match(JS, /const loud = !!this\._pressing && bandOf\(/);
  assert.match(JS, /else this\._held = Math\.max\(0, this\._held - 2 \* dt\);/);
  assert.doesNotMatch(JS, /else this\._held = 0;/);
});

test('松手不中断这一局;再按下接着攒,已结束的才重开', () => {
  const down = JS.slice(JS.indexOf('onHoldDown() {'), JS.indexOf('onHoldUp() {'));
  assert.match(down, /if \(this\.data\.skipped\) return;/);
  assert.match(down, /this\._attempt && this\._attempt\.phase !== 'finished'/);
  assert.match(down, /this\.onStart\(\);/);
  const up = JS.slice(JS.indexOf('onHoldUp() {'), JS.indexOf('onSample(e) {'));
  assert.doesNotMatch(up, /_abort|_failure|_stop/);
});
