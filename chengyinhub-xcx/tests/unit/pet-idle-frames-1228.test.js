'use strict'
// 宠物站着喘气时一秒只画十来格；走、跳、换姿势、有事要办时满速；收掉以后不再醒
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const src = fs.readFileSync(path.join(__dirname, '../../pages/playrun/components/run-pet/index.js'), 'utf8')
const cut = (name) => src.match(new RegExp(`\\n    (${name}\\(\\) \\{[\\s\\S]*?\\n    \\}|${name}\\(\\) \\{.*\\}),\\n`))[1]
const { _run, _halt, _quiet } = new Function('NAP', `return {${['_run', '_halt', '_quiet'].map(cut).join(',')}}`)(70)

function mount(x = {}) {
  let id = 0, asks = 0; const rafs = new Map(), naps = new Map()
  const p = { _run, _halt, _quiet, _still: () => 0 /* 久了歇三口另见 pet-still-1228 */, _cv: {}, _frame() { this._f = { st: { prev: x.prev }, body: { hop: x.hop || 0 } } }, _pace: () => ({ frame() {}, rest() {} }), _core: { resume() {}, free: x.free === undefined ? 1e9 : x.free, actor: { want: x.want || 'idle' } },
    _clk: { now: () => 0, raf: (f) => { asks += 1; rafs.set(++id, f); return id }, caf: (i) => rafs.delete(i), later: (ms, f) => { const i = ++id; naps.set(i, f); return () => naps.delete(i) } } }
  const go = (m) => { const l = [...m.values()]; m.clear(); l.forEach((f) => f()) }
  return { p, frame: () => go(rafs), nap: () => go(naps), get asks() { return asks }, get napping() { return naps.size } }
}
test('站着、睡着：画一格歇一会儿', () => { for (const want of ['idle', 'sleep']) { const w = mount({ want }); w.p._run(); w.frame(); assert.equal(w.asks, 1); assert.equal(w.napping, 1); w.nap(); assert.equal(w.asks, 2) } })
test('走、跳、换姿势、有事要办：一格不歇', () => {
  for (const x of [{ want: 'walk-left' }, { hop: 0.2 }, { prev: {} }, { free: 0 }]) { const w = mount(x); w.p._run(); for (let i = 0; i < 20; i += 1) w.frame(); assert.equal(w.napping, 0); assert.equal(w.asks, 21) }
})
test('收掉：歇着的那一下醒来什么都不做', () => { const w = mount(); w.p._run(); w.frame(); w.p._halt(); w.nap(); assert.equal(w.asks, 1) })
