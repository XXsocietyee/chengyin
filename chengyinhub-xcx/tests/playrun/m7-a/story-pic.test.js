'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const RT = require('./runtime.js')
const DIR = path.join(__dirname, '../../../pages/playrun/components/story-pic')
const M = require(path.join(DIR, 'model.js')), D = require(path.join(DIR, 'draw.js')), SKY = require(path.join(DIR, 'sky.js')), demo = require(path.join(DIR, 'demo.js'))
const wxsSrc = fs.readFileSync(path.join(DIR, 'reveal.wxs'), 'utf8')
const wxs = () => { const m = { exports: {} }; new Function('module', wxsSrc)(m); return m.exports }
let def; global.Component = (d) => { def = d }; global.wx = { getWindowInfo: () => ({ windowHeight: 800 }) }; require(path.join(DIR, 'index.js'))
const H = 800, FH = 260, Y0 = 1000, LOOKS = demo.looks
const pic = (o) => Object.assign({ id: 'c1-0', src: 'a.jpg', alt: '', seen: false, h: 0 }, o)

/** WebView:真 index.js + 真 reveal.wxs,数每扇窗、窗里每张图的 setStyle */
function web(props, o) {
  const w = wxs(), S = { top: 0, writes: 0, wins: 0, raf: [], anim: [], dead: false }
  const rect = () => ({ top: Y0 - S.top, height: FH })
  const root = { _s: {}, getState() { return this._s }, getBoundingClientRect: rect }
  const els = (s) => c.data.wins.map(() => ({ setStyle(o) { S.writes += 1; if (s === '.sp__w') { S.wins += 1; S.last = o.transform } } }))
  const owner = { selectAllComponents: (s) => (c.data.open ? [] : els(s)), requestAnimationFrame: (f) => S.raf.push(f), callMethod: (n) => c[n]() }
  let was
  const q = (get) => () => { const x = { select: () => x, fields: () => x, boundingClientRect: () => x, exec: (cb) => cb([get()]) }; return x }
  const c = RT.make(def, {
    render: () => { if (c.data.go !== was) { const ov = was; was = c.data.go; w.go(was, ov, owner, root) } },
    host: { createSelectorQuery: q(rect), createIntersectionObserver: () => ({ relativeToViewport() { return this }, observe: (s, cb) => { S.io = cb }, disconnect: () => { S.dead = true } }) },
  })
  S.host = { createSelectorQuery: q(() => ({ top: 0, height: H, scrollTop: S.top })), animate: (...a) => S.anim.push(a), clearAnimation: (s) => { S.cleared = s } }
  c.set(Object.assign({ data: pic() }, props)); c.attach()
  if (!o || o.link !== false) c.link({ host: S.host, scroll: '.st' })
  S.near = (v) => S.io({ intersectionRatio: v ? 1 : 0 })
  S.scroll = (t) => { S.top = t; const f = S.raf; S.raf = []; f.forEach((g) => g()) }
  return { c, S }
}
/** Skyline:真 index.js + 真 sky.js */
function skyline(props) {
  const W = RT.worklet(); global.wx.worklet = W
  const S = { writes: {}, last: {}, seq: 0, live: {} }
  const q = (get) => () => { const x = { select: () => x, fields: () => x, boundingClientRect: () => x, exec: (cb) => cb([get()]) }; return x }
  const top = W.shared(0)
  const c = RT.make(def, { renderer: 'skyline', host: {
    createSelectorQuery: q(() => ({ top: Y0 - top.value, height: FH })),
    createIntersectionObserver: () => { let up = null; return { relativeToViewport(m) { up = m.bottom < 0 ? m : null; return this }, observe: (s, cb) => { if (up) { S.up = cb; S.line = up.bottom } else S.io = cb }, disconnect() { if (up) S.up = null } } },
    applyAnimatedStyle: (sel, up, o, cb) => { const id = ++S.seq; S.live[id] = W.run(up, (s) => { S.writes[sel] = (S.writes[sel] || 0) + 1; S.last[sel] = s.transform }); if (cb) cb({ styleId: id }) },
    clearAnimatedStyle: (sel, ids) => ids.forEach((i) => { S.live[i](); delete S.live[i] }),
  } })
  c.set(Object.assign({ data: pic() }, props)); c.attach()
  S.host = { createSelectorQuery: q(() => ({ top: 0, height: H, scrollTop: top.value })) }
  S.link = () => c.link({ host: S.host, scroll: '.st', top })
  S.near = (v) => S.io({ intersectionRatio: v ? 1 : 0 })
  S.scroll = (t) => { top.value = t }
  S.cover = () => Object.keys(S.writes).filter((k) => k !== '.sp__im').reduce((n, k) => n + S.writes[k], 0)
  return { c, S }
}
const acts = (c, t) => c.log.events.filter((e) => e[0] === 'act' && e[1].type === t).length
const dones = (c) => c.log.events.filter((e) => e[0] === 'done').length
const num = (s) => +/translateY\((-?[\d.]+)px\)/.exec(s)[1]
const at = (r) => Y0 - r * H   // 框顶落在屏高 r 处的滚动位置

