'use strict';
// 这一轮改的几处：node chengyinhub-xcx/tests/playrun/cmp-dot/cmp.test.js
const assert = require('node:assert');
const D = '../../../pages/playrun/components/q-dot/';
const { Dot, holes } = require(D + 'engine/model.js');
const { pack } = require('../../../pages/playrun/components/q-kit/pack.js');
const { colors } = require('../../../pages/playrun/components/q-kit/colors.js');
const { good } = require('../../../pages/playrun/components/q-shell/cue.js');
const S = (look) => Object.assign(pack(colors(look, 'default'), look, 2), { mc: { font: '', measureText(t) { return { width: [...t].length * Number(/([\d.]+)px/.exec(this.font)[1]) }; } } });
const make = (look) => Dot({ S: S(look), H: 844, top: 112, data: { q: '哪一样，只有她认得？', options: ['甲', '乙', '丙', '丁'].map((label, i) => ({ id: 'o' + i, label })) } });
const go = (g, sec) => { for (let i = 0; i < sec * 60; i += 1) g.step(1 / 60); };

// 能动以后任何时候按住看得见的圆都接得住，正在示范也一样
for (let k = 0; k < 90; k += 1) { const h = make('stardust'); go(h, 2.2 + k / 15); if (k > 20) h.demo(); go(h, (k % 6) / 10); h.o.forEach((q) => { const p = h.pos(q); assert.ok(h.down([p[0], p[1]]), `${k} 按了没接住`); h.up(true); go(h, 0.02); }); }

let g = make('stardust');
assert.ok(g.demo(), '圆还没长好就叫示范，记着');
go(g, 0.95); assert.strictEqual(g.ph, 'in'); go(g, 1.1); assert.ok(g.show && Math.abs(g.rot.x) > 0.05, '长好了马上演');
g = make('stardust'); g.demo(); go(g, 0.5); g.down(g.pos(g.o[0])); g.up(); go(g, 2); assert.strictEqual(g.show, null, '手先碰了就不演');
// 外壳从题装上（原型的 1.02 秒）起数 3.4 秒就叫，原型从 2.05 秒起数：没碰过之前晚 1.03 秒才动，碰过以后马上动
g = make('stardust'); go(g, 3.4); g.demo(); go(g, 1); assert.ok(g.show && Math.abs(g.rot.x) < 0.001, '还没到原型那一刻'); go(g, 0.4); assert.ok(Math.abs(g.rot.x) > 0.05);
g = make('stardust'); go(g, 2); g.down(g.pos(g.o[0])); g.up(); go(g, 2); g.demo(); go(g, 0.4); assert.ok(Math.abs(g.rot.x) > 0.05, '碰过以后马上动');

g = make('stardust'); go(g, 2);
holes(4, 390, 844).forEach((p, i) => { const q = g.pos(g.o[i]); assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 0.01, '掉字的地方就是圆心'); });

[['stardust', 4, 0], ['survival', 9, 0], ['cyber', 4, 1]].forEach(([look, sh, fl]) => {
  const x = make(look); go(x, 2); x.receipt({ seq: 1, fail: 0, ok: false, all: false, pick: 'o1', text: '不是。' }, 'wrong');
  let most = 0; let lamp = 0; for (let i = 0; i < 120; i += 1) { x.step(1 / 60); most = Math.max(most, x.sh); lamp = Math.max(lamp, x.fl); }
  assert.ok(Math.abs(most - sh) < 0.01 && lamp === fl, look + ' 答错抖多重、闪不闪'); assert.ok(x.sh < 0.5);
});

const pet = require(D + 'pet.js');
const jump = (first) => good(pet, { pet: 'peng', first, stand: { by: 0.9, right: 4, bottom: 96 } }).frames;   // 压扁再弹起是一段 frames，交给 run-pet 播
assert.deepStrictEqual(jump(true), { ms: pet.hop.ms, list: pet.hop.frames });
assert.strictEqual(jump(false), undefined, '试过才对的不跳');
console.log('全过');
