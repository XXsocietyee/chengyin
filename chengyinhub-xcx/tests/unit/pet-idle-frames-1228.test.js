'use strict'
// 宠物站着没换图的时候不向画布要帧；动起来马上满速；收掉以后不再醒
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const src = fs.readFileSync(path.join(__dirname, '../../pages/playrun/components/run-pet/index.js'), 'utf8')
const cut = (name) => src.match(new RegExp(`\\n    (${name}\\(\\) \\{[\\s\\S]*?\\n    \\}|${name}\\(\\) \\{.*\\}),\\n`))[1]
const { _run, _halt, _idle } = new Function('NAP', `return {${['_run', '_halt', '_idle'].map(cut).join(',')}}`)(50)

function mount() {
  let id = 0, rafs = new Map(), naps = new Map(), asks = 0
  const p = { _run, _halt, _idle, _cv: {}, _last: 'a', draw: () => {}, _frame() { this.draw() }, _pace: () => ({ frame() {}, rest() {} }), _core: { resume() {}, free: 1e9, actor: { want: 'idle' } },
    _clk: { raf: (f) => { asks += 1; rafs.set(++id, f); return id }, caf: (i) => rafs.delete(i), later: (f) => { naps.set(++id, f); return id } } }
  const go = (m) => { const l = [...m.values()]; m.clear(); l.forEach((f) => f()) }
  return { p, frame: () => go(rafs), nap: () => go(naps), get asks() { return asks }, get napping() { return naps.size } }
}
test('没换图就歇；醒来换了图、动起来接着要', () => {
  const w = mount(); w.p._run(); w.frame(); assert.equal(w.asks, 1); assert.equal(w.napping, 1)
  w.nap(); assert.equal(w.asks, 2); w.p._core.actor.want = 'cheer'; let n = 0; w.p.draw = function () { this._last = 'c' + (n += 1) }
  for (let i = 0; i < 20; i += 1) w.frame(); assert.equal(w.napping, 0); assert.equal(w.asks, 22)
})
test('收掉：歇着的那一下醒来什么都不做', () => { const w = mount(); w.p._run(); w.frame(); w.p._halt(); w.nap(); assert.equal(w.asks, 1) })
