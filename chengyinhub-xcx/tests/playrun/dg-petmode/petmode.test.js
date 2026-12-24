'use strict'
/* 宠物模式这一屏的六条（pet-brief/guide/petmode.md）。真组件装进假的小程序里走；排版那条放进无头浏览器量，没有 playwright 就跳过那一条。 */
const test = require('node:test'), A = require('node:assert/strict'), fs = require('fs'), path = require('path'), { XCX, open } = require('../fast/lib.js'), { createEnv } = require('../pet/lib/host.js')
const C = path.join(XCX, 'pages/playrun/components'), M = path.join(C, 'run-pet-mode'), read = (f) => fs.readFileSync(path.join(C, f), 'utf8'), DIR = 'pages/playrun/components/run-pet-mode/index'
const Q = require(path.join(M, 'asks.js')), W = require(path.join(M, 'lines.js')), B = require(path.join(M, 'ball.js')), space = require(path.join(C, 'run-pet/space.js')), LENS = require(path.join(C, 'run-ground/lens.js')), L = require(path.join(M, 'leg.js'))
const PETS = ['peng', 'douya', 'gudu', 'mashu', 'mian'], SIZES = [[320, 568], [360, 780], [390, 844], [390, 867], [407, 883], [430, 932]]
const CTX = { 路上: { m: 200, thing: '留声机', verb: '一起摇' }, 到站: { m: 0, arrived: true, thing: '留声机', verb: '一起摇', voice: 'on' }, 没有下一站: { m: null, thing: '' }, 走完: { m: null, thing: '', end: true } }
const down = (x, cls, p) => { x.i.fire(x.node(cls), 'touchstart', p); x.i.fire(x.node(cls), 'touchend', p) }
const at = (x) => LENS.toLand(x.s.view(), x.s.tell('at'))

