'use strict'
// 减包 size-11：背包里四组「点了才用」的动作搬到 playkit，故事页只留桩（play-lazy.js clickMixin）。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const ROOT = path.resolve(__dirname, '../..')
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')
const { clickMixin } = require('../../pages/play/utils/play-lazy.js')
const { PAIRS, deps } = require('../helpers/play-acts.js')
const S = require('../../scripts/lib/xcx-scan.js')
const tick = () => new Promise((r) => setTimeout(r, 0))

test('第一次点取过来再做，返回值照给；取来以后同步直调', async () => {
  const log = []
  let loads = 0
  const c = clickMixin(() => { loads += 1; return Promise.resolve({ methods: (k) => ({ a(x) { log.push([this.id, k, x]); return x * 2 } }) }) }, ['a'])
  const page = Object.assign({ id: 7 }, c.methods('K'))
  const [one, two] = [page.a(1), page.a(2)]
  assert.deepEqual(log, [])
  assert.deepEqual([await one, await two], [2, 4])
  assert.deepEqual(log, [[7, 'K', 1], [7, 'K', 2]], '按点的先后')
  assert.equal(page.a(3), 6, '同步')
  assert.equal(loads, 1)
})

test('取不到：说一声、给 false、不留没人接的拒绝；再点重新取。页面关了就不做', async () => {
  const said = [], hits = [], old = global.wx
  const toast = require('../../utils/toast.js'), key = require.resolve('../../utils/toast.js'), lazyKey = require.resolve('../../pages/play/utils/play-lazy.js')
  require.cache[key].exports = Object.assign((t) => said.push(t), toast)
  delete require.cache[lazyKey]
  try {
    let n = 0
    const c = require('../../pages/play/utils/play-lazy.js').clickMixin(() => { if (++n === 1) throw new TypeError('没有 require.async'); return Promise.resolve({ methods: () => ({ a() { hits.push(1); return true } }) }) }, ['a'])
    const page = Object.assign({}, c.methods())
    assert.equal(await page.a(), false)
    assert.deepEqual(said, ['没连上，再点一次'])
    const p = page.a()
    page._playDisposed = true
    assert.equal(await p, false)
    assert.deepEqual(hits, [], '取的时候页面关了')
    page._playDisposed = false
    assert.equal(page.a(), true)
    assert.equal(n, 2)
    await tick()
  } finally { require.cache[key].exports = toast; delete require.cache[lazyKey]; global.wx = old }
})

test('桩和真方法一一对应；真方法那份只用主包和自己分包的东西；动作台账认得到真方法在哪', () => {
  const entries = S.extractOwnHandlerEntries(path.join(ROOT, 'pages/play/index.js'))
  for (const [name, acts] of Object.entries(PAIRS)) {
    const view = require('../../pages/play/utils/' + name + '.js'), rel = 'pages/playkit/utils/' + acts + '.js'
    const real = Object.keys(require('../../' + rel).methods(deps(view, () => {})))
    assert.match(read('pages/play/utils/' + name + '.js'), new RegExp("clickMixin\\(\\(\\) => require\\.async\\('\\.\\./\\.\\./playkit/utils/" + acts + "\\.js'\\)"))
    const names = [...read('pages/play/utils/' + name + '.js').split('clickMixin(() =>')[1].split(']);')[0].matchAll(/'([\w$]+)'/g)].map((m) => m[1])
    assert.deepEqual(names.slice().sort(), real.slice().sort(), name)
    for (const m of read(rel).matchAll(/require\('([^']+)'\)/g)) assert.match(m[1], /^\.\.\/\.\.\/\.\.\/utils\//, rel)
    for (const n of real) assert.equal((entries.find((e) => e.name === n) || {}).file, path.join(ROOT, rel), n)
  }
})

test('扫描器负控：取的文件里没有的方法，照样认不出来', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'click-'))
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }))
  fs.writeFileSync(path.join(dir, 'acts.js'), 'const methods = (k) => ({ go() {} });\nmodule.exports = { methods };\n')
  fs.writeFileSync(path.join(dir, 'mix.js'), "const acts = clickMixin(() => require.async('./acts.js'), ['go', 'ghost']);\nmodule.exports = { methods: () => acts.methods() };\n")
  fs.writeFileSync(path.join(dir, 'index.js'), "const mix = require('./mix.js');\nPage({ ...mix.methods() });\n")
  const names = S.extractHandlerNames(path.join(dir, 'index.js'))
  assert.ok(names.includes('go'))
  assert.ok(!names.includes('ghost'))
})

