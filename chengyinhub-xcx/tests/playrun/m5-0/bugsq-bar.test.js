'use strict';
// 真机第 21 条：胶囊换成黑的、时间还是白字。换状态栏颜色不带动画，没换成过一会儿再换一次。
const test = require('node:test'), assert = require('node:assert/strict');
const { bare } = require('./load.js');

test('题里换状态栏颜色：不带动画；微信回失败，再换一次', async () => {
  const s = bare('pages/playrun/components/q-shell'), calls = [], was = global.wx.setNavigationBarColor;
  global.wx.setNavigationBarColor = (o) => { calls.push(o); if (calls.length === 1) o.fail(); };
  try {
    s.methods._bar.call(Object.assign({}, s.methods), false);
    await new Promise((ok) => setTimeout(ok, 400));
  } finally { global.wx.setNavigationBarColor = was; }
  assert.deepEqual(calls.map((o) => [o.frontColor, o.animation]), [['#000000', undefined], ['#000000', undefined]]);
});
