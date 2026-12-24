'use strict';
// 拖着的时候按下第二根手指、切到后台：不报错，工具和条都放得下来，手指再来一次照常。
// 用真的 index.js 和 model.js，画布那半不要。换一份组件跑：ORDER=/那份/components node 这个文件
const assert = require('node:assert');
const path = require('node:path');
const { test } = require('node:test');
const C = process.env.ORDER || path.join(__dirname, '../../../pages/playrun/components');
const { layout, LX } = require(path.join(C, 'q-order/layout.js'));
const { createModel } = require(path.join(C, 'q-order/model.js'));

let def; global.Component = (o) => { def = o; };
require(path.join(C, 'q-order/index.js'));

const px = (font, s) => Array.from(s).length * parseFloat(font.split(' ')[1]);
function sit() {
  const sent = [], lay = layout(['这一条', '那一条', '第三条', '第四条'], { w: 390, h: 844, top: 179, bottom: 804, dpr: 2 }, 'paper', 'x', px);
  const model = createModel({ lay, ids: ['d', 'b', 'a', 'c'], look: 'paper', on: (n, d) => { if (n === 'answer') sent.push(d); } });
  let T = 0; const go = (sec) => { for (let i = Math.round(sec / 0.0165); i > 0; i -= 1) { T += 0.0165; model.tick(0.0165, T); } };
  const c = Object.assign({ game: { model, kick() {} }, rect: { left: 0, top: 0, width: 390, height: 844 }, data: {}, setData() {}, triggerEvent() {} }, def.methods, { names() {}, place() {} });
  go(2.5);
  const at = {}; let clock = 0;
  const fire = (name, id, p) => { const t = { identifier: id, clientX: p[0], clientY: p[1] }; const off = name === 'onUp' || name === 'onCancel'; at[id] = t; if (off) delete at[id]; c[name]({ timeStamp: clock += 16, changedTouches: [t], touches: Object.values(at) }); };
  const X = LX + lay.cx, y = () => model.g.tool.y - 10;
  return { c, g: model.g, lay, sent, go, fire, X, y, hide: () => def.pageLifetimes.hide.call(c) };
}
const strip = (r) => { const v = r.g.s.find((x) => x.slot === 2); return [r.X, v.y + 10]; };
const order = (r) => r.g.s.slice().sort((a, b) => a.slot - b.slot).map((v) => v.id || v.i).join();
const free = (r) => { assert.equal(r.g.hold, null); assert.equal(r.sent.length, 0); };

for (const [what, stop] of [['第二根手指按下', (r) => r.fire('onDown', 2, [60, 700])], ['切到后台', (r) => r.hide()]]) {
  test(`拖着工具，${what}：不报错，工具放下来回到上面，没交卷；再拖一次照常交`, () => {
    const r = sit(), home = r.g.tool.y, y = r.y();
    r.fire('onDown', 1, [r.X, y]); r.fire('onDrag', 1, [r.X, y + 24]); r.go(0.2);
    assert.ok(r.g.hold.t); assert.ok(r.g.tool.y > home + 10);
    stop(r); free(r); r.go(2); assert.ok(Math.abs(r.g.tool.y - home) < 2, `工具停在 ${r.g.tool.y - home}`);
    r.fire('onUp', 1, [r.X, y + 24]); if (what[0] === '第') r.fire('onUp', 2, [60, 700]); free(r);
    const y2 = r.y(), to = r.lay.top + r.lay.H + 40; r.fire('onDown', 3, [r.X, y2]);
    for (let i = 1; i <= 20; i += 1) { r.fire('onDrag', 3, [r.X, y2 + (to - y2) * i / 20]); r.go(0.02); }
    r.go(0.5); assert.equal(r.sent.length, 1);
  });
  test(`拖着一条，${what}：不报错，条放得下来`, () => {
    const r = sit(), p = strip(r), was = order(r); r.fire('onDown', 1, p); r.fire('onDrag', 1, [p[0], p[1] - 120]); r.go(0.2);
    assert.ok(r.g.hold.s); stop(r); free(r); r.go(1.5); assert.equal(order(r), was);
  });
}
for (const [what, stop] of [['第二根手指按下', (r) => r.fire('onDown', 2, [60, 700])], ['切到后台', (r) => r.hide()]]) {
  test(`过了线、已经交了，${what}：不重交，工具停在原处；再拿起来捋到底还是那一份`, () => {
    const r = sit(), y = r.y(); r.fire('onDown', 1, [r.X, y]);
    for (let i = 1; i <= 40 && !r.sent.length; i += 1) { r.fire('onDrag', 1, [r.X, y + i * 5]); r.go(0.02); }
    assert.equal(r.sent.length, 1); stop(r); const at = r.g.tool.y; assert.equal(r.g.hold, null);
    r.fire('onDrag', 1, [r.X, y + 400]); r.go(1); assert.equal(r.g.tool.y, at); assert.equal(r.sent.length, 1);
    r.fire('onUp', 1, [r.X, y + 400]); if (what[0] === '第') r.fire('onUp', 2, [60, 700]);
    const y2 = r.y(); r.fire('onDown', 3, [r.X, y2]); assert.ok(r.g.hold.t);
    for (let i = 1; i <= 20; i += 1) { r.fire('onDrag', 3, [r.X, y2 + i * 30]); r.go(0.02); }
    r.fire('onUp', 3, [r.X, y2 + 600]); r.go(0.5); assert.equal(r.sent.length, 1); assert.ok(r.g.sent); assert.ok(r.g.tool.y > at);
  });
}
test('没碰过就切到后台，也不报错', () => { const r = sit(); r.hide(); free(r); });
