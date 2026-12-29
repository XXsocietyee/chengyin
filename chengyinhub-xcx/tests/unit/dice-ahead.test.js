'use strict'
// 票夹、主题详情先把骰子的分包取下来：手里有开了掷骰的才取，一次进来只取一次，路径真的指到那个分包。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), Module = require('node:module')
const X = path.join(__dirname, '../..'), ENTRY = path.join(X, 'pages/playrun/entry.js'), got = []
const compile = Module.prototype._compile
Module.prototype._compile = function (src, file) {
  if (!file.endsWith('utils/dice-ahead.js')) return compile.call(this, src, file)
  global.__ahead = (id) => { got.push(path.join(path.dirname(file), id)); return Promise.reject(new Error('断网')) }   // 取不到也不许冒出来
  return compile.call(this, 'require.async = global.__ahead;' + src, file)
}
/** 票夹在沙箱里跑：只看它取骰子的分包 */
const asyncIn = (dir) => Object.assign((id) => { throw new Error('unexpected require: ' + id) }, { async: (id) => { if (/playrun/.test(id)) got.push(path.join(X, dir, id)); return Promise.reject(new Error('断网')) } })
const vm = require('../helpers/ui-sandbox-vm.js')
const pause = () => new Promise((r) => setImmediate(r))

function wallet(hold, clock) {
  const asks = []; let config
  const box = { getApp: () => ({ globalData: {}, getUserID: () => 'a', getImgUrl: (x) => x, getPageSize: () => 10, getTotalPage: (n, s) => Math.ceil(n / s), getRequestErrorMessage: (r, m) => m, sendRequest: (r) => { if (!/seat-invitations/.test(r.url)) asks.push(r) } }),
    Page: (p) => { config = p }, setTimeout: () => 1, require: asyncIn('subpackageMember/signup'), wx: { showToast() {}, navigateTo() {} }, console }
  if (clock) Object.assign(box, { setTimeout, clearTimeout })
  if (hold) box.require.async = hold
  vm.createContext(box); vm.runInContext(fs.readFileSync(path.join(X, 'subpackageMember/signup/index.js'), 'utf8'), box)
  const page = Object.assign({}, config, { data: JSON.parse(JSON.stringify(config.data)) }); page.setData = (p) => Object.assign(page.data, p)
  const give = (from, topics) => asks.slice(from).forEach((r) => { r.success({ code: 200, data: r.url === '/api/team/my' ? [] : { rows: /list/.test(r.url) && r === asks[from + 1] ? topics : [], total: 1 } }); if (r.complete) r.complete() })
  return { page, asks, give }
}
const ticket = (id, on) => ({ id, paymentStatus: 2, registrationStatus: 2, cmsTopic: Object.assign({ id: 10 + id, name: '最后一件失物' }, on === undefined ? {} : { diceOn: on }) })

test('票夹：有开了掷骰的票就取一次，切出去再回来不再取', async () => {
  got.length = 0; const w = wallet(); w.page.onLoad({}); w.give(0, [ticket(1), ticket(2, true)]); await pause()
  assert.equal(w.page.data.ticketList.length, 2); assert.deepEqual(got, [ENTRY]); assert.ok(fs.existsSync(ENTRY))
  const n = w.asks.length; w.page.onHide(); w.page.onShow(); w.give(n, [ticket(2, true)]); await pause(); assert.equal(w.page.data.ticketList.length, 1); assert.equal(got.length, 1)
})
test('票夹：没有这种票不取；回来以后多了一张才取', async () => {
  got.length = 0; const w = wallet(); w.page.onLoad({}); w.give(0, [ticket(1), ticket(2, false)]); await pause(); assert.equal(w.page.data.ticketList.length, 2); assert.deepEqual(got, [])
  const n = w.asks.length; w.page.onHide(); w.page.onShow(); w.give(n, [ticket(1), ticket(3, true)]); await pause(); assert.deepEqual(got, [ENTRY])
})

