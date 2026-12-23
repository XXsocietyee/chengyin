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

/** WebView:真 index.js + 真 reveal.wxs,数每个盖层节点的 setStyle */
function web(props, o) {
  const w = wxs(), S = { top: 0, writes: 0, raf: [], anim: [], dead: false }
  const rect = () => ({ top: Y0 - S.top, height: FH })
  const root = { _s: {}, getState() { return this._s }, getBoundingClientRect: rect }
  const el = () => ({ setStyle(s) { S.writes += 1; S.last = s.transform } })
  const nine = Array.from({ length: 9 }, el), one = [el()]
  const owner = { selectAllComponents: (s) => (c.data.open ? [] : s === '.sp__sl' ? (c.data.plate ? [] : nine) : c.data.plate ? one : []), requestAnimationFrame: (f) => S.raf.push(f), callMethod: (n) => c[n]() }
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
    createIntersectionObserver: () => ({ relativeToViewport() { return this }, observe: (s, cb) => { S.io = cb }, disconnect() {} }),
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
    assert.equal(SKY.plateUpdater(g, -1, (f) => f, () => {})().transform, 'translateY(' + (p * -100).toFixed(2) + '%)')
    for (let i = 0; i < 9; i += 1) {
      assert.ok(Math.abs(w.slat(p, i) - M.slat(p, i)) < 1e-12)
      assert.equal(SKY.plateUpdater(g, i, (f) => f, () => {})().transform, 'scaleY(' + (1 - M.slat(p, i)).toFixed(4) + ')')
    }
    assert.equal(SKY.driftUpdater(g)().transform, 'translateY(' + M.drift(y, FH, H).toFixed(1) + 'px)')
  }
})

test('盖板平移 = 原型遮罩:星尘、末世、纸本每个高度的露出程度一样', () => {
  for (let p = 0; p <= 1.0001; p += 0.05) {
    for (let u = 0; u <= 1.0001; u += 0.05) {   // u = 离框底的高度
      const down = 1 - u + p * (1 + D.BAND.soft)   // 盖板坐标(从板顶往下,框高为 1)
      const alpha = 1 - M.clamp((down - 1) / D.BAND.soft, 0, 1)
      const proto = M.clamp((u - (p * 1.35 - 0.35)) / 0.35, 0, 1)
      assert.ok(Math.abs(alpha - proto) < 1e-6)
    }
    for (let x = 0; x <= 1; x += 0.1) {
      const bottom = 1 + D.BAND.melt * D.wave(x) - p * (1 + D.BAND.melt)
      assert.ok(Math.abs(M.clamp(1 - bottom, 0, 1) - M.clamp(p * 1.6 - D.wave(x) * 0.6, 0, 1)) < 1e-9)
    }
  }
  for (let x = 0; x <= 1; x += 0.01) assert.ok(D.wave(x) >= 0 && D.wave(x) <= 1)
  assert.equal(D.BAND.flat, 0)
  assert.deepEqual(LOOKS.map(D.edge), ['soft', 'flat', 'melt', 'slat'])
})

