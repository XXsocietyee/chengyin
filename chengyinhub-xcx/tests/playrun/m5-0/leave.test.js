'use strict';
// 没做完按返回：倒着收回那几行字，演完发 gone；做到哪留着，再点开还在。做完飞回那颗量出来的小记号，没给位置就不乱飞。
const test = require('node:test'), assert = require('node:assert'), eq = assert.deepStrictEqual;
const { load } = require('./load.js'), { world } = require('./wx.js'), { KITS, clone, run } = require('./kits.js');
const SH = 'pages/playrun/components/q-shell';
const { PET } = require('../../../pages/playrun/components/q-shell/kinds.js'); Object.keys(PET).forEach((k) => delete PET[k]);
const L = require('../../../pages/playrun/components/q-shell/layout.js');
function clock() { let now = 0, W = []; return { now: () => now, after(ms, fn) { const x = { at: now + Math.max(0, ms), fn }; W.push(x); return () => { W = W.filter((y) => y !== x); }; }, go(ms) { const end = now + ms; for (;;) { const x = W.filter((y) => y.at <= end).sort((a, b) => a.at - b.at)[0]; if (!x) break; now = x.at; W = W.filter((y) => y !== x); x.fn(); } now = end; } }; }
let id = 0;
function page(name, data) {
  const clk = clock(), acts = []; let show = true, more = data || {}; const kit = Object.assign(clone(KITS[name].kit), { sessionId: `t${id += 1}` });
  const env = world({ load: (d) => load(/\/q-(?!shell)[a-z]+$/.test(d) ? SH + '/ph' : /\/run-pet$/.test(d) ? SH + '/pet-ph' : d), before(i) { i._qsClock = clk; }, measure: () => ({ left: 0, top: 0, width: 334, height: 60, bottom: 60 }) });
  const props = () => ({ show, look: KITS[name].look, pal: 'default', pet: 'peng', run: Object.assign(run(), { stat: { hp: 5 } }), reduced: false, data: Object.assign({ kit, stop: 3 }, more) });
  const mount = () => env.mount(SH, props(), { act: (e) => acts.push(e.detail.type), done() {}, feel() {} });
  const P = { clk, acts, env, s: mount(), show(v, x) { show = v; if (x) more = x; P.s.setProps(props()); }, again() { P.s = mount(); } };
  return P;
}
test('故事页给 back：一样倒着收，收完不再自己打开；上次的样子从 kept 来', () => {
  const P = page('match'); P.show(true, { back: true }); eq(P.s.data.leaving, true); P.clk.go(300); eq([gone(P), P.s.data.on], [1, false]); P.clk.go(3000); P.show(true, { back: true }); eq(P.s.data.on, false);
  P.show(true, { back: false, kept: { slots: [1, 0], wait: [] } }); eq([P.s.data.on, P.s.data.keep], [true, { slots: [1, 0], wait: [] }]);
});
const gone = (P) => P.acts.filter((x) => x === 'gone').length;

test('按返回：外壳先不拆，收完发一次 gone 再拆', () => {
  const P = page('match'); eq(P.s.data.on, true); P.show(false); eq([P.s.data.on, P.s.data.leaving, P.s.data.pets, gone(P)], [true, true, false, 0]);
  P.clk.go(239); eq(gone(P), 0); P.clk.go(2); eq([gone(P), P.s.data.on, P.s.data.leaving], [1, false, false]); P.clk.go(5000); eq(gone(P), 1);
});
test('收到一半又点开：马上收完，重新打开，不会再被关掉', () => {
  const P = page('match'); P.show(false); P.clk.go(100); P.show(true); eq([gone(P), P.s.data.on, P.s.data.leaving], [1, true, false]); P.clk.go(3000); eq([gone(P), P.s.data.on], [1, true]);
});
test('收完、没收完再点开，都再报一次「题出来了」；关和开挤在同一拍也一样', () => {
  const ups = (P) => P.acts.filter((x) => x === 'up').length, P = page('match'); P.clk.go(200); eq(ups(P), 1);
  const set = P.s.setData; let hold = []; P.s.setData = function (p, cb) { return set.call(this, p, cb && (() => hold.push(cb))); };   // 真机上 setData 的回调晚一拍
  const flush = () => { while (hold.length) hold.shift().call(P.s); };
  P.show(false); P.clk.go(100); P.show(true); flush(); P.clk.go(300); flush(); eq(ups(P), 2);
  P.show(false); P.clk.go(300); flush(); P.show(true); flush(); P.clk.go(300); flush(); eq(ups(P), 3);
});
test('做到哪问题组件要，按这一局这一题记着；外壳重建也还给它，别的题拿不到', () => {
  const P = page('order'), kid = P.s.selectComponent('.qs__kid'); kid.save = () => ({ order: ['a', 'b'] }); P.show(false); P.clk.go(300);
  P.show(true); eq(P.s.data.keep, { order: ['a', 'b'] }); P.again(); eq(P.s.data.keep, { order: ['a', 'b'] }); eq(page('order').s.data.keep, null);
});
test('成品图对准那颗小记号：左边对齐、正中对齐', () => {
  eq(L.home({ x: 18, y: 110, w: 354, h: 490 }, { x: 9, y: 262, w: 13, h: 13 }).k, 13 / 354);
  const at = { x: 18, y: 110, w: 354, h: 490 }, to = { x: 9, y: 262, w: 13, h: 13 }, m = L.home(at, to); eq(at.x + m.x, 9); assert.ok(Math.abs(at.y + m.y + at.h * m.k / 2 - 268.5) < 1e-9);
});
test('玩家把宠物收起来了：做题时不出来', () => {
  const P = page('match', { petOff: true }); P.clk.go(3000); eq(P.s.data.pets, false); P.show(true, {}); eq(P.s.data.pets, true);
});
