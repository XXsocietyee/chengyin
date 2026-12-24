'use strict';
// 排序每条最后一行不剩一个字：4～8 条、10～40 字逐个量。一个宽度一份测试，两份可以同时跑
const assert = require('node:assert');
const DIR = '../../../pages/playrun/components/q-order/';
const { layout, MAT } = require(`${DIR}layout.js`);
const { area } = require('./area.js');

const Z = '她把录音机抱到窗台上喇叭朝着河等对岸的灯灭了又亮才按下去一直听到天快亮为止';
const text = (n, len) => Array.from({ length: n }, (_, i) => Z.repeat(2).slice(i, i + len));
const px = (font, s) => Array.from(s).reduce((n, c) => n + (c.charCodeAt(0) < 128 ? 0.56 : 1) * parseFloat(font.split(' ')[1]), 0);
const lay = (w, k, labels, bare) => layout(labels, area(w, 'order'), k, 'x', px, bare);

module.exports = (w) => Object.keys(MAT).forEach((k) => {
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
});