test('进度:84% 处开始、48% 处揭满,任意顺序喂都只增不减', () => {
  assert.equal(M.reveal(0.84 * H, H), 0); assert.ok(Math.abs(M.reveal(0.66 * H, H) - 0.5) < 1e-9); assert.equal(M.reveal(0.48 * H, H), 1); assert.equal(M.reveal(10, 0), 0)
  let p = 0
  for (let i = 0; i < 500; i += 1) { const n = M.step(p, ((i * 7919) % 1000) / 1000 * H * 1.5 + 200, H); assert.ok(n >= p); p = n }
})

test('三份式子逐点一致:model / WXS / worklet', () => {
  const w = wxs(), W = RT.worklet()
  for (let y = -300; y <= 1100; y += 13) {
    const p = M.reveal(y, H)
    assert.equal(w.reveal(y, H), p)
    const g = { top: W.shared(0), y0: W.shared(y), H: W.shared(H), h: W.shared(FH), p: W.shared(0), fin: W.shared(0) }
    const d = M.drift(y, FH, H)
    assert.ok(Math.abs(w.drift(y, FH, H) - d) < 1e-9)
    for (const [k, band] of [['soft', 0.35], ['flat', 0], ['melt', 0.6], ['slat', -1]]) for (let i = 0; i < (k === 'slat' ? 9 : 1); i += 1) {
      const t = M.shift(k, p, i, FH)
      assert.ok(Math.abs(w.slat(p, i) - M.slat(p, i)) < 1e-12); assert.ok(Math.abs(w.shift(k, p, i, FH) - t) < 1e-9)
      assert.ok(Math.abs(num(SKY.winUpdater(g, band, i, false, (f) => f, () => {})().transform) - t) < 0.006, k + ' 窗')
      assert.ok(Math.abs(num(SKY.winUpdater(g, band, i, true, (f) => f, () => {})().transform) - (d - t)) < 0.006, k + ' 图')
    }
    assert.equal(SKY.driftUpdater(g)().transform, 'translateY(' + d.toFixed(2) + 'px)')
  }
})

test('取景窗平移 = 原型遮罩:四种边每个高度的露出程度一样', () => {
  const cl = (v) => M.clamp(v, 0, 1)
  for (let p = 0; p <= 1.0001; p += 0.05) {
    for (let u = 0; u <= 1.0001; u += 0.05) {   // u = 离框底的高度;框高按 1 算
      const deep = (k) => 1 - u - M.shift(k, p, 0, 1)   // 这一点在窗里离窗顶多深
      assert.ok(Math.abs(cl(deep('soft') / 0.35) - (1 - cl((u - (p * 1.35 - 0.35)) / 0.35))) < 1e-6, '星尘')
      if (Math.abs(u - p) > 1e-6) assert.equal(deep('flat') > 0, u < p, '纸本')
    }
    for (let x = 0; x <= 1; x += 0.1) assert.ok(Math.abs(cl(1 - M.shift('melt', p, 0, 1) - 0.6 * D.wave(x)) - cl(p * 1.6 - D.wave(x) * 0.6)) < 1e-9, '末世')
    for (let i = 0; i < 9; i += 1) { const cell = FH / 9; assert.ok(Math.abs((cell + 1 - M.shift('slat', p, i, FH)) - cl(p * 1.8 - i / 9 * 0.8) * (cell + 1)) < 1e-9, '城市') }
  }
  for (let x = 0; x <= 1; x += 0.01) assert.ok(D.wave(x) >= 0 && D.wave(x) <= 1)
  assert.equal(M.BAND.flat, 0)
  assert.deepEqual(LOOKS.map(D.edge), ['soft', 'flat', 'melt', 'slat'])
})

