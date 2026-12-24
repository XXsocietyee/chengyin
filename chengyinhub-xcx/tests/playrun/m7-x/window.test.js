'use strict'
// M7-x：没揭时什么都看不见、背景不被盖；窗里的图和底下那张同一位置；拆窗不闪；减弱动态半路开关不会卡住；没开掷骰的主题碰不到这个组件。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const X = path.join(__dirname, '../../..'), DIR = path.join(X, 'pages/playrun/components/story-pic')
const M = require(path.join(DIR, 'model.js')), D = require(path.join(DIR, 'draw.js')), RT = require('../m7-a/runtime.js')
const read = (f) => fs.readFileSync(path.join(X, f), 'utf8'), LOOKS = ['stardust', 'paper', 'survival', 'cyber']
let def; global.Component = (d) => { def = d }; global.wx = { getWindowInfo: () => ({ windowHeight: 800 }) }; require(path.join(DIR, 'index.js'))

/** 把 '12%'、'calc(12% + 3px)' 按父级高度算成 px */
const px = (s, H) => { if (s === '0') return 0; const m = /^(?:calc\()?(-?[\d.]+)%(?: ([+-]) ([\d.]+)px\))?$/.exec(s); assert.ok(m, s); return m[1] / 100 * H + (m[2] ? (m[2] === '-' ? -1 : 1) * m[3] : 0) }
const css = (s) => Object.fromEntries(s.replace(/url\("[^"]*"\)/g, 'url()').split(';').filter(Boolean).map((l) => { const i = l.indexOf(':'); return [l.slice(0, i), l.slice(i + 1)] }))
const FHS = [219, 292.5, 293, 337.7]

for (const look of LOOKS) test(look + '：没揭时每扇窗都在自己的框外；窗里的图和底下那张同样大小、同样位置', () => {
  for (const h of FHS) for (const w of D.wins(look)) {
    const b = css(w.b), win = css(w.w), c = css(w.c), bh = px(b.height, h), wh = px(win.height, bh)
    assert.ok(/^translateY\(([\d.]+)%\)$/.exec(win.transform)[1] / 100 * wh >= bh - 0.02, '静态样式就已经推到框外')
    const k = D.edge(look), base = { top: -0.16 * h, height: 1.32 * h }
    assert.ok(M.shift(k, 0, w.i, h) >= bh - 1e-6, '进度 0：窗顶不高过框底')
    for (const p of [0, 0.3, 0.77, 1]) {
      const t = M.shift(k, p, w.i, h), top = px(b.top, h) + t + px(c.top, wh) - t   // 窗往下 t，图往上 t
      assert.ok(Math.abs(top - base.top) < 0.12 && Math.abs(px(c.height, wh) - base.height) < 0.12, `位置差 ${top - base.top}，大小差 ${px(c.height, wh) - base.height}`)
    }
    assert.ok(M.shift(k, 1, w.i, h) <= 1e-9, '进度 1：窗盖满')
  }
})

test('组件里再没有底色：揭的时候不画任何一块颜色', () => {
  for (const look of LOOKS) for (const w of D.wins(look)) assert.doesNotMatch(w.b + w.w + w.c, /background|#[0-9a-f]{3,6}\b/i)
  const wxml = read('pages/playrun/components/story-pic/index.wxml')
  assert.deepEqual(wxml.match(/style="\{\{fade\}\}"/g).length, 1); assert.match(wxml, /<view wx:if="\{\{sky && reduced && !fail && !fit\}\}" class="sp__fd"/, '底色条只剩 Skyline 减弱动态那一种')
  assert.doesNotMatch(read('pages/playrun/components/story-pic/index.wxss'), /clip-path|blend|background/)
})

test('遮罩：每个元素只有一张图，不用渐变；叠出来的浓淡是匀的', () => {
  for (const s of LOOKS.flatMap((l) => D.wins(l).map((w) => w.w)).concat(D.foot())) { assert.doesNotMatch(s, /gradient/i); assert.ok((s.match(/;mask-image:|^mask-image:/g) || []).length <= 1); assert.equal((s.match(/url\(/g) || []).length, s.includes('mask') ? 2 : 0) }
  const steps = (s) => [...decodeURIComponent(/url\("([^"]*)"\)/.exec(s)[1]).matchAll(/fill-opacity='([\d.]+)' d='M0 ([\d.]+)/g)].map((m) => [+m[1], +m[2]])
  const alpha = (l, on) => l.filter(on).reduce((a, [o]) => a + (1 - a) * o, 0)
  const soft = steps(D.wins('stardust')[0].w), foot = steps(D.foot())
  for (let y = 0; y <= 135; y += 1) assert.ok(Math.abs(alpha(soft, (s) => s[1] <= y) - M.clamp(y / 35, 0, 1)) < 0.03, '星尘 ' + y)
  for (let y = 0; y <= 100; y += 1) assert.ok(Math.abs(alpha(foot, (s) => s[1] >= y) - M.clamp((100 - y) / 28, 0, 1)) < 0.03, '下沿 ' + y)
})

function comp(sky, props) {
  const S = { order: [], live: new Map(), n: 0, raf: [], top: 0 }, W = RT.worklet(), top = W.shared(0)
  if (sky) global.wx.worklet = W; else delete global.wx.worklet
  const q = (get) => () => { const x = { select: () => x, fields: () => x, boundingClientRect: () => x, exec: (cb) => cb([get()]) }; return x }, rect = () => ({ top: 1000 - (sky ? top.value : S.top), height: 260 })
  const wxs = { exports: {} }; new Function('module', 'getDate', read('pages/playrun/components/story-pic/reveal.wxs'))(wxs, () => new Date())
  const root = { s: {}, getState() { return this.s }, getBoundingClientRect: rect }; let was
  const c = RT.make(def, { renderer: sky ? 'skyline' : 'webview', render: () => { S.order.push(c.data.open ? '拆窗' : '有窗'); if (!sky && c.data.go !== was) { const o = was; was = c.data.go; wxs.exports.go(was, o, { selectAllComponents: () => c.data.open ? [] : c.data.wins.map(() => ({ setStyle: () => { S.n += 1 } })), requestAnimationFrame: (f) => S.raf.push(f), callMethod: (n) => c[n]() }, root) } }, host: {
    createSelectorQuery: q(rect), createIntersectionObserver: () => ({ relativeToViewport() { return this }, observe: (s, cb) => { S.io = cb }, disconnect() {} }),
    applyAnimatedStyle: (s, up, o, cb) => { const id = ++S.n; S.live.set(id, [s, W.run(up, () => {})]); cb({ styleId: id }) },
    clearAnimatedStyle: (s, ids) => ids.forEach((i) => { if (/sp__[wc]/.test(s)) S.order.push('解绑'); S.live.get(i)[1](); S.live.delete(i) }) } })
  c.set(Object.assign({ data: { id: 'a', src: 'a.jpg' } }, props)); c.attach()
  c.link({ host: { createSelectorQuery: q(() => ({ top: 0, height: 800, scrollTop: sky ? top.value : S.top })), animate() {}, clearAnimation() {} }, scroll: '.st', top }); S.io({ intersectionRatio: 1 })
  S.scroll = (r) => { const t = 1000 - r * 800; if (sky) top.value = t; else { S.top = t; const f = S.raf; S.raf = []; f.forEach((g) => g()) } }
  S.wins = () => [...S.live.values()].filter(([s]) => /sp__[wc]/.test(s)).length
  return { c, S }
}

for (const look of LOOKS) test('Skyline ' + look + '：揭满先拆窗再解绑（反过来会闪一下空白），一个不剩', () => {
  const { c, S } = comp(true, { look }); assert.equal(S.wins(), look === 'cyber' ? 18 : 2)
  S.order = []; S.scroll(0.4); assert.equal(c.data.open, true); assert.equal(S.order[0], '拆窗'); assert.ok(S.order.slice(1).every((x) => x === '解绑')); assert.equal(S.wins(), 0)
})

for (const sky of [false, true]) test((sky ? 'Skyline' : 'WebView') + '：揭到一半开减弱动态又关掉、换图、加载失败，最后都看得到结果', () => {
  const { c, S } = comp(sky, { look: 'cyber' }); S.scroll(0.66); assert.equal(c.data.open, false)
  c.set({ reduced: true }); assert.equal(c.data.open, true); assert.equal(S.wins(), 0)
  c.set({ reduced: false }); if (!c.data.open) { S.scroll(0.6); S.scroll(0.4) } assert.equal(c.data.open, true)
  c.set({ data: { id: 'b', src: 'b.jpg' } }); S.scroll(0.39); S.scroll(0.38); assert.equal(c.data.open, true)
  c.set({ data: { id: 'c', src: 'c.jpg' } }); c.onError(); assert.equal(c.data.open, true); assert.equal(c.data.fail, true); assert.equal(S.wins(), 0)
})

test('没开掷骰的主题、圣诞那几条路线碰不到这个组件：全仓只有故事页一处用它，写着 item.pic；没开掷骰时那个字段不存在', () => {
  const uses = [], walk = (d) => fs.readdirSync(path.join(X, d), { withFileTypes: true }).forEach((e) => { const p = path.posix.join(d, e.name); if (e.isDirectory()) { if (!/^(node_modules|miniprogram_npm|tests|scripts)$/.test(e.name)) walk(p) } else if (/\.wxml$/.test(p) && /<story-pic[\s>]/.test(fs.readFileSync(path.join(X, p), 'utf8'))) uses.push(p) })
  walk('.'); assert.deepEqual(uses, ['pages/play/index.wxml'])
  assert.equal((read(uses[0]).match(/<story-pic[\s>]/g) || []).length, 2, '这一章和前几章'); assert.equal(read(uses[0]).match(/<view wx:(el)?if="\{\{item\.pic && dice\.ready\}\}"[^>]*><story-pic /g).length, 2)
  const { methods } = require(path.join(X, 'pages/play/utils/dice-cover.js')), own = methods(() => {}), pic = own._dicePic
  assert.equal(pic.call({ _dicePicOf: own._dicePicOf, data: { dice: { on: false }, lookOn: true } }, { id: 1, cover: 'a.jpg' }), null)
  // 走完整页面的「没开掷骰逐字不变」在 ../m7-i/page.test.js
})
