'use strict'
// L2-001、002、008、009、010、011：每条一条（或几条）。没有掷骰的主题一处不变，单独一条。
const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const X = path.join(__dirname, '../../..'), read = (f) => fs.readFileSync(path.join(X, f), 'utf8')
const { createLook } = require(path.join(X, 'pages/playrun/story/look.js')), B = require(path.join(X, 'pages/play/utils/dice-bar.js')), shadeOf = (ink, top) => { const m = B.depth(ink, top); return m.a ? B.gradient(m) : '' }, V = require(path.join(X, 'pages/playrun/components/story-veil/model.js')), F = require(path.join(X, 'pages/play/utils/page-fall.js'))
const { createHost } = require(path.join(X, 'pages/playrun/story/host.js'))
const { open, sleep } = require('../story-page/kit.js')
const W = (() => { const module = { exports: {} }; new Function('module', 'Date', read('pages/play/utils/page-fall.wxs'))(module, Date); return module.exports })()

const real = { setTimeout, clearTimeout }
/** 一张假页面和一个假钟 */
function rig(t, look, o = {}) {
  let now = 0; const bells = [], log = []
  global.setTimeout = (fn, ms) => { const b = { at: now + (ms || 0), fn }; bells.push(b); return b }; global.clearTimeout = (b) => { const i = bells.indexOf(b); if (i >= 0) bells.splice(i, 1) }
  t.after(() => Object.assign(global, real))
  const go = (ms) => { const end = now + ms; for (;;) { const b = bells.filter((x) => x.at <= end).sort((a, c) => a.at - c.at)[0]; if (!b) break; now = b.at; bells.splice(bells.indexOf(b), 1); b.fn() } now = end }
  const ground = { ripple: (q) => log.push(['ripple', now, q]) }
  const box = (top, height, width = 40) => ({ top, height, width, bottom: top + height })
  const rects = Object.assign({ '.chfull': box(0, 844, 390), '.fx-story__compass': box(100, 62), '.theme-story-hud': box(102, 30), '.fx-story__acts': box(98, 44) }, o.rects)
  const q = (map) => () => { const got = []; const s = { select: (sel) => { got.push(map[sel] || null); return s }, boundingClientRect: () => s, exec: (cb) => cb(got) }; return s }
  const pet = { createSelectorQuery: q({ '.rp__hit': box(o.pet || 720, 90), '.rp__fold': box((o.pet || 720) - 22, 26) }) }
  global.wx = Object.assign({}, global.wx, { createVideoContext: (id) => ({ play: () => log.push(['play', id]), pause: () => log.push(['pause', id]) }) })
  const page = {
    data: Object.assign({ chapterFull: true, reducedMotion: false, lookCityVideo: 'a.mp4', dice: { on: true, look, scene: 'story' }, walkPill: { voice: true }, themeBgmOn: true, playKit: {}, worldBg: '' }, o.data),
    _look: null, createSelectorQuery: q(rects), measureChapter: () => log.push(['measure', now]), onDiceFeel: (e) => log.push(['feel', now, e.detail.name]),
    _diceSet(p) { Object.assign(this.data.dice, p) },
    selectComponent: () => ({ selectComponent: (s) => (s === '#pet' ? pet : { selectComponent: () => ground }) }),
  }
  return { page, log, go, look: createLook({ world: {}, page }), of: (k) => log.filter((x) => x[0] === k) }
}

test('底下留多少只看宠物落在屏底时的高：坐到章名旁边也不垫出一整屏空白', (t) => {
  const foot = (pet) => { const a = rig(t, 'paper', { pet }); a.look.view(); a.go(3500); return a.page.data.dice.edge.bottom }
  assert.equal(foot(720), 149); for (const top of [140, 260, 480]) assert.equal(foot(top), 141, '宠物在 ' + top)
})

