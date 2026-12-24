/* 开局、分点两屏自己垫一张整屏不透明的底：后面页面上是什么都透不出来。路上、结尾照旧透出故事页 */
'use strict';
const test = require('node:test'), A = require('node:assert/strict'), fs = require('fs'), path = require('path'), vm = require('vm'), { createServer } = require('../demo.js'), { LOOKS, PALS } = require('../../../core/look.js'), { skin } = require('../../../skins/index.js');
const at = f => path.join(__dirname, '..', f), read = f => fs.readFileSync(at(f), 'utf8'); if (typeof Behavior === 'undefined') vm.runInThisContext('this').Behavior = d => d;
let def, page = {}; const wx = { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, screenHeight: 844, safeArea: { bottom: 810 }, pixelRatio: 3 }), createOffscreenCanvas() { throw new Error('没有'); } };
vm.runInNewContext(read('index.js'), { require: q => require(at(q)), Component: d => { def = d; }, wx, getCurrentPages: () => [{ data: page }], setTimeout: () => 0, clearTimeout() {}, Object, Math, Date });
const open = (kind, look, pal) => { const c = Object.assign({ data: JSON.parse(JSON.stringify(def.data)), properties: { run: createServer({ kind }).state(), data: { kind }, look, pal, pet: 'peng' }, _timers: [], setData(q) { Object.assign(c.data, q); }, triggerEvent() {} }, def.methods, { _show() {} }); c._open(); return c.data; };
test('四套外观、五种配色：开局有底，是实的；路上、结尾没有', () => {
  for (const l of LOOKS) for (const p of PALS) { const c = open('first', l, p).sky; A.equal(c, skin(l, p).bg); A.match(c, /^#[0-9a-f]{6}$/i); for (const k of ['mid', 'end']) A.equal(open(k, l, p).sky, ''); }
});
test('故事页已经画好的那张直接用，没有就让 backdrop 自己画', () => {
  page = { wfxKind: 'star', worldBg: 'wxfile://a.jpg', wfxDots: [{ i: 0 }] }; A.deepEqual(JSON.parse(JSON.stringify(open('first', 'stardust', 'default').story)), { img: 'wxfile://a.jpg', kind: 'star', dots: [{ i: 0 }] }); page = {}; A.equal(open('first', 'stardust', 'default').story, null);
});
test('铺满整屏、垫在最底下，收场和返回时跟着退', () => {
  const w = read('index.wxml'), s = read('index.wxss'); A.ok(w.indexOf('dz__sky') < w.indexOf('dz__lens')); A.match(s, /\.dz__sky \{ position: absolute; left: 0; top: 0; width: 100%; height: 100%; pointer-events: none; \}/); A.match(s, /\.out \.dz__sky \{ opacity: 0/); A.match(s, /\.back \.dz__sky \{ opacity: 0/);
});
