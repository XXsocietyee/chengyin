/* 骰子的物理，200 把分四份各跑各的；第 5 份是结果晚到 */
const test = require('node:test'), assert = require('node:assert/strict'), {web, measure, CHECK, RANGE, stat} = require('./heft');
const all = (D, a, b, late) => { const o = []; for (let i = a; i < b; i++) o.push(measure(D, i, late)); for (const [t, f] of CHECK) { const no = o.filter(q => !f(q)); assert.equal(no.length, 0, `${t}：${no.length}/${o.length} 不过，第 ${no.slice(0, 5).map(q => q.i)} 把`); } return o; };
module.exports = p => {
  if (p < 4) return test(`200 把（${p + 1}/4）：一下比一下低、能量不增、停稳不动、点数对`, t => {
    const o = all(web(), p * 50, p * 50 + 50, 0); for (const [n, f, a, b] of RANGE) t.diagnostic(`${n} ${JSON.stringify(stat(o.map(f)))} 在范围里 ${o.filter(q => f(q) >= a - 1e-3 && f(q) <= b + 1e-3).length}/50`);
    const share = (k, least) => { const [n, f, a, b] = RANGE[k], c = o.filter(q => f(q) >= a - .02 && f(q) <= b + .02).length; assert.ok(c >= least, `${n} 在范围里只有 ${c}/50`); }; share(0, 50); share(1, 42); share(2, 38); share(3, 47);
  });
  for (const late of [.2, .9, 1.5, 4, 9, 26]) test(`结果 ${late} 秒才到：每一段都越弹越低，宠物拨过的另算一段`, t => { const o = all(web(), 0, late > 5 ? 6 : 12, late); t.diagnostic('到了以后还要几秒 ' + JSON.stringify(stat(o.map(q => q.wait))) + ' 拨了几次 ' + JSON.stringify(stat(o.map(q => q.flicks)))); if (late < .5) assert.ok(o.every(q => !q.flicks)); if (late > 3) assert.ok(o.every(q => q.flicks)); });
};