for (const look of LOOKS) {
  test('WebView ' + look + ':只增不减;揭满后来回 200 次一次样式都不写,也不 setData', () => {
    const { c, S } = web({ look }); S.near(true)
    S.scroll(at(0.7)); const half = S.last, n = S.wins; assert.ok(n > 0)
    S.scroll(at(0.8)); S.scroll(at(0.75)); assert.equal(S.last, half); assert.equal(S.wins, n, '往回滑窗不写(窗里的图跟着底下那张慢慢挪)')
    const sd = c.log.setData; S.scroll(at(0.65)); S.scroll(at(0.6)); assert.equal(c.log.setData, sd, '揭的过程不 setData')
    c.onLoad(); S.scroll(at(0.4)); assert.equal(c.data.open, true)
    const w = S.writes, d = c.log.setData
    for (let i = 0; i < 200; i += 1) S.scroll(i % 2 ? at(1.2) : at(-0.2))
    assert.equal(S.writes, w); assert.equal(c.log.setData, d); assert.equal(S.raf.length, 0, '循环已停')
    S.near(false); S.near(true); S.scroll(at(0.9)); assert.equal(S.writes, w); assert.equal(c.data.open, true)
    assert.equal(acts(c, 'pic-seen'), 1); assert.equal(dones(c), 1)
  })
  test('Skyline ' + look + ':只增不减;揭满后来回 200 次窗一次都不写,也不 setData', () => {
    const { c, S } = skyline({ look }); S.link(); S.near(true)
    const sel = '.sp__w--0'
    S.scroll(at(0.7)); const half = S.last[sel]
    S.scroll(at(0.8)); assert.equal(S.last[sel], half)
    c.onLoad(); S.scroll(at(0.4)); assert.equal(c.data.open, true)
    const w = S.cover(), d = c.log.setData
    for (let i = 0; i < 200; i += 1) S.scroll(i % 2 ? at(1.2) : at(-0.2))
    assert.equal(S.cover(), w); assert.equal(c.log.setData, d); assert.equal(Object.keys(S.live).length, 1, '只剩图的位移')
    assert.equal(acts(c, 'pic-seen'), 1); assert.equal(dones(c), 1)
  })
}

