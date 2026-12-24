'use strict'
// 服务器 9.2 秒才回：真故事页、真总控、真骰子，开局、路上、最后三掷都接着滚；「再试一次」、断网、20 秒收回各走一遍。页面里的时间快十倍。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { open, sleep, X } = require('../story-page/kit.js'), ms = (n) => new Promise((r) => setTimeout(r, n))
const THROW = /run\/(start|(re)?roll)$/
/** net.wait：这一掷多久回（负数：服务器掷了，回应丢了） */
async function go(t, wait) {
  const net = { wait: 0, posts: [], ear: null, off: false }
  const w = await open({ rolls: [15, 18, 18], net: () => net.off, wx: (x) => { x.onNetworkStatusChange = (f) => { net.ear = f } }, serve: (r) => { if (!THROW.test(r.url)) return false; net.posts.push({ url: r.url, data: JSON.stringify(r.data), timeout: r.timeout }); const res = w.call(r.method, r.url, r.data); if (net.wait >= 0) setTimeout(() => r.success(res), net.wait); return true } })
  t.after(() => w.close()); w.net = net; net.wait = wait || 0; await w.enter(); await w.until(() => w.scene === 'open', '开局'); return w
}
const duel = (w) => w.stage.c.kids['run-duel'], note = (w) => (w.stage.c.data.notice || {}).text
async function cast(w) { const d = () => duel(w) && duel(w)._s && duel(w)._s.flow; await w.until(() => d() && d().st === 'wait', '轮到你', 9000); duel(w).onCast(); assert.equal(d().st, 'net'); return d() }
async function story(w) { await w.until(() => w.run.start, '掷'); await w.tap('run-duel'); await w.tap('run-open'); await w.tap('run-points'); await w.until(() => w.run.stat, '分'); await w.tap('run-points'); await w.until(() => w.scene === 'story', '正文') }
/** 一掷慢 9.2 秒 */
async function slow(w, k) {
  const n = w.net.posts.length; w.net.wait = 9200; const f = await cast(w)
  await ms(8600); assert.deepEqual([f.st, duel(w).data.late, note(w)], ['net', true, undefined], k); assert.ok(w.net.posts[n].timeout > 20000, '请求自己先超时了')
  await w.until(() => f.st !== 'net', k + '回来了'); assert.equal(f.st, 'roll', k + '：没退回手里，直接停在点数上'); assert.equal(note(w), undefined); await w.until(() => !duel(w) || !duel(w).data.late, '收掉'); assert.equal(w.net.posts.length, n + 1); w.net.wait = 0
}
test('三种掷，都是 9.2 秒才回：一直滚到回来，不说「还没回来」，不叫玩家再掷', async (t) => {
  const w = await go(t); await slow(w, '开局'); await story(w)
  for (const kind of ['mid', 'end']) { while (w.run.canRoll !== kind) { await w.stop(); w.stage.c.tell('stopped'); await sleep(60) } w.stage.c.tell('open-roll', { kind, from: null }); await w.until(() => w.scene === 'duel', kind); await slow(w, kind); assert.ok(w.run[kind]); await w.until(() => w.scene !== 'duel', '演完', 9000) }
})
test('回应丢了，按「再试一次」：同一份再发一遍，马上停在同一个点数上', async (t) => {
  const w = await go(t, -1), f = await cast(w); await ms(8600); assert.equal(duel(w).data.late, true); w.net.wait = 200; duel(w).onRetry(); await w.until(() => f.st !== 'net', '回来'); assert.equal(f.st, 'roll'); assert.equal(w.net.posts.length, 2); assert.deepEqual(w.net.posts[0], w.net.posts[1]); assert.equal(w.run.start.n, 15)
})
test('等着的时候断网：马上说「断网了」，骰子回手里；网好了点数还在', async (t) => {
  const w = await go(t, 9200), f = await cast(w); await ms(1500); w.net.off = true; w.net.ear({ isConnected: false }); await sleep(20); assert.equal(note(w), '断网了'); assert.notEqual(f.st, 'net'); w.net.off = false; w.net.ear({ isConnected: true }); await w.until(() => w.run.start, '重读到了'); assert.equal(w.net.posts.length, 1)
})
test('20 秒还没回：才收回来，说「还没回来」', async (t) => {
  const w = await go(t, -1), f = await cast(w); await ms(18500); assert.equal(f.st, 'net'); await w.until(() => f.st !== 'net', '收'); await sleep(10); assert.ok(w.net.posts.length === 1)
})
test('骰子画面起不来的那一种：按钮在等，8 秒后再按也是同一份再发', async (t) => {
  const w = await go(t, -1), c = w.stage.c; c._go({ type: 'broken', part: 'run-duel' }); const press = () => c.onPress({ currentTarget: { dataset: { on: 'still', do: 'start' } } }); press(); press(); await ms(8600); assert.equal(c.data.act.start, 'again'); assert.equal(w.net.posts.length, 1); w.net.wait = 100; press(); assert.equal(c.data.act.start, 'wait'); await w.until(() => w.run.start, '回来'); assert.equal(w.net.posts.length, 2)
})
test('没开掷骰、别的请求：超时还是原来的', () => {
  const s = fs.readFileSync(path.join(X, 'pages/play/index.js'), 'utf8'), re = new RegExp(/timeout: \/(.+?)\/\.test\(url\) \? 25000 : undefined/.exec(s)[1])
  ;['start', 'roll', 'reroll'].forEach((k) => assert.ok(re.test('/api/play/check/run/' + k))); ['/api/play/check/run/state', '/api/play/check/run/accept', '/api/play/check/run/check', '/api/play/answer', '/api/play/run-session/start'].forEach((u) => assert.ok(!re.test(u), u))
})
