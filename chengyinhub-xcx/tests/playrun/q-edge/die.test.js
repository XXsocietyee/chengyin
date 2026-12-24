'use strict';
// 故事页那颗小骰子整颗在屏里，离屏边至少 8，不压别的字。真模板真样式放进浏览器量。node --test tests/playrun/q-edge/die.test.js
const { test, before, after } = require('node:test'), A = require('node:assert/strict');
const { open, measure } = require('./die.js');
let s; before(async () => { s = await open(); }); after(() => s.close());
for (const [w, h] of [[320, 693], [360, 800], [390, 867], [407, 904]]) test(`${w} 宽：跟在正文后面、跟在做完的站后面、章末滚进来的每一刻；宿主被收窄也一样`, async () => {
  for (const g of await measure(s.p, w, h, w === 360 ? undefined : ['cyber', 'paper'])) { const say = `${g.look} ${g.name} ${g.kind}${g.shrink ? ' 收窄' : ''}`; A.ok(g.l >= 8 && g.r >= 8, `${say} 离左 ${g.l.toFixed(1)} 离右 ${g.r.toFixed(1)}`); A.equal(g.hit, false, `${say} 压到字了`); }
});
