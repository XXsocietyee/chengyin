'use strict';
// 量得出来吗：同一道题，好的样子一遍，故意弄坏两样各一遍。node tests/playrun/sizes/bad.js [原型目录]
const assert = require('assert'), path = require('path'), { batch, load, XCX } = require('./run.js');
const q = load().find((x) => x.id === 1), one = (css) => ({ q, look: 'paper', w: 390, css });
const BAD = [
  ['回复掉到「继续」上', '.qs__r{top:715px!important}', (b) => b.k === '字压按钮' && b.w === '回复×继续' && b.d > 5],
  ['气泡撑出屏幕', '.rp__say{width:420px!important;left:-20px!important}', (b) => b.k === '气泡出屏' && b.d >= 19],
];
(async () => {
  const proto = process.argv[2] || path.join(XCX, '../../proto'), [good] = await batch([one('')], proto); assert.ok(!good.err, good.err);
  for (const [name, css, hit] of BAD) { const [r] = await batch([one(css)], proto); assert.ok(!r.err, r.err); assert.ok(!good.bad.some(hit), `${name}：好的样子也报了`); assert.ok(r.bad.some(hit), `${name}：没抓到 ${JSON.stringify(r.bad)}`); const b = r.bad.find(hit); console.log(`✓ ${name}：抓到「${b.k} ${b.w}」${b.at} 差 ${b.d}`); }
})().catch((e) => { console.error(e.message); process.exit(1); });