test('图卸了再装:不重盖、不重报;框高不变', () => {
  for (const mk of [web, skyline]) {
    const { c, S } = mk(); if (S.link) S.link(); S.near(true); c.onLoad(); S.scroll(at(0.3))
    const box = c.data.box
    c.set({ data: pic({ src: '' }) }); assert.equal(c.data.src, ''); assert.equal(c.data.open, true); assert.equal(c.data.box, box)
    S.near(false); S.near(true)
    c.set({ data: pic() }); c.onLoad(); assert.equal(c.data.open, true); assert.equal(acts(c, 'pic-seen'), 1)
  }
})
test('揭到一半卸图 / 离屏 / 换外观,回来接着原来的进度', () => {
  const { c, S } = web(); S.near(true); S.scroll(at(0.6)); const half = S.last
  c.set({ data: pic({ src: '' }) }); S.near(false); S.scroll(at(2)); S.near(true); S.scroll(at(0.8)); assert.equal(S.last, half)
  const k = skyline(); k.S.link(); k.S.near(true); k.S.scroll(at(0.6)); const h2 = k.S.last['.sp__w--0']
  k.S.scroll(at(0.8)); k.c.set({ look: 'paper' }); const p = (t, band) => (1 - num(t) / FH) / (1 + band)   // 边宽不一样,比的是进度
  assert.ok(Math.abs(p(k.S.last['.sp__w--0'], 0) - p(h2, 0.35)) < 1e-3); assert.ok(p(h2, 0.35) > 0.5)
})
test('看过的:一进来就是揭开的,不接驱动、不再报', () => {
  const { c, S } = web({ data: pic({ seen: true }) }); S.near(true); c.onLoad(); S.scroll(at(0.6))
  assert.equal(c.data.open, true); assert.equal(S.writes, 0); assert.equal(c.log.events.length, 0)
})
test('图没到就揭满:等图到了才报看过', () => {
  const { c, S } = web(); S.near(true); S.scroll(at(0.3)); assert.equal(acts(c, 'pic-seen'), 0); c.onLoad(); assert.equal(acts(c, 'pic-seen'), 1); assert.equal(dones(c), 1)
})
test('加载失败:窗收起、报一次、不算看过;换了地址再试', () => {
  const { c, S } = web(); S.near(true); c.onError()
  assert.equal(c.data.open, true); assert.equal(c.data.fail, true); assert.equal(acts(c, 'pic-fail'), 1); assert.equal(acts(c, 'pic-seen'), 0); assert.equal(dones(c), 1)
  c.set({ data: pic({ src: 'b.jpg' }) }); assert.equal(c.data.fail, false); assert.equal(c.data.open, true); c.onLoad(); assert.equal(acts(c, 'pic-seen'), 1); assert.equal(dones(c), 1)
})
test('减弱动态:直接是最后的样子,事件一个不少,图不挪', () => {
  for (const mk of [web, skyline]) {
    const { c, S } = mk({ reduced: true }); if (S.link) S.link(); S.near(true); c.onLoad(); S.scroll(at(0.7))
    assert.equal(c.data.open, true); assert.equal(acts(c, 'pic-seen'), 1); assert.equal(dones(c), 1)
    assert.ok(mk === web ? S.anim.length === 0 && S.writes === 0 : Object.keys(S.writes).length === 0)
  }
})
test('图走得慢:时间线只挂一次,两头位移对得上;半路开减弱动态就撤', () => {
  const { c, S } = web(); S.near(true); for (let i = 0; i < 50; i += 1) S.scroll(at(i / 50)); c.relink()
  assert.equal(S.anim.length, 1)
  const [sel, kf, , o] = S.anim[0]; assert.equal(sel, '#pic >>> .sp__im'); assert.equal(o.startScrollOffset, Y0 - H); assert.equal(o.endScrollOffset, Y0 + FH)
  assert.ok(kf[0].translateY > 0 && Math.abs(kf[0].translateY + kf[1].translateY) < 1e-9 && kf[0].translateY <= 0.16 * FH, '不露边')
  const t = M.timeline(200, FH, H); assert.equal(t.start, 0); assert.ok(Math.abs(t.from - M.drift(200, FH, H)) < 1e-9)
  c.set({ reduced: true }); assert.equal(S.cleared, sel)
})
test('Skyline 滚动位置没跟上：图真到了 48% 那条线，剩下的顺着揭完，不停在一半', async () => {
  const { c, S } = skyline(); global.wx.worklet.timing = (v) => v; S.link(); S.near(true); S.scroll(at(0.66)); assert.equal(c.data.open, false)
  assert.equal(S.line, -(H - 0.48 * H)); S.up({ intersectionRatio: 0 }); await new Promise((r) => setTimeout(r, 360)); assert.equal(c.data.open, false, '没到那条线不动')
  S.up({ intersectionRatio: 0.1 }); await new Promise((r) => setTimeout(r, 380)); assert.equal(c.data.open, true); assert.equal(S.up, null, '观察器断开')
})
test('Skyline 没接线:直接露出来', () => { const { c, S } = skyline(); S.near(true); assert.equal(c.data.open, true) })
test('settle:滑到底了直接揭完', () => { const { c, S } = web(); S.near(true); c.onLoad(); S.scroll(at(0.7)); c.settle(); assert.equal(c.data.open, true); assert.equal(acts(c, 'pic-seen'), 1) })
test('换一张图:从头揭', () => { const { c, S } = web(); S.near(true); S.scroll(at(0.3)); S.top = at(0.9); c.set({ data: pic({ id: 'c1-1' }) }); assert.equal(c.data.open, false); S.scroll(at(0.3)); assert.equal(c.data.open, true) })
test('detached:观察器断开', () => { const { c, S } = web(); S.near(true); c.detach(); assert.equal(S.dead, true); const n = c.log.setData; c._onFull(); assert.equal(c.log.setData, n) })
test('数据缺字段不抛;宠物名由外面给', () => {
  assert.deepEqual(M.norm(undefined), { id: '', src: '', seen: false, h: 0 })
  const w = wxs(); assert.equal(w.label({ alt: '{pet}趴在柜台上' }, '豆芽'), '豆芽趴在柜台上'); assert.equal(w.label(null, ''), '章节配图')
  assert.equal(Object.keys(demo.states).length, 6)
})
test('底色和故事页 --lk-bg 一致', () => {
  const css = fs.readFileSync(path.join(DIR, '../../../play/look-tokens.wxss'), 'utf8'), BG = require(path.join(DIR, '../../skins/table.js')).table || require(path.join(DIR, '../../skins/table.js'))
  Object.keys(BG).forEach((l) => Object.keys(BG[l]).forEach((p) => assert.match(css, new RegExp('\\.look--' + l + '\\.look-palette--' + p + ',[^\\n]*--lk-bg:' + BG[l][p].bg + ';', 'i'))))
})
