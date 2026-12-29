'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const sortingPet = require('../../pages/playrun/components/q-sorting/pet.js');
const L = require('../../pages/playrun/components/q-shell/layout.js');

test('q-sorting pet.spot 在纸下沿较深时不得往上爬盖住纸上的字（如「钥匙」）', () => {
  const area = { w: 390, h: 844, top: 180, bottom: 780 };
  // 纸下沿在 700px：下面只剩 144px，若照旧 by=0.9 + more=40，头顶在 844-40-143=661，会盖住纸底 39px
  const s1 = sortingPet.spot(area, { bottom: 700 });
  const top1 = area.h - s1.bottom - Math.round(159 * s1.by);
  assert.ok(top1 >= 700, `宠物头顶(${top1})不得高于纸下沿(700)，实际 spot=${JSON.stringify(s1)}`);

  // 纸下沿很深（780px）：宠物应站到纸外或缩小并标 tight，不盖住最后一行
  const s2 = sortingPet.spot(area, { bottom: 780 });
  const top2 = area.h - s2.bottom - Math.round(159 * s2.by);
  assert.ok(top2 >= 780, `宠物头顶(${top2})不得高于纸下沿(780)，实际 spot=${JSON.stringify(s2)}`);
  assert.equal(s2.tight, true, '纸下空位不足时应标记 tight 不弹气泡');
});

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
