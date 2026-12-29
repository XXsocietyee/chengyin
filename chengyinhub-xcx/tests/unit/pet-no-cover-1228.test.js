'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../../pages/playrun/components/q-shell/layout.js');

test('q-shell modern read 预留高度须大于 L.buddy 宠物头顶高度，不压成品图与文字', () => {
  const f = L.frame({ w: 390, h: 844, dpr: 2, safe: 34 }, { contentTop: 100, actionTop: 50, actionRight: 96, mid: 70 });
  const b = L.buddy(f);
  const petTop = f.h - b.bottom - Math.ceil(159 * b.by);
  const fs = require('node:fs');
  const path = require('node:path');
  const src = fs.readFileSync(path.join(__dirname, '../../pages/playrun/components/q-shell/index.js'), 'utf8');
  const m = src.match(/L\.read\(reserve \? \{ \.\.\.f, goTop: f\.goTop - (\d+) \}/);
  assert.ok(m, '应找到 q-shell _read 中的 reserve 高度');
  const reserved = Number(m[1]);
  assert.ok(f.goTop - reserved <= petTop, `reserve 顶边(${f.goTop - reserved})不得低于宠物头顶(${petTop})，当前 reserved=${reserved}`);
});
