'use strict'
// 新装的手机第一次点「开始游戏」：分包、图还在路上，票夹停着等，齐了才演；故事页的分包没到，哪一版都不换页。画面在 artifacts-gl/看/first.sh 里用浏览器走。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), Module = require('node:module')
const X = path.join(__dirname, '../..'), E = path.join(X, 'subpackagePass/enter'), read = (f) => fs.readFileSync(path.join(X, f), 'utf8')
const tick = async (n = 6) => { for (let i = 0; i < n; i += 1) await new Promise((f) => setImmediate(f)) }

/** 真的 ahead.js，分包由 give[名字](取到没有) 放行 */
function packs(o = {}) {
  const give = {}, asks = { play: 0, run: 0 }, m = { exports: {} }, req = () => {}
  req.async = (p) => { if (/warm\.js/.test(p)) return o.warm === null ? Promise.reject(new Error('没网')) : Promise.resolve(o.warm || []); const k = /playrun/.test(p) ? 'run' : 'play'; asks[k] += 1; return new Promise((ok, no) => { give[k] = (y) => (y ? ok({}) : no(new Error('没网'))) }) }
  new Function('module', 'exports', 'require', 'setTimeout', fs.readFileSync(path.join(E, 'ahead.js'), 'utf8'))(m, m.exports, req, (f) => setImmediate(f))
  return { ahead: m.exports, give, asks }
}
/** 真的 wallet.js，画面那几样换成空的；时钟是假的 */
function wallet(t, o = {}) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] })
  const P = packs(o), gone = [], lit = [], cv = () => ({ width: 1, height: 1, getContext: () => ({ drawImage() {}, getImageData: () => ({ data: [90, 80, 70, 255] }) }) })
  const fake = { './stuff.js': { early() {}, palOf: () => 'default', stuff: o.stuff || (() => new Promise(() => {})) }, './page-shot.js': { MOST: 1365, shot: async () => ({ canvas: cv(), boxes: [{ x: 0, y: 0, w: 1, h: 1 }] }), flat: async () => ({ canvas: cv(), boxes: [] }) }, './ahead.js': P.ahead, '../../utils/pet-choice.js': { current: () => 'peng' } }
  const was = [global.wx, global.getApp]; t.after(() => { [global.wx, global.getApp] = was })
  global.getApp = () => ({ globalData: {} })
  global.wx = { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 2 }), createOffscreenCanvas: cv, canvasToTempFilePath: (q) => q.success({ tempFilePath: '/a.jpg' }), redirectTo: (q) => gone.push(q.url), createSelectorQuery: () => { const q = { in: () => q, select: () => ({ fields: () => q }), exec: (f) => f([]) }; return q } }
  const m = new Module(path.join(E, 'wallet.js')); m.filename = path.join(E, 'wallet.js'); m.paths = []
  const real = m.require.bind(m); m.require = (k) => fake[k] || real(k)
  m._compile(fs.readFileSync(m.filename, 'utf8'), m.filename)
  const page = { data: { ticketList: [{ wKey: 'a', wEnter: 'PAPER', wLook: '{}', ownerId: 1 }, { wKey: 'b', wEnter: 'PAPER', wLook: '{}', ownerId: 2 }], currentSwiperTicket: 0, startLit: true, glassOn: true, glassWant: true, reduced: !!o.reduced, navTop: 0, navH: 0 }, _glass: { dpr: 2, bad: 0 }, setData(q, f) { Object.assign(this.data, q); if (f) f() }, _enterLift() { lit.push('起') }, _enterBar(n) { lit.push(n) }, _enterDrop(a) { lit.push(a ? '再试' : '落'); return Promise.resolve() } }
  return { P, page, gone, lit, W: m.exports.create(page), go: async (ms) => { for (let n = 0; n < ms; n += 100) { t.mock.timers.tick(100); await tick(3) } } }
}

