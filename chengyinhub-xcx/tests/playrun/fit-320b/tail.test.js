'use strict';
// node tests/playrun/fit-320b/tail.test.js
// 排序每条最后一行不剩一个字：4～8 条、10～40 字逐个量。从 order.test.js 拆出来的，它一条就占九成时间
const assert = require('node:assert');
const DIR = '../../../pages/playrun/components/q-order/';
const { layout, MAT } = require(`${DIR}layout.js`);
const { area } = require('./area.js');

const Z = '她把录音机抱到窗台上喇叭朝着河等对岸的灯灭了又亮才按下去一直听到天快亮为止';
const text = (n, len) => Array.from({ length: n }, (_, i) => Z.repeat(2).slice(i, i + len));
// 和 order.test.js 的 px 一个算法，只是记住算过的：同一行字会量很多遍
const sizes = new Map();
const wide = new Map();
const px = (font, s) => {
  let z = sizes.get(font);
  if (z === undefined) sizes.set(font, z = parseFloat(font.split(' ')[1]));
  let n = wide.get(s);
  if (n === undefined) wide.set(s, n = Array.from(s).reduce((a, c) => a + (c.charCodeAt(0) < 128 ? 0.56 : 1), 0));
  return n * z;
};
const lay = (w, k, labels, bare) => layout(labels, area(w, 'order'), k, 'x', px, bare);

[320, 390].forEach((w) => Object.keys(MAT).forEach((k) => {
  const m = `${w} ${k}`;
  let small = 0;
  for (let n = 4; n <= 8; n += 1) {
    for (let len = 10; len <= 40; len += 1) {
      [false, true].forEach((bare) => {
        const labels = text(n, len).map((s) => `${s}。`);
        const L = lay(w, k, labels, bare);
        if (L.fs > 14.6) return;
        small += 1;
        L.L.forEach((l, i) => {
          assert.strictEqual(l.join(''), labels[i]);
          assert(l.length < 2 || Array.from(l[l.length - 1].replace(/。/g, '')).length > 1, `${m} ${n}×${len} 末行「${l[l.length - 1]}」`);
          l.forEach((s) => assert(px(L.font, s.replace(/。$/, '')) <= L.tw + 0.51, `${m} 「${s}」出界`)); // 行尾标点照旧可以挂出去
        });
      });
    }
  }
  assert(small > 10, `${m} 只量到 ${small} 份小字`);
  console.log(`✓ ${m}：每一条的最后一行都不止一个字，字还是那些字`);
}));
