'use strict';
// 排序开场十六条条带：每一帧的位置、透明度、什么时候收掉都和网页一样。网页的数在 golden.json，entry.js 写的。
// node chengyinhub-xcx/tests/playrun/cmp-tail/order.test.js
const A = require('node:assert/strict');
const { test } = require('node:test');
const { mine, gap, N } = require('./entry.js');
const kit = require('../../../pages/playrun/components/q-kit/entry.js');
const gold = require('./golden.json');

Object.keys(gold).forEach((look) => test(`${look}：十六条逐帧和网页一样`, () => {
  const b = mine(kit, look);
  for (let l = 0; l < N; l += 1) { const q = gap(gold[look], b, l); A.ok(q.far < 0.05 && q.thin < 0.006, `第 ${l + 1} 条差 ${q.far} 像素、${q.thin}`); A.ok(q.lone <= 1, `第 ${l + 1} 条差 ${q.lone} 帧`); }
}));