for (const look of LOOKS) {
  test('WebView ' + look + ':只增不减;揭满后来回 200 次一次样式都不写,也不 setData', () => {
    const { c, S } = web({ look }); S.near(true)
    S.scroll(at(0.7)); const half = S.last, n = S.writes; assert.ok(n > 0)
    S.scroll(at(0.8)); S.scroll(at(0.75)); assert.equal(S.last, half); assert.equal(S.writes, n, '往回滑不写')
    const sd = c.log.setData; S.scroll(at(0.65)); S.scroll(at(0.6)); assert.equal(c.log.setData, sd, '揭的过程不 setData')
    c.onLoad(); S.scroll(at(0.4)); assert.equal(c.data.open, true)
    const w = S.writes, d = c.log.setData
    for (let i = 0; i < 200; i += 1) S.scroll(i % 2 ? at(1.2) : at(-0.2))
    assert.equal(S.writes, w); assert.equal(c.log.setData, d); assert.equal(S.raf.length, 0, '循环已停')
    S.near(false); S.near(true); S.scroll(at(0.9)); assert.equal(S.writes, w); assert.equal(c.data.open, true)
    assert.equal(acts(c, 'pic-seen'), 1); assert.equal(dones(c), 1)
  })
  test('Skyline ' + look + ':只增不减;揭满后来回 200 次盖层一次都不写,也不 setData', () => {
    const { c, S } = skyline({ look }); S.link(); S.near(true)
    const sel = look === 'cyber' ? '.sp__sl--0' : '.sp__pl'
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
  const k = skyline(); k.S.link(); k.S.near(true); k.S.scroll(at(0.6)); const h2 = k.S.last['.sp__pl']
  k.S.scroll(at(0.8)); k.c.set({ look: 'paper' }); assert.equal(k.S.last['.sp__pl'], h2)
})
test('看过的:一进来就是揭开的,不接驱动、不再报', () => {
  const { c, S } = web({ data: pic({ seen: true }) }); S.near(true); c.onLoad(); S.scroll(at(0.6))
  assert.equal(c.data.open, true); assert.equal(S.writes, 0); assert.equal(c.log.events.length, 0)
})
test('图没到就揭满:等图到了才报看过', () => {
  const { c, S } = web(); S.near(true); S.scroll(at(0.3)); assert.equal(acts(c, 'pic-seen'), 0); c.onLoad(); assert.equal(acts(c, 'pic-seen'), 1); assert.equal(dones(c), 1)
})
test('加载失败:盖层收起、报一次、不算看过;换了地址再试', () => {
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
test('Skyline 没接线:不留盖层', () => { const { c, S } = skyline(); S.near(true); assert.equal(c.data.open, true) })
test('settle:滑到底了直接揭完', () => { const { c, S } = web(); S.near(true); c.onLoad(); S.scroll(at(0.7)); c.settle(); assert.equal(c.data.open, true); assert.equal(acts(c, 'pic-seen'), 1) })
test('换一张图:从头揭', () => { const { c, S } = web(); S.near(true); S.scroll(at(0.3)); S.top = at(0.9); c.set({ data: pic({ id: 'c1-1' }) }); assert.equal(c.data.open, false); S.scroll(at(0.3)); assert.equal(c.data.open, true) })
test('detached:观察器断开', () => { const { c, S } = web(); S.near(true); c.detach(); assert.equal(S.dead, true); const n = c.log.setData; c._onFull(); assert.equal(c.log.setData, n) })
test('数据缺字段不抛;宠物名由外面给', () => {
  assert.deepEqual(M.norm(undefined), { id: '', src: '', seen: false, h: 0 })
  const w = wxs(); assert.equal(w.label({ alt: '{pet}趴在柜台上' }, '豆芽'), '豆芽趴在柜台上'); assert.equal(w.label(null, ''), '章节配图')
  assert.equal(Object.keys(demo.states).length, 6)
})
test('盖层底色跟故事页:纸本 / 城市读 --lk-bg,星尘 / 末世的色值与 --lk-bg 同值', () => {
  const css = fs.readFileSync(path.join(DIR, '../../../play/look-tokens.wxss'), 'utf8'), { skin } = require(path.join(DIR, '../../skins/index.js'))
  assert.match(D.plate('paper', '#010203'), /background-color:var\(--lk-bg,#010203\)/); D.slats('#010203').forEach((x) => assert.match(x.s, /var\(--lk-bg,#010203\)/))
  for (const l of ['stardust', 'survival']) for (const p of ['default', 'blue', 'red', 'yellow', 'white']) assert.match(css, new RegExp('\\.look--' + l + '\\.look-palette--' + p + ',[^\\n]*--lk-bg:' + skin(l, p).bg + ';', 'i'))
})
