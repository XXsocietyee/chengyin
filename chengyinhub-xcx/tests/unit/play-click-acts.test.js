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


/** 真文件、真的按需取：require.async 换成下一拍才给 */
function lazy(rel) {
  const file = path.join(ROOT, rel), own = require('node:module').createRequire(file), m = { exports: {} }
  const req = (p) => own(p)
  req.async = (p) => new Promise((r) => setTimeout(r, 0)).then(() => own(p))
  new Function('require', 'module', 'exports', fs.readFileSync(file, 'utf8'))(req, m, m.exports)
  return m.exports
}
const tap = (dataset) => ({ currentTarget: { dataset }, detail: {} })
function host(view, send, data) {
  return Object.assign({ data: Object.assign(JSON.parse(JSON.stringify(view.data)), data),
    setData(p) { for (const [k, v] of Object.entries(p)) { const ks = k.split('.'); let o = this.data; ks.slice(0, -1).forEach((x) => { o = o[x] }); o[ks[ks.length - 1]] = v } } }, view.methods(send))
}

test('提示、背包第一次点就有反应；还没取来时连点两下，请求只发一次', async () => {
  const oldWx = global.wx, oldApp = global.getApp, store = {}
  global.wx = { getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = v }, vibrateShort() {}, showToast() {} }
  global.getApp = () => ({ getUserID: () => '7', globalData: {} })
  try {
    const sent = [], never = new Promise(() => {}), send = (url) => { sent.push(url); return never }
    const help = host(lazy('pages/play/utils/play-help-panel.js'), send, { game: { nodeId: 11 } })
    help._routeState = { sessionId: '55' }
    help.data.helpPanel.rows = [{ level: 1, type: 'TEXT', label: '文字提示', state: 'free', hintChallenge: null }]
    const taps = [help.tapHelpRow(tap({ level: 1 })), help.tapHelpRow(tap({ level: 1 }))]
    await taps[1]
    assert.deepEqual(sent, ['/api/play/help/use'])

    sent.length = 0
    const bag = host(lazy('pages/play/utils/theme-backpack.js'), send, {})
    Object.assign(bag.data.themeBag, { sessionId: 9, version: 3, scope: 'PLAYER', status: 'ACTIVE', items: [{ id: 'tea', name: '茶', canUse: true, canDiscard: true }] })
    bag.onThemeBagAction(tap({ operation: 'USE', id: 'tea' }))
    assert.equal(await bag.onThemeBagAction(tap({ operation: 'USE', id: 'tea' })), false, '前一下还在路上')
    assert.deepEqual(sent, ['/api/play/theme/action'])
  } finally { global.wx = oldWx; global.getApp = oldApp }
})

test('先取好：之后第一次点就是同步的；取不到不出声，点了再取；只取一次', async () => {
  let n = 0
  const c = clickMixin(() => { n += 1; return n === 1 ? Promise.reject(new Error('断网')) : Promise.resolve({ methods: () => ({ a: () => 5 }) }) }, ['a'])
  const page = Object.assign({}, c.methods())
  c.warm(); await tick()
  c.warm(); c.warm(); await tick()
  assert.equal(page.a(), 5)
  c.warm()
  assert.equal(n, 2)
  for (const [f, k] of [['theme-backpack', 2], ['play-help-panel', 1]]) assert.equal(read('pages/play/utils/' + f + '.js').split('acts.warm()').length - 1, k, f)
})