test('继续游戏：票还停在屏上就预热 Skyline 和正文，不读进度，不点不换页', async t => {
  const seen = [], marks = []
  const w = wallet(t, { warm: [() => seen.push('代码')] })
  global.wx.preloadSkylineView = () => seen.push('Skyline')
  global.getApp = () => ({ globalData: { _firstClock: { mark: k => marks.push(k) } }, sendRequest: () => assert.fail('预热不能读旧进度') })
  Object.assign(w.page.data.ticketList[0], { wEnter: '', wSoft: 'PAPER', wGo: '继续游戏' })
  w.W.peek(); w.W.peek()
  assert.equal(w.P.asks.play, 1)
  w.P.give.play(true)
  await tick()
  assert.deepEqual(seen, ['Skyline', '代码'])
  assert.deepEqual(w.gone, [])
  w.W.go('/play', () => {})
  assert.ok(marks.includes('playWarm'))
  await w.go(1000)
  assert.deepEqual(w.gone, ['/play'])
  assert.equal(w.P.asks.play, 1)
  assert.deepEqual(seen, ['Skyline', '代码'])
})

test('继续游戏：分包到时已换票，不再执行旧票预热；换回去还能接着备', async t => {
  let ran = 0
  const w = wallet(t, { warm: [() => ran++] })
  Object.assign(w.page.data.ticketList[0], { wEnter: '', wSoft: 'PAPER', wGo: '继续游戏' })
  w.W.peek()
  w.page.data.currentSwiperTicket = 1
  w.P.give.play(true)
  await tick()
  assert.equal(ran, 0)
  w.page.data.currentSwiperTicket = 0
  w.W.peek()
  await tick()
  assert.equal(ran, 1)
})

test('票夹停好就并行取两个分包，骰子没到也能先拿到正文包', async t => {
  const w = wallet(t)
  w.W.arm()
  assert.deepEqual(w.P.asks, { run: 1, play: 1 })
  w.P.give.play(true); await tick()
  assert.equal(w.P.ahead.has('play'), true)
  assert.equal(w.P.ahead.has('run'), false)
})

