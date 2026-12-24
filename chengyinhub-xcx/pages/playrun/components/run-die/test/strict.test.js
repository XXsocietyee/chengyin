/* 照手机那样跑：打包以后每个文件都是严格模式，没声明的变量一碰就报错；手机慢，一帧只算得动一小段。
   第 9 包就死在这儿：sim.js 三个变量没声明，报错卡在松手最后一格，结果一到，快进那一圈就再也出不来。 */
const test = require('node:test'), assert = require('assert'), fs = require('fs'), path = require('path'), M = require('module'), DIR = path.join(__dirname, '../engine');
const old = M.prototype._compile; M.prototype._compile = function (s, f) { return old.call(this, f.startsWith(DIR) ? "'use strict';" + s : s, f); };
const {rng, qn, INR} = require('../engine/geom'), {heft} = require('../engine/sim'), {field} = require('../engine/roll'); M.prototype._compile = old;
const R = 2.05, W = 400, H = 889, f = 603 * H / 844, Y = r => 200 + (H - 350) * r, hz = Y(.1), D = 9.6 * f / (Y(.93) - hz), V = {W, H, f, Y, hz};
const make = (v, seed) => { let c = 0; return heft({v, x: [0, INR * R + 4, -D, .7, 22, 0, 1, 0, 1, ...qn([.1, .2, .3, .9])], R, F: field(V, {D}), avoid: [], r: rng(seed), now: () => c += 5, beat() {}, used: []}); };
const ok = h => { assert.ok(h.done); [0, 1, 2].forEach(i => assert.ok(Number.isFinite(h.x[i]))); };
for (const [name, v] of [['往上划', [.045, -1.49]], ['轻点', null]]) {
  test(`${name}：结果过一会儿才到，照样滚到停`, () => { for (let s = 1; s < 9; s++) { const h = make(v, s); let t = 0; for (; !h.done && t < 14; t += .016) { if (t > 1.6) h.num(6); h.step(.016); } ok(h); } });
  test(`${name}：飞着、等着的时候快进，马上停稳`, () => { for (const n of [0, 1, 3, 9, 60, 100]) { const h = make(v, 3); for (let i = 0; i < n; i++) h.step(.016); h.num(6); assert.ok(h.skip()); ok(h); } });
}