test('001 末世：倒到 58% 落地，两圈水纹、震一下；减弱动态、别的主题没有；中途立起来就不落地', (t) => {
  const a = rig(t, 'survival'); a.look.fall('down#1'); a.go(324); assert.equal(a.of('ripple').length, 0)
  a.go(2); assert.deepEqual(a.of('ripple').map((x) => x[2].v), [1, 0.6]); assert.deepEqual(a.of('feel').map((x) => x[2]), ['press'])
  for (const [look, o] of [['survival', { data: { reducedMotion: true } }], ['paper', {}], ['stardust', {}], ['cyber', {}]]) { const b = rig(t, look, o); b.look.fall('down#1'); b.go(900); assert.equal(b.of('ripple').length + b.of('feel').length, 0, look) }
  const c = rig(t, 'survival'); c.look.fall('down#1'); c.go(100); c.look.fall('up#2'); c.go(900); assert.equal(c.of('ripple').length, 0)
  const d = rig(t, 'survival'); d.look.fall('down#1'); d.look.free(); d.go(900); assert.equal(d.of('ripple').length, 0, '离开页面')
})

test('001 Skyline 盖上去的，和 WebView 抠出来的边同一个地方：末世的波浪、城市的十一条', () => {
  for (let p = 0.35; p < 0.95; p += 0.05) {
    const clip = W.style('survival', p, 844, 249, 603)['clip-path'].match(/[\d.]+% [\d.]+%/g).slice(0, 41).map((s) => parseFloat(s.split(' ')[1]) / 100)
    clip.forEach((y, i) => { const w = 0.5 + 0.3 * Math.sin(i / 40 * 9.4 + 0.6) + 0.2 * Math.sin(i / 40 * 20 + 2), mine = Math.min(1, Math.max(0, V.melt(p) - w * 0.6)); assert.ok(Math.abs(mine - y) < 0.0015, p + ' ' + i) })
    const bars = W.style('cyber', p, 844, 249, 603)['mask-image'].match(/#000 [\d.]+%,#000 [\d.]+%/g).map((s) => s.match(/[\d.]+(?=%)/g).map(Number))
    assert.equal(bars.length, V.BARS)
    bars.forEach(([a, b], i) => assert.ok(Math.abs((1 - V.slat(p, i)) / 11 * 100 - (b - a)) < 0.11, p + ' 第 ' + i + ' 条'))
  }
  assert.equal(V.slat(0, 3), 0); assert.equal(V.melt(0.2), 0)
  const js = read('pages/playrun/components/story-veil/index.js'); assert.match(js, new RegExp('DOWN = ' + F.DOWN + ', UP = ' + F.UP))
})

test('002 新的一页：标题先到，280 毫秒以后正文才写；减弱动态不等', (t) => {
  const a = rig(t, 'paper'); a.look.rise(); assert.equal(a.page._dicePageLate, true); assert.equal(a.page.data.dice.rise, true)
  a.go(279); assert.equal(a.of('measure').length, 0); a.go(2); assert.equal(a.page._dicePageLate, false); assert.equal(a.of('measure').length, 1)
  a.go(2600); assert.equal(a.page.data.dice.rise, false)
  const b = rig(t, 'paper', { data: { reducedMotion: true } }); b.look.rise(); assert.ok(!b.page._dicePageLate)
  assert.equal(require(path.join(X, 'pages/playrun/story/look.js')).TITLE, F.TITLE)
  assert.match(read('pages/play/index.js'), /_settleStory\(\) \{\n {4}if \(this\._dicePageLate \|\|/)
})

test('002 哪几次算新的一页：讲结局；路上那一掷不算。开局排在第一章前面，那时还没有哪一页可倒，正文由章节门带出来。结局那章铺好了才立', () => {
  const log = [], base = { enabled: true, answers: [], road: {}, echo: [], ending: { replace: false, lines: [], version: 'plain' }, phase: 'STORY' }
  let stand = null
  const page = new Proxy({ paras: () => [], prior: () => [], who: () => null, ending: () => ({}), spot: () => undefined, chapterId: () => 1, rise: () => log.push('rise'), lay: () => log.push('lay'), tale: (o) => { log.push('tale'); stand = o.stand } }, { get: (o, k) => o[k] || (() => {}) })
  const h = createHost({ set: (p) => { if (p.fall) log.push(p.fall.split('#')[0]) }, page })
  h.run(base)
  const see = (scene, step) => { log.length = 0; h.view({ scene, step: step || '', kind: 'mid' }); return log.join(' ') }
  assert.equal(see('open'), ''); assert.equal(see('story'), 'lay')
  assert.equal(see('duel'), 'down'); assert.equal(see('story'), 'up', '路上那一掷立起来的是原来那一页')
  see('duel'); assert.equal(see('read', 'text'), 'tale', '结局还没拿到，先不立'); log.length = 0; stand(); assert.equal(log.join(' '), 'rise up')
  // 真的那一路中间还有收场那一下（12-24 真机：旧正文先立起来 0.6 秒）
  const g = createHost({ set: (p) => { if (p.fall) log.push(p.fall.split('#')[0]) }, page }), at = (scene, step, kind) => { log.length = 0; g.view({ scene, step, kind }); return log.join(' ') }
  g.run(base); at('open', ''); at('story', ''); at('duel', '', 'mid'); assert.equal(at('duel', 'leave', 'mid'), 'up', '路上那一掷照旧'); at('duel', '', 'end'); assert.equal(at('duel', 'leave', 'end'), 'up', '还没掷完就按了返回，回故事')
  at('duel', '', 'end'); g.run(Object.assign({}, base, { end: { final: true } })); assert.equal(at('duel', 'leave', 'end'), '', '最后一掷收场，旧的那一页不出来'); assert.equal(at('read', 'text', ''), 'tale'); assert.equal(g.wait(), true, '还在铺，点了不算'); log.length = 0; stand(); assert.equal(g.wait(), false); assert.equal(log.join(' '), 'rise up')
})

test('008 顶栏淡影：看不清才压，压到够为止，最多六成；掷完撤掉', (t) => {
  assert.equal(shadeOf([242, 242, 240], [10, 10, 10]), '', '黑底白字不压')
  const a = shadeOf([255, 242, 220], [78, 125, 188]); assert.match(a, /rgba\(0,0,0,0\.\d+\) 96px/); const k = +/0,0,0,(0\.\d+)/.exec(a)[1]; assert.ok(k > 0 && k < 0.6)
  assert.match(shadeOf([128, 128, 128], [128, 128, 128]), /0\.60\)/); assert.match(shadeOf([20, 32, 43], [60, 70, 80]), /255,255,255/, '深字往白压')
  const c = rig(t, 'survival'); c.look.fall('down#1'); assert.equal(c.look.top(), null, '底图还没画好，不给')
  assert.match(read('pages/play/index.wxml'), /<view wx:if="\{\{dice\.shade\}\}" class="dice-shade/)
})

test('008 顶栏淡影由顶栏那边画（utils/dice-bar.js），这里只交出头顶那一条的颜色；没画好就是 null', (t) => {
  const c = rig(t, 'survival'); c.look.fall('down#1'); assert.equal(c.look.top(), null); assert.ok(!('shade' in c.page.data.dice))
})

test('退出重进、骰子的包来得慢：开局那只钟的号还留着，正文照样显形；只有新一页刚立起来的那一小会儿不写', () => {
  const js = read('pages/play/index.js'), body = /\n  _settleStory\(\) \{\n([\s\S]*?)\n {4}const that = this;/.exec(js)[1]
  const run = (o) => { const p = Object.assign({ data: { chapterFull: true, chapStory: {} }, setData() {} }, o); new Function(body).call(p); return p._revealAt > 0 }
  assert.equal(run({ _diceLate: 7 }), true, '钟停了，号还在'); assert.equal(run({}), true)
  assert.equal(run({ _dicePageLate: true }), false); assert.equal(run({ _dicePageLate: false, _diceLate: 7 }), true)
})

test('009 翻页、掷骰时不打闪：故事页这一层现在没有会打闪的东西；烘的底图也是不打闪的那一帧', () => {
  const files = ['pages/play/index.js'].concat(fs.readdirSync(path.join(X, 'pages/play/utils')).filter((f) => f.endsWith('.js') && f !== 'proto-world.js').map((f) => 'pages/play/utils/' + f), ['pages/playrun/story/backdrop.js'])
  const calls = files.flatMap((f) => (read(f).match(/\b(?:world|protoWorld)\.draw\([^\n]*/g) || []).map((l) => [f, l]))
  assert.ok(calls.length >= 2)
  calls.forEach(([f, l]) => assert.match(l, /, true\)/, f + ' 逐帧画了会打闪的天：要照网页 stage.js:111，翻页和掷骰后 1.6 秒不打'))
  assert.ok(!files.some((f) => /_lookLightUp\(/.test(read(f).replace(/_lookLightUp\(flashAt\) \{/, ''))), '字也没有跟着亮')
})

test('010 城市：倒下去街景停住，立起来接着动；别的主题、没有循环片、减弱动态不碰', (t) => {
  const a = rig(t, 'cyber'); a.look.fall('down#1'); a.look.fall('down#1'); assert.deepEqual(a.log, [['pause', 'pw-cityv']]); a.look.fall('up#2'); assert.deepEqual(a.log[1], ['play', 'pw-cityv'])
  const b = rig(t, 'cyber'); b.look.fall('down#1'); b.look.fall(''); assert.equal(b.of('play').length, 1, '结尾掷完直接收起，也接着动')
  for (const [look, data] of [['paper', {}], ['cyber', { lookCityVideo: '' }], ['cyber', { reducedMotion: true }]]) { const c = rig(t, look, { data }); c.look.fall('down#1'); c.look.fall('up#2'); assert.equal(c.log.length, 0) }
})

test('011 两头现量：让出最低的控件和最高的控件，渐隐 34', (t) => {
  const a = rig(t, 'paper'); a.look.laid(); a.go(100); const e = a.page.data.dice.edge
  assert.equal(e.top, 165); assert.equal(e.bottom, 844 - 698 + 3);
  assert.match(read('pages/play/index.wxss'), /^\.chfull\.is-proto\.is-edge \.chfull__scroll \{/m, '前面不能带别的条件：不然只有那种情况才收边')
  // 样式里那条渐变和 page-edges.js 的 mask() 是同一条
  const css = /is-edge \.chfull__scroll \{ -webkit-mask-image: (.*?); mask-image/.exec(read('pages/play/index.wxss'))[1].replace(/var\(--rt\) \+ 34px/, '199px').replace(/var\(--rb\) - 34px/, '183px').replace(/var\(--rt\)/, '165px').replace(/var\(--rb\)/, '149px').replace('calc(199px)', '199px').replace(/, /g, ',')
  assert.ok(require(path.join(X, 'pages/playrun/story/page-edges.js')).mask(e).includes('mask-image:' + css), css)
  const c = rig(t, 'paper', { data: { dice: { on: true, look: 'paper', scene: 'duel' }, walkPill: {} } }); c.look.view(); c.go(100); assert.equal(c.page.data.dice.edge.bottom, 3)
  const d = rig(t, 'paper'); d.look.view(); d.look.free(); d.go(9000); assert.equal(d.page.data.dice.edge, undefined)
  const r = V.bands({ top: 165, bottom: 149 }, 844); assert.equal(r.length, 18); assert.deepEqual([r[0], r[17]], [{ y: 0, h: 165, o: 1 }, { y: 695, h: 149, o: 1 }]); assert.ok(r[1].o > 0.9 && r[8].o < 0.1 && r[9].o < 0.1 && r[16].o > 0.9)
  assert.equal(r[8].y + r[8].h, 199); assert.equal(r[9].y, 661)
})

test('没有掷骰的主题：不挂、不量、不写', async () => {
  const w = await open({ dice: false, look: { style: 'SURVIVAL', palette: 'DEFAULT' } })
  await w.enter(); await sleep(400)
  assert.equal(w.page.data.dice.on, false); assert.deepEqual(Object.keys(w.page.data.dice).filter((k) => !['on', 'look', 'pal', 'leads', 'cards', 'seat', 'maps', 'mini'].includes(k)), []); assert.ok(!w.page._diceLook); assert.ok(!w.page._dicePageLate); w.close()
  const x = read('pages/play/index.wxml'); ;['dice.shade}}', "dice.edge ? '--rt:'", 'sky && dice.ready', "dice.rise ? 'is-rise' : ''"].forEach((s) => assert.ok(x.includes(s), s))
})

test('011、001 Skyline 那两处：钉着的盖两头，倒下去让开；跟着倒的不画两头', () => {
  global.wx = global.wx || {}
  const { component } = require('../story-page/mount.js'), at = (p) => { const c = component(path.join(X, 'pages/playrun/components/story-veil/index'), {}); c.setData(Object.assign({ look: 'survival', pal: 'default', h: 844 }, p)); return c }
  const a = at({ edge: { top: 165, bottom: 149 }, img: 'x.jpg' }); assert.equal(a.data.bands.length, 18); assert.equal(a.data.wave, '')
  a.setData({ fall: 'down#1' }); assert.equal(a.data.down, true); a.setData({ fall: 'up#2' }); assert.equal(a.data.down, false)
  const b = at({ cover: true, color: 'rgb(1,2,3)' }); assert.equal(b.data.bands.length, 0); assert.match(b.data.wave, /rgb\(1%2C2%2C3\)/); assert.equal(b.data.tone, 'rgb(1,2,3)')
  const c = at({ cover: true, look: 'cyber' }); assert.equal(c.data.slats.length, 11); assert.equal(at({ cover: true, look: 'paper' }).data.wave, '')
})

test('正文放得开：第一次开局、退出重进、骰子的包来得慢、开了减弱动态，等完标题都能量行、显形', async () => {
  const free = async (w, why) => { await sleep(120); w.page._revealAt = 0; w.page._settleStory(); assert.ok(w.page._revealAt > 0, why + '：正文一直不显示') }
  const play = async (w, inside) => { if (!inside) await w.enter(); await w.tap('run-duel'); await w.until(() => w.run.start, '掷'); if (!w.run.start.final) await w.tap('run-duel', 1); await w.tap('run-duel'); await w.tap('run-open'); await w.tap('run-points'); await w.until(() => w.run.stat, '分'); await w.tap('run-points'); await w.until(() => w.scene === 'story', '正文') }
  const a = await open({ rolls: [15] }); await play(a); await free(a, '第一次开局'); a.close()
  const b = await open({ user: a.user, done: a.done }); await b.enter(); await b.until(() => b.scene === 'story', '正文'); await free(b, '退出重进'); b.close()
  let give; const c = await open({ rolls: [15], pack: new Promise((r) => { give = r }) }); await c.enter(); await sleep(300); assert.equal(c.page.data.chapterParas.length, 0, '骰子没到就先露了正文'); give(); await c.until(() => c.stage.c, '骰子到了'); await play(c, true); await free(c, '包来得慢'); c.close()
  const d = await open({ rolls: [15] }); d.page.setData({ reducedMotion: true }); await play(d); await free(d, '减弱动态'); d.close()
})

test('WebView 阿蓬、护照、弹球盖住正文时保留角宠的留白，首露前读点不被夹到页底', t => {
  const { pad } = require('../../../pages/playrun/story/page-edges.js')
  const rect = (top, bottom) => ({ top, bottom, height: bottom - top, width: 40 })
  // A333 可见区 904，正文高 2360，打开阿蓬后少了 108，读点从 1369 夹到 1348。
  const a = rig(t, 'survival', { rects: { '.chfull': rect(0, 904) }, data: { sky: false, walkPill: {} } })
  const d = a.page.data.dice
  let top = 1369, inset = 108, ready = true
  const pet = { createSelectorQuery() {
    return { select() { return this }, boundingClientRect() { return this },
      exec(cb) { cb([rect(824, 891), rect(904 - inset, 904 - inset + 26)]) } }
  } }
  a.page.selectComponent = () => ({ selectComponent: () => ready ? pet : null })
  function read(scene) {
    d.scene = scene
    a.look.view()
    a.go(100)
    const height = 2205 + pad(d.edge)
    top = Math.min(top, height - 904)
    return [height, top]
  }
  for (const scene of ['pet', 'book', 'ball']) {
    assert.deepEqual(read('story'), [2360, 1369])
    ready = false
    assert.deepEqual(read(scene), [2360, 1369], scene + ' 遮盖')
    assert.deepEqual(read('story'), [2360, 1369], scene + ' 角宠尚未挂载')
    ready = true
  }
  inset = 120
  assert.deepEqual(read('story'), [2372, 1369], '角宠重新量到后用新高度')
  a.page.data.sky = true
  assert.deepEqual(read('book'), [2252, 1348], 'Skyline 不改')
  a.look.free()
})
