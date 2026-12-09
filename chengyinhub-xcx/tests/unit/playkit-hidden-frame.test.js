'use strict';

/* 找东西:画框取照片自己的比例,照片铺满不裁。2026-10-27 生产实测:16:9 的场景图塞进竖台面按 aspectFill
   裁掉一半多,标在两侧的三个点玩家一个都看不见、点不中。2026-12-09 主车道拍板(原型 r7 不留边):
   不再收框留边,而是让框跟着照片走 —— 横图框变矮,竖过 3:4 的图高度封顶在原型框高、收窄居中。
   坐标量这个框 = 量整张原图,和编辑页同一把尺。 */

const assert = require('assert');
const test = require('node:test');

let config;
global.Behavior = (b) => b;
global.Component = (c) => { config = c; };
global.wx = { createSelectorQuery: () => ({}) };
require('../../pages/playkit/components/playkit-hidden/index.js');
const { _sceneBox: sceneBox, _toPercent: toPercent } = config.methods;

function parse(style) {
  const out = {};
  style.split(';').filter(Boolean).forEach((kv) => { const [k, v] = kv.split(':'); out[k] = parseFloat(v); });
  return out;
}

test('横图:框满宽、高按照片比例(变矮),整张图都在框里', () => {
  const f = parse(sceneBox({ width: 1280, height: 720 }));
  assert.equal(f.width, 100);
  assert.ok(Math.abs(f['padding-bottom'] - 56.25) < 0.01);
});

test('3:4 原型图:框就是原型的 3:4', () => {
  const f = parse(sceneBox({ width: 900, height: 1200 }));
  assert.equal(f.width, 100);
  assert.ok(Math.abs(f['padding-bottom'] - 133.333) < 0.01);
});

test('比 3:4 还竖的图:高度封顶在原型框高,宽收窄,比例仍是照片的', () => {
  const f = parse(sceneBox({ width: 600, height: 1200 }));
  assert.ok(Math.abs(f['padding-bottom'] - 133.333) < 0.01);
  assert.ok(Math.abs(f.width - 66.667) < 0.01);
  assert.ok(Math.abs(f['padding-bottom'] / f.width - 2) < 0.001);
});

test('量不到原图尺寸时用原型默认框', () => {
  assert.equal(sceneBox(null), '');
  assert.equal(sceneBox({ width: 0, height: 10 }), '');
});

test('点在框里报相对整张原图的百分比,点在框外不算', () => {
  const frame = { left: 20, top: 210, width: 350, height: 197 };
  assert.deepEqual(toPercent(20 + 0.762 * 350, 210 + 0.29 * 197, frame), { x: 76.2, y: 29 });
  assert.equal(toPercent(100, 200, frame), null);
});
