const test = require('node:test'), assert = require('node:assert/strict'), was = [global.Component, global.Behavior]; let def; global.Component = d => { def = d; }; global.Behavior = d => d; require('../index.js'); [global.Component, global.Behavior] = was;
const box = reduced => { const late = [], c = { data: { big: null, reduced }, _v: {}, setData(q) { for (const k in q) if (k === 'big.cls') c.data.big = { ...c.data.big, cls: q[k] }; else c.data[k] = q[k]; }, _later: f => late.push(f) }; return { c, late, show: big => def.methods._show.call(c, { big }) }; };
test('输赢大字：先摆好起步的样子，下一拍放开；减弱动态直接到位；还没放开就退了，不再冒出来', () => {
  const a = box(false); a.show({ cls: 'win', w: '你赢了！' }); assert.equal(a.c.data.big.cls, 'win pre'); a.late.shift()(); assert.equal(a.c.data.big.cls, 'win'); a.show({ cls: 'win off' }); assert.equal(a.c.data.big.cls, 'win off'); assert.equal(a.late.length, 0);
  a.show({ cls: 'lose' }); assert.equal(a.c.data.big.cls, 'lose pre'); a.show({ cls: 'lose off' }); a.late.shift()(); assert.equal(a.c.data.big.cls, 'lose off'); a.show(null); assert.equal(a.c.data.big, null);
  const b = box(true); b.show({ cls: 'win' }); assert.equal(b.c.data.big.cls, 'win'); assert.equal(b.late.length, 0);
});