test('开始游戏超时后点原按钮重试，旧分包回调不接管新一轮', async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  const w = wallet(() => new Promise(() => {}), true), p = w.page
  p.onLoad({}); w.give(0, [ticket(1, true)])
  const xml = fs.readFileSync(path.join(X, 'subpackageMember/signup/index.wxml'), 'utf8')
  const event = xml.match(/class="wl-start [^>]*bindtap="([^"]+)"/)[1]
  const tap = () => p[event]({ currentTarget: { dataset: { index: 0, go: 1 } } })
  const calls = [], pending = []
  p._enterLoad = () => new Promise(done => pending.push(() => { p._enter = { go: url => calls.push(url) }; done() }))
  tap(); t.mock.timers.tick(20250)
  assert.equal(p.data.enterAgain, true)
  tap(); pending[0](); await pause()
  assert.deepEqual(calls, [])
  pending[1](); await pause()
  assert.equal(calls.length, 1)
  assert.match(calls[0], /registrationId=1&/)
})

test('票夹列表已到：骰子分包没回话，正文和玩法也已经开始取', () => {
  const seen = []
  const w = wallet(id => { seen.push(path.join(X, 'subpackageMember/signup', id)); return new Promise(() => {}) })
  w.page.onLoad({}); w.give(0, [ticket(1, true)])
  for (const file of [ENTRY, path.join(X, 'pages/play/utils/reading-motion.js'), path.join(X, 'pages/playkit/utils/reading-motion.js')]) {
    assert.equal(seen.filter(x => x === file).length, 1, file)
  }
})

function detail() {
  const asks = [], file = path.join(X, 'pages/topic/index/index.js'); let config
  global.wx = new Proxy({ getStorageSync: () => '', createSelectorQuery: () => { const q = { in: () => q, select: () => q, selectAll: () => q, boundingClientRect: () => q, scrollOffset: () => q, exec() {} }; return q } }, { get: (o, k) => (k in o ? o[k] : () => {}) })
  global.getApp = () => ({ globalData: { statusBarHeight: 20, navBarHeight: 44 }, getUserType: () => 1, getUserID: () => 500, getImgUrl: (x) => x, tips() {}, sendRequest: (r) => asks.push(r) }); global.Page = (c) => { config = c }
  delete require.cache[file]; require(file)
  const page = Object.assign({}, config, { data: JSON.parse(JSON.stringify(config.data)), setData(p, cb) { Object.assign(this.data, p); if (cb) cb.call(this) } })
  page._later = () => {}
  return { page, load(rules) { page.data.id = 42; page.getData(); asks.filter((r) => r.url === '/api/topic/info-to-user').pop().success({ code: 200, data: { id: 42, name: '最后一件失物', productType: 1, chaptersList: [], omsTicketList: [], journeyRules: rules } }) } }
}
test('主题详情：这条主题开了掷骰才取，刷新不再取', async () => {
  got.length = 0; const a = detail(); a.load('{"schemaVersion":1,"diceRun":{"enabled":true,"v":1}}'); await pause(); assert.equal(a.page.data.topicLoaded, true); assert.deepEqual(got, [ENTRY]); a.load('{"diceRun":{"enabled":true,"v":1}}'); assert.equal(got.length, 1)
  for (const rules of [undefined, null, '', '{"schemaVersion":1}', '{"diceRun":{"enabled":false}}', '不是 JSON']) { got.length = 0; const b = detail(); b.load(rules); await pause(); assert.equal(b.page.data.topicLoaded, true, String(rules)); assert.deepEqual(got, [], String(rules)) }
})

test('掷骰主题直达详情：只在 Wi-Fi 上并行预热正文，刷新不重复取', async () => {
  for (const networkType of ['wifi', '4g']) {
    got.length = 0
    const a = detail()
    global.wx.getNetworkType = o => o.success({ networkType })
    a.load({ diceRun: { enabled: true } }); a.load({ diceRun: { enabled: true } })
    await pause()
    assert.deepEqual(got, networkType === 'wifi' ? [ENTRY, path.join(X, 'pages/play/utils/reading-motion.js')] : [ENTRY])
  }
})

const ahead = () => { const f = path.join(X, 'pages/topic/utils/dice-ahead.js'); delete require.cache[f]; return require(f) }
const app = (rows, who = 'a') => { const asks = []; return { asks, getUserID: () => who, sendRequest: (r) => { asks.push(r); r.success({ code: 200, data: { rows } }) } } }
const PASS = path.join(X, 'subpackagePass/enter/ahead.js')
test('首页空下来：手里有还没开局的掷骰票才先取，没有的、没登录的一个分包都不多下；一次打开只问一次', async () => {
  got.length = 0; let m = ahead(), a = app([ticket(1), ticket(2, true)]); m.ticketAhead(a); m.ticketAhead(a); await pause(); assert.equal(a.asks.length, 1); assert.deepEqual(got, [PASS]); assert.ok(fs.existsSync(PASS))
  for (const rows of [[], null, [ticket(1), ticket(2, false)], [Object.assign(ticket(3, true), { topicCompleted: true })], [Object.assign(ticket(4, true), { registrationStatus: 1 })]]) { got.length = 0; m = ahead(); m.ticketAhead(app(rows)); await pause(); assert.deepEqual(got, []) }
  a = app([ticket(2, true)], ''); ahead().ticketAhead(a); assert.equal(a.asks.length, 0)
  assert.match(fs.readFileSync(path.join(X, 'pages/index/index.js'), 'utf8'), /\.then\(\(m\) => \{ if \(!this\._unloaded\) m\.ticketAhead\(app\); \}\)\.catch[^\n]*\n    \}, 2500\);/)
})