test('分包：正在取的不重复取；没取到隔一会儿自己再取一次；还不行，下次问重新取', async () => {
  const { ahead, give, asks } = packs(), a = ahead.pack('play')
  assert.equal(ahead.pack('play'), a); assert.equal(asks.play, 1); assert.equal(ahead.has('play'), false)
  give.play(false); await tick(); assert.equal(asks.play, 2); give.play(false); assert.equal(await a, false)
  const b = ahead.pack('play'); assert.equal(asks.play, 3); give.play(true); assert.equal(await b, true); assert.equal(ahead.has('play'), true)
})
test('减弱动态，故事页的分包还在路上：票马上浮起来；到了才盖图换页', async (t) => {
  const w = wallet(t, { reduced: true }); w.W.go('/play', () => assert.fail('不该照平常开页')); await w.go(5000)
  assert.deepEqual(w.gone, []); assert.ok(!w.page.data.enterDim); assert.equal(w.W.busy, true, '等着的时候再点不算'); assert.equal(w.lit[0], '起', '点下去那一刻就起来')
  w.P.give.play(true); await w.go(1000); assert.deepEqual(w.gone, ['/play']); assert.ok(w.lit.includes('落'))
})
test('一直没到：20 秒以后落回原处、写「再试一次」，不换页；到了再点就走', async (t) => {
  const w = wallet(t, { reduced: true }); w.W.go('/play', () => assert.fail('不该开页')); await w.go(19500); assert.ok(!w.lit.includes('再试')); await w.go(1000)
  assert.deepEqual(w.gone, []); assert.equal(w.lit.at(-1), '再试'); assert.equal(w.W.busy, false)
  w.P.give.play(true); await w.go(200); assert.deepEqual(w.gone, [], '没再点就不自己走'); w.W.go('/play', () => {}); await w.go(1000); assert.deepEqual(w.gone, ['/play'])
})
test('图没取到是没网，不是这台手机不行：以后还演；故事页的分包也没到就落回去写「再试一次」', async (t) => {
  const w = wallet(t, { stuff: () => Promise.reject(Object.assign(new Error('图没取到'), { net: true })) }), gl = {}; global.wx.createSelectorQuery = () => { const q = { in: () => q, select: () => ({ fields: () => q }), exec: (f) => f([{ node: { width: 1, height: 1, getContext: () => gl } }]) }; return q }
  w.W.go('/play', () => {}); await w.go(1200); assert.ok(w.P.asks.run >= 1, '票夹停好就取'); assert.equal(w.page._enterBad, undefined); assert.deepEqual(w.gone, [])
  for (let i = 0; i < 6; i += 1) { if (w.P.give.play) w.P.give.play(false); await w.go(300) }
  assert.deepEqual(w.gone, []); assert.equal(w.lit.at(-1), '再试'); assert.equal(w.W.busy, false)
})
test('等着的时候换了票：不走了', async (t) => {
  const w = wallet(t, { reduced: true }); w.W.go('/play', () => {}); await w.go(500); w.page.data.currentSwiperTicket = 1; w.P.give.play(true); await w.go(1000)
  assert.deepEqual(w.gone, []); assert.equal(w.W.busy, false); assert.equal(w.lit.at(-1), '落')
})
test('票夹那半用的图包住了故事页那半的：前半备好，后半的图就都在手机里', () => {
  const run = require(path.join(E, 'run.js'))
  Object.keys(run.KITS).forEach((k) => { const K = run.kit(k); if (K.FILES) K.MAPS.back.forEach((n) => assert.ok(K.MAPS.front.includes(n), k + n)) })
})
test('报名页的活动包只在正向动画启动后异步取，不参与进场就绪条件', () => {
  const src = read('subpackagePass/enter/wallet.js')
  const act = src.slice(src.indexOf('function act(o)'), src.indexOf('function leave('))
  assert.match(act, /game = R\.play[\s\S]*if \(o\.url\)[\s\S]*wx\.loadSubpackage\(\{ name: 'subpackageActivity'/)
  assert.ok(act.includes("require.async('../../pages/activity/utils/sum-roll.js')"))
  assert.ok(fs.existsSync(path.join(X, 'pages/activity/utils/sum-roll.js')))
})
test('没有掷骰票的人进票夹，不多下一个字节：进场的分包不写死在预下载里，看到有掷骰的票才取', () => {
  assert.deepEqual(JSON.parse(read('app.json')).preloadRule['subpackageMember/signup/index'].packages, ['subpackagePlaykit'])
  assert.match(read('subpackageMember/signup/index.js'), /if \(!t \|\| !t\.wEnter \|\| this\.data\.reduced/)
})
test('票飞起来要的那一小块在票的分包里：不等骰子那个大分包', () => {
  const s = read('subpackagePass/enter/stuff.js'); assert.deepEqual((s.match(/require\.async\('[^']+'/g) || []), ["require.async('../../pages/playrun/components/scene-pic/scene.js'"])
  for (const m of s.matchAll(/require\('(\.\.\/run\/[^']+)'\)/g)) assert.ok(fs.existsSync(path.join(E, m[1])), m[1])
})
test('先跑好的那份单子，和故事页开头 require 的一份不差', () => {
  const src = read('pages/play/index.js'), dir = path.join(X, 'pages/play'), of = (code, d) => [...new Set([...code.matchAll(/\brequire\('([^']+)'\)/g)].map((m) => path.join(d, m[1])))]
  assert.deepEqual(of(read('pages/play/utils/warm.js'), path.join(dir, 'utils')), of(src.slice(0, src.indexOf('\nPage(')), dir))
})
test('先跑代码：切开跑，中间让一帧；一份抛错不挡后面；跑过的不再跑', async () => {
  let rests = 0; const seen = [], slow = (n) => () => { const t = Date.now(); while (Date.now() - t < 9); seen.push(n) }
  const { ahead } = packs({ warm: [slow(1), () => { throw new Error('坏了') }, slow(2), slow(3)] })
  await ahead.warm(async () => { rests += 1 }); await ahead.warm(async () => { rests += 1 })
  assert.deepEqual(seen, [1, 2, 3]); assert.ok(rests >= 2)
  const o = { warm: null }, p = packs(o); await p.ahead.warm(async () => {}); o.warm = [() => seen.push(4)]; await p.ahead.warm(async () => {}); assert.equal(seen[3], 4, '分包没到那次不算跑过')
})
test('换页以前先把 Skyline 叫起来，一趟只叫一次；离开过票夹再回来重新叫', async (t) => {
  const w = wallet(t, { reduced: true }); let n = 0; global.wx.preloadSkylineView = () => { n += 1 }
  w.W.go('/play', () => {}); w.P.give.play(true); await w.go(1000); assert.equal(n, 1); w.page._hidden = true; w.W.off(); w.page._hidden = false; w.W.go('/play', () => {}); await w.go(1000); assert.equal(n, 2)
})
test('故事页一开先盖上交接那张图，再做别的；垫底的颜色从上到下八段，不是一片黑', async (t) => {
  const js = read('pages/play/index.js'), at = js.indexOf('\n  onLoad(options) {'), load = js.slice(at, js.indexOf('this._packSkyInit();', at))
  assert.ok(at >= 0 && js.indexOf('this._packSkyInit();', at) > at)
  assert.match(load, /playBoot\.boot\(this\); this\._skyBoot\(\); if \(this\._enterNote\(\)\) this\._enterStart\(\);/)
  const app = { globalData: {} }, w = wallet(t, { reduced: true }); global.getApp = () => app
  const c = { width: 1, height: 8, getContext: () => ({ drawImage() {}, getImageData: () => ({ data: Uint8Array.from({ length: 32 }, (_, i) => 40 + i) }) }) }; global.wx.createOffscreenCanvas = () => c
  w.W.go('/play', () => {}); w.P.give.play(true); await w.go(1000)
  assert.equal(app.globalData.enter.tint.match(/rgb\(/g).length, 8); assert.match(app.globalData.enter.tint, /^linear-gradient\(180deg,rgb\(40,41,42\) 6\.25%/)
})
test('前半等故事页：慢慢停在 STAY，画面自己接着动；放行了从停着的地方接着走，到头不超过交接', () => {
  const run = require(path.join(E, 'run.js'))
  Object.keys(run.KITS).forEach((k) => {
    run.resetGrade(); const K = run.kit(k), q = [], at = []; let n = 0, ok = false, end = ''
    assert.ok(K.STAY > 1000 && K.STAY < K.HAND, k)
    run.play({ kit: K, half: { draw: (t, now, idle) => at.push([t, idle, n]), off() {} }, side: 'front', raf: (f) => q.push(f), now: () => n, ready: () => ok, onEnd: (h) => { end = h } })
    while (q.length && n < 20000) { n += 16; if (n > 9000) ok = true; q.shift()() }
    assert.equal(end, 'turn', k); assert.ok(at.every((a, i) => !i || a[0] >= at[i - 1][0] && a[1] >= at[i - 1][1]), k + ' 不倒着走')
    const held = at.filter((a) => a[2] > 5000 && a[2] < 9000); assert.ok(held.every((a) => a[0] <= K.STAY && a[0] > K.STAY - 60), k + ' 停在那儿'); assert.ok(held.at(-1)[1] - held[0][1] > 3500, k + ' 钟接着走')
    assert.equal(at.at(-1)[0], K.HAND); assert.ok(n - 9000 < K.HAND - K.STAY + 500, k + ' 放行以后不拖')
  })
})
test('票夹还没打开就先取：骰子的分包、这一套的图、故事页的分包，按这个先后；哪一套和票夹页认的一样', async () => {
  const seen = [], req = (p) => (/stuff/.test(p) ? { early: (o) => seen.push('图' + o.style), palOf: () => 'default' } : /pet-choice/.test(p) ? { current: () => 'peng' } : { kit: () => ({}) }), m = { exports: {} }
  req.async = (p) => { seen.push(/playrun/.test(p) ? 'run' : 'play'); return Promise.resolve({}) }
  new Function('module', 'exports', 'require', fs.readFileSync(path.join(E, 'ahead.js'), 'utf8'))(m, m.exports, req)
  const pending = m.exports.fetch('{"style":"paper"}')
  assert.deepEqual(seen, ['图PAPER', 'run', 'play'], '同一轮就发出，不等骰子回话')
  await pending
  const js = read('subpackageMember/signup/index.js'), at = js.indexOf('function lookStyle(json)'), look = new Function(js.slice(at, js.indexOf('\n}', at) + 2) + ';return lookStyle')()
  ;['{"style":"cyber"}', '{"style":"旧的"}', '', '坏的', 'null'].forEach((j) => assert.equal(m.exports.lookOf(j), look(j), j))
})
test('玩家在等的时候：攒够 12 毫秒或六块才让一帧；没在等，每一小块都让', async () => {
  const run = require(path.join(E, 'run.js')); let n = 0, frames = 0, wait = true
  const { rest, off } = run.createRest({ raf: (f) => { frames += 1; n += 16; setImmediate(f) }, hurry: () => wait, now: () => n })
  for (let i = 0; i < 30; i += 1) { n += 1; await rest() }
  assert.ok(frames >= 2 && frames <= 5, String(frames)); wait = false; frames = 0; for (let i = 0; i < 5; i += 1) await rest(); assert.equal(frames, 5)
  wait = true; off(); await assert.rejects(rest(), /enter-off/)
})