/** 每一种排法：每个宽、标准和最大字、一句句问下去 */
function each(f) {
  for (const w of [320, 360, 390, 407, 430]) for (const big of [1, 1.3]) for (const [n, c] of Object.entries(CTX)) {
    const px = Math.round(140 * big) / 10, asked = {}, list = () => W.asks(c).sort((a, b) => (asked[a.id] || 0) - (asked[b.id] || 0)), rows = c.end ? 1 : 2, seen = new Set(); let jump = 0, R = Q.pack(list(), { w: w - 32, px, rows })
    for (let i = 0; i <= W.asks(c).length; i++) { f({ w, px, n, rows, R, first: !i }); R.flat().forEach((q) => seen.add(q.id)); const out = (R.flat().find((q) => !asked[q.id]) || R[0][0]).id, was = R.flat(); asked[out] = (asked[out] || 0) + 1; R = Q.pack(list(), { w: w - 32, px, rows, old: R, out, n: asked }); const gone = was.filter((q) => !R.flat().some((z) => z.id === q.id)); if (gone.length > 1) jump += 1 }
    A.ok(jump <= 2, w + ' ' + n + ' 整个重排了 ' + jump + ' 次')
    A.equal(seen.size, W.asks(c).length, w + ' ' + n + ' 有轮不到的')
  }
}
test('问话：最多两行，每行都放得下，没有重的，每一句都轮得到；不横滑', () => {
  each(({ w, px, n, rows, R }) => { A.ok(R.length <= rows && R.length); const ids = R.flat().map((q) => q.id); A.equal(new Set(ids).size, ids.length); R.forEach((r) => A.ok(r.reduce((s, q) => s + Q.wide(q, px) + Q.GAP, -Q.GAP) <= w - 32, [w, px, n, r.map((q) => q.q)].join())) })
  const wx = read('run-pet-mode/index.wxml'); A.doesNotMatch(wx, /rm__asks[^>]*scroll|<scroll-view[^>]*rm__asks/)
})
test('问话：浏览器里量，字都在自己框里，框都在屏幕里；底下那几行有多高和宠物站的地方对得上', async (t) => {
  let pw; try { pw = require('playwright') } catch (e) { return t.skip('没有 playwright') }
  const html = [], css = read('run-pet-mode/index.wxss').replace(/env\(safe-area-inset-bottom\)/g, '0px'), chips = (R, px) => `<view class="rm__asks">${R.map((r, i) => `<view class="rm__row is-${i}">${r.map((q) => `<view class="rm__ask" style="font-size:${px}px">${q.q}</view>`).join('')}</view>`).join('')}</view>`, tray = '<view class="rm__tray"></view>'
  each(({ w, px, n, R, first }) => { const stop = n === '到站'; html.push(`<view class="phone rm rm--paper is-${stop ? 'arrive' : 'road'}" data-n="${[w, px, n]}" data-two="${first && R.length === 2 ? (stop ? 'arrive' : 'free') : ''}" style="width:${w}px"><view class="rm__foot">${stop ? chips(R, px) + tray + '<view class="rm__btn is-go">回到故事</view>' : tray + chips(R, px)}</view></view>`) })
  const b = await pw.chromium.launch(); try {
    const p = await b.newPage(); await p.setContent(`<style>view{display:block;box-sizing:content-box}${css}.phone{position:relative!important;right:auto!important;height:400px}</style>${html.join('')}`)
    const r = await p.evaluate(() => { const bad = [], tall = {}; let n = 0; document.querySelectorAll('.phone').forEach((f) => { const F = f.getBoundingClientRect(); if (f.dataset.two) (tall[f.dataset.two] = tall[f.dataset.two] || new Set()).add(f.querySelector('.rm__foot').getBoundingClientRect().height); f.querySelectorAll('.rm__ask').forEach((e) => { n++; const g = document.createRange(); g.selectNodeContents(e); const a = g.getBoundingClientRect(), c = e.getBoundingClientRect(); if (a.left < c.left + 6 || a.right > c.right - 6 || c.left < F.left + 15.5 || c.right > F.right - 15.5) bad.push(f.dataset.n + ' ' + e.textContent) }) }); return { n, bad, tall: Object.fromEntries(Object.entries(tall).map(([k, v]) => [k, [...v]])) } })
    A.ok(r.n > 500); A.deepEqual(r.bad, []); A.deepEqual(r.tall, { free: [188], arrive: [230] })
  } finally { await b.close() }
})
test('路上、到站：脚站在问话和托盘上面，地平线不跳；东西的脚也不压在底下', () => {
  for (const [w, h] of SIZES) { const safe = h >= 700 ? 34 : 0, a = space.view('free', w, h), b = space.view('arrive', w, h); A.equal(a.hor === b.hor || h < 600, true)
    A.ok(space.toScreen(a, { x: 0, near: .99 }).y <= h - safe - 188 + 6 + .01, '路上 ' + h); A.ok(space.toScreen(b, { x: 0, near: 1.02 }).y <= h - safe - 230 - 6, '到站 ' + h) }
})
test('到站：问话在上面一行，下面一行只有球、饼干、手里的东西；字最大也一样', async () => {
  for (const [w, h] of SIZES) for (const px of [16, 23]) { const x = await stop({ w, h }, px), ids = []; x.i.find((n) => { const c = String(n.at.class || ''); if (/^rm__(asks|tray|btn)/.test(c)) ids.push(c.split(' ')[0]); return false }); A.deepEqual(ids, ['rm__asks', 'rm__tray', 'rm__btn']); A.equal(x.s.data.askPx, px > 16 ? 18.2 : 14); A.ok(x.s.data.asks.length === 2); A.deepEqual(x.e.errors, []) }
})
async function stop(size, font, look, pet) {
  const e = createEnv({ root: XCX, step: 1, size }); const i = e.make(DIR, { show: true, look: look || 'paper', run: { pet: pet || 'peng', gifts: [], deeds: [] }, data: { leg: { thing: 'gramo', part: 'crank', play: 'turn', stop: 1, m: 0, m0: 300, arrived: true, got: true, carry: 'card' }, anchor: 1, art: { base: 'x' } } }), x = { e, i, s: i.self }
  if (font) { x.s.size = ((f) => function () { return { ...f.call(this), big: Math.min(1.3, font / 16) } })(x.s.size); i.props({ show: false }); await e.clock.wait(50); i.props({ show: true }) }
  x.node = (c) => i.find((n) => String(n.at.class || '').split(/\s+/).includes(c))[0]; x.wait = (ms) => e.clock.wait(ms); await x.wait(5200); return x
}
test('球和饼干是图，每种地面自己的那一张；没有靠渐变画的', async () => {
  const css = read('run-pet-mode/index.wxss'); css.split('\n').filter((l) => /rm__(ball|cookie|solid)/.test(l)).forEach((l) => A.doesNotMatch(l, /gradient/))
  for (const look of ['stardust', 'paper', 'survival', 'cyber']) { const x = await stop({ w: 390, h: 844 }, 0, look), src = x.i.find((n) => n.at.class === 'rm__toyimg').map((n) => n.at.src); A.equal(src.length, 2); A.match(src[0], new RegExp('x-ball-' + look)); A.match(src[1], /x-cookie/) }
})
test('点饼干就吃：阿蓬在远处追球、手里举着东西、正在刨，3 都变 2；球回托盘，站着吃完，刨到一半的吃完接着刨', async () => {
  const P = { x: 104, y: 640 }
  { const x = await open(null, { road: 1 }); down(x, 'rm__ball', { x: 42, y: 640 }); await x.wait(900); A.ok(x.s.data.ballOut); const far = at(x).d; A.ok(far > LENS.toLand(x.s.view(), { x: 0, near: .99 }).d + 2, '还没跑远'); down(x, 'rm__ck', P); A.equal(x.s.data.snack, 2); A.equal(x.s.data.ballOut, false); await x.wait(50); const d0 = at(x).d, ate = []; for (let i = 0; i < 9; i++) { await x.wait(100); ate.push(Math.abs(at(x).d - d0)) } A.ok(Math.max(...ate) < .3, '边走边吃 ' + ate); await x.wait(5000); A.ok(x.s.near(), '没回家'); A.deepEqual(x.e.errors, []) }
  { const x = await open('strike', { road: 1, wait: 1200 }); x.i.props({ data: { leg: { ...x.s.data.data.leg, m: 100 }, anchor: 1, art: { base: 'x' } } }); for (let i = 0; i < 400 && !x.s.digging; i++) await x.wait(16); A.ok(x.s.digging); await x.wait(300); down(x, 'rm__ck', P); A.equal(x.s.data.snack, 2); for (let i = 0; i < 700 && !x.s.data.held; i++) await x.wait(16); A.ok(x.s.data.held, '吃完没接着刨'); await x.wait(600); down(x, 'rm__ck', P); A.equal(x.s.data.snack, 1); A.equal(x.s.data.held, null); A.equal(x.i.events.filter((q) => q.n === 'act' && q.d.type === 'pet.take').length, 1); A.deepEqual(x.e.errors, []) }
})
test('到站扔球：怎么甩都停在它站的那一侧、东西前面，一路不出屏幕，叼回来也在前面', async () => {
  for (const [w, h] of [[320, 568], [390, 844]]) for (const look of ['paper', 'stardust']) for (const [vx, vy] of [[0, 1.1], [1.4, 2.6], [-1.4, .5]]) {
    const x = await stop({ w, h }, 0, look), deep = x.s.pr.d, c = x.s.cam(); x.s.throwBall(vx, vy); A.ok(x.s.data.ballOut); let n = 0
    for (; n < 900 && x.s.data.ballOut; n++) { const b = x.s.bp; if (b && !b.hold) { A.ok(b.d < deep - 2, `滚到后面 ${b.d}`); const X = c.w / 2 + b.x * c.f / b.d; A.ok(X > 0 && X < w * .52, `${w} 出了那一侧 ${X}`) } A.ok(at(x).d < deep - 1, '它跑到后面 ' + at(x).d); await x.wait(16) }
    A.ok(n < 900, '没叼回来'); A.deepEqual(x.e.errors, [])
  }
})
test('捡到东西只出一张提示：组件自己那张，有图有字；页面不再放第二份', async () => {
  const P = path.join(XCX, 'pages/play'), all = ['dice-top.wxml', 'utils/dice-pet.js', 'utils/dice-run.js'].map((f) => fs.readFileSync(path.join(P, f), 'utf8')).join('\n'); A.doesNotMatch(all, /dice\.got|put\(\{ got|got: null/); A.doesNotMatch(all, /reward="\{\{dice/)
  const x = await open('strike', { road: 1 }); x.i.props({ data: { leg: { ...x.s.data.data.leg, m: 100 }, anchor: 1, art: { base: 'x' } } }); for (let i = 0; i < 700 && !x.s.data.held; i++) await x.wait(16); await x.wait(700); x.s.tapHeld(); await x.wait(100); A.equal(x.i.find((n) => /rm__gain/.test(n.at.class || '')).length, 1); A.match(x.i.text(), /获得 指针/)
})
test('气泡：最高只到「故事 / 它」那一排下面；它跳的时候气泡一动不动，也不盖它的脸', async () => {
  for (const [w, h] of SIZES) for (const pet of PETS) for (const top of [93, 161]) {
    const x = await stop({ w, h }, 0, 'paper', pet); x.s.setData({ top }); await x.wait(50); x.s.ask({ currentTarget: { dataset: { id: 'spin' } } }); let seen = 0, first = null, cover = 0
    for (let i = 0; i < 180; i++) { await x.wait(16); const g = x.s.selectComponent('#pet'), d = g.data; if (d.line !== '看好了！') continue; seen++; const m = /left:(-?\d+)px;bottom:(-?\d+)px;min-width:(\d+)px;min-height:(\d+)px/.exec(d.say).slice(1).map(Number); m[1] = h - m[1] - m[3]; /* 从底边往上长 */ const b = g.box(); first = first || m; A.deepEqual(m, first, `${w} ${pet} 气泡跟着跳`); A.ok(m[1] >= top + 52, `${w} ${pet} 压到切换那一排 ${m[1]}`); A.ok(m[0] >= 0 && m[0] + m[2] <= w)
      const face = [b.x - b.h * .2, b.top + b.h * .12, b.x + b.h * .2, b.top + b.h * .45]; if (m[0] < face[2] && m[0] + m[2] > face[0] && m[1] < face[3] && m[1] + m[3] > face[1]) cover++ }
    A.ok(seen > 60); A.ok(cover * 16 <= 160, `${w}×${h} ${pet} top ${top} 盖住脸 ${cover * 16} 毫秒`); A.deepEqual(x.e.errors, [])
  }
})
test('run-hp：三样图形胀到最大（扣到只剩 1 又正好在跳），离右边的字至少 6；字不跟着动', () => {
  const css = read('run-hp/index.wxss'), num = (re) => +re.exec(css)[1], { SHAPE } = require(path.join(C, 'run-points/engine/glyph.js')), { BOX, LONG } = require(path.join(C, 'run-points/engine/solid.js')), S = require(path.join(C, 'run-hp/size.js'))
  const text = num(/\.hp__box \{[^}]*width: (\d+)px/), left = num(/\.hp__at \{[^}]*left: (-?\d+)px/), ox = num(/\.hp__at \{[^}]*transform-origin: (\d+)px/), peak = (n) => Math.max(...[...new RegExp(`@keyframes hp-${n} (.*)`).exec(css)[1].matchAll(/scale\(([\d.]+)\)/g)].map((m) => +m[1])), beat = Math.max(peak('beat'), peak('last')), at = Math.max(peak('lose'), peak('gain'))
  A.equal(text, S.TEXT); for (const [k, q] of Object.entries(SHAPE)) for (const s of [.59, at]) { const x = Math.max(...q.d.flatMap((p) => p.slice(1).filter((_, i) => i % 2 === 0))), r = 35 + (x - q.x) * (LONG / q.s) * 70 / BOX * beat, edge = left + ox + (r - ox) * s; A.ok(text - edge >= 6, `${k} ${s} 只剩 ${(text - edge).toFixed(1)}`) }
  A.doesNotMatch(css, /\.hp__(k|n|m|one)[^{]*\{[^}]*transition|\.hp__k \{[^}]*animation/)
})
