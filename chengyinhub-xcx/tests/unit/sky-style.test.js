'use strict'
// 手机（Skyline）上带着 computedStyle 问节点，第 2 次进页起要等满 1 秒（微信自己的）。这几处改成不问：值必须和样式表算出来的一格不差；普通页面、圣诞照旧去问
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const X = path.resolve(__dirname, '../..'), at = (f) => path.join(X, f), css = (f) => fs.readFileSync(at(f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
const sky = require('../../pages/playkit/utils/sky-style.js'), { lookClass } = require('../../pages/play/utils/theme-look.js'), { colorsFor } = require('../../pages/play/utils/look-colors.js')
const { atmosphereClass } = require('../../utils/chapter-atmosphere.js')
const STYLES = ['STARDUST', 'PAPER', 'SURVIVAL', 'CYBER'], PALS = ['DEFAULT', 'BLUE', 'RED', 'YELLOW', 'WHITE']

/* ---- 只够算变量的小层叠：选择器是一串类名，按 类的个数 → 先后 取最后一个，没有的往外层继承 ---- */
const rules = (files) => files.flatMap((f) => [...css(f).matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap((m) => {
  const vars = [...m[2].matchAll(/(--[\w-]+)\s*:\s*([^;]+)/g)].map((v) => [v[1], v[2].trim()])
  return vars.length ? m[1].split(',').map((s) => s.trim()).filter((s) => /^[.\w\s-]+$/.test(s)).map((s) => ({ parts: s.split(/\s+/).map((p) => p.split('.').filter(Boolean)), n: s.split('.').length - 1, vars })) : []
}))
const PAGE = rules(['pages/play/look-tokens.wxss', 'pages/play/flow.wxss']), STAGE = rules(['pages/playkit/style/gameskin.wxss', 'pages/playkit/style/gk-looks.wxss'])
function vars(chain) {   // chain：从外到里 [类名, 这一层认哪份样式表]
  let own = {}
  chain.forEach(([, sheet], k) => {
    const mine = {}, hit = (need, i) => need.every((c) => chain[i][0].split(/\s+/).includes(c))
    sheet.forEach((r, order) => {
      let i = k; if (!hit(r.parts[r.parts.length - 1], k)) return
      for (let p = r.parts.length - 2; p >= 0; p -= 1) { do { i -= 1 } while (i >= 0 && !(chain[i][1] === sheet && hit(r.parts[p], i))); if (i < 0) return }
      r.vars.forEach(([name, v]) => { const was = mine[name]; if (!was || r.n > was.n || (r.n === was.n && order > was.order)) mine[name] = { v, n: r.n, order } })
    })
    own = Object.assign({}, own, Object.fromEntries(Object.entries(mine).map(([n, q]) => [n, q.v])))
  })
  return own
}
const solve = (v, own) => { let m; while ((m = /^var\((--[\w-]+)(?:\s*,\s*([\s\S]+))?\)$/.exec(v))) v = own[m[1]] || (m[2] || '').trim(); return v }
/** 画布自己写的三样颜色 */
function paint(file, cls, own) {
  const body = [...css(file).matchAll(new RegExp('\\.' + cls + '\\s*\\{([^}]*)\\}', 'g'))].map((m) => m[1]).join(';'), get = (re) => solve(re.exec(body)[1].trim(), own).toUpperCase()
  return { color: cls === 'jc__canvas' ? solve('var(--lk-ink, var(--gk-ink, var(--ink)))', own).toUpperCase() : get(/(?:^|[;\s])color:\s*([^;]+)/), borderTopColor: get(/border:\s*0 solid ([^;]+)/), outlineColor: get(/outline:\s*0 solid ([^;]+)/) }
}
const C = 'pages/playkit/components/playkit-'

test('四套 × 五色 × 开没开掷骰 × 内嵌和整屏：硬币、骰子、检定的颜色都和样式表算出来的一样', () => {
  assert.match(css('pages/playkit/style/same-accusation.wxss'), /\.jc__canvas \{ color: var\(--lk-ink, var\(--gk-ink, var\(--ink\)\)\); \}/)
  let n = 0
  STYLES.forEach((style) => PALS.forEach((palette) => [false, true].forEach((dice) => [false, true].forEach((inline) => {
    const look = lookClass({ style, palette }) + (dice ? ' look-dice' : ''), gk = ` gk-look--${style.toLowerCase()} gk-pal--${palette.toLowerCase()}${dice ? ' gk-dice' : ''}`
    const chain = [['play ' + look, PAGE]].concat(inline ? [['chfull is-proto ' + atmosphereClass(palette), PAGE]] : [], [['st gk-skin' + gk, STAGE]]), own = vars(chain), why = [style, palette, dice, inline].join(' ')
    assert.deepEqual(sky.paletteOf(look), paint(C + 'coinflip/index.wxss', 'cf__cv', own), '硬币 ' + why)
    assert.deepEqual(sky.paletteOf(look), paint(C + 'diceroll/index.wxss', 'dz__cv', own), '六面骰 ' + why)
    assert.deepEqual(sky.paletteOf(look), paint(C + 'diceroll/index.wxss', 'd20__canvas', own), '二十面骰 ' + why)
    assert.deepEqual(sky.paletteOf(look, true), paint(C + 'journey-check/index.wxss', 'jc__canvas', own), '检定 ' + why)
    const t = colorsFor({ style, palette, dice }); assert.deepEqual(sky.paletteOf(look, true), { color: t.ink, borderTopColor: t.bg, outlineColor: t.a }, '颜色表 ' + why); n += 1
  }))))
  assert.equal(n, 80)
})

test('认不准的不给：圣诞、老主题、没选配色的检定、换过霓虹色的城市', () => {
  const host = (look, up = {}) => ({ renderer: 'skyline', data: {}, selectOwnerComponent: () => ({ data: Object.assign({ lookClass: look }, up) }) })
  assert.equal(sky.palette(host(lookClass({ style: 'STARDUST', palette: 'XMAS' }))), null); assert.equal(sky.palette(host('')), null)
  assert.equal(sky.palette(Object.assign(host('look--paper look-palette--red'), { renderer: 'webview' })), null, '普通页面照旧去问')
  assert.equal(sky.paletteOf('look--paper', true), null); assert.ok(sky.paletteOf('look--paper'))
  assert.equal(sky.paletteOf('look--cyber look-neon--red_cyan look-palette--default', true), null)
  assert.ok(sky.paletteOf('look--cyber look-neon--red_cyan look-palette--default')); assert.ok(sky.paletteOf('look--cyber look-neon--red_cyan look-palette--blue', true))
})

/* ---- 起真组件 ---- */
const PAPER = 'play look--paper look-palette--red', XMAS = 'play look--stardust look-palette--xmas'
function load(name) {
  let def; const prev = [global.Component, global.Behavior, global.wx]
  global.Component = (d) => { def = d }; global.Behavior = (b) => b
  global.wx = { getSystemInfoSync: () => ({}), getWindowInfo: () => ({ pixelRatio: 2 }), nextTick: (f) => f(), vibrateShort() {}, getStorageSync: () => '', getAppBaseInfo: () => ({}) }
  const f = at(C + name + '/index.js'); delete require.cache[require.resolve(f)]; require(f); const wx = global.wx; [global.Component, global.Behavior] = prev
  return { def, wx }
}
function make(name, { look, renderer = 'skyline', data, reply }) {
  const { def, wx } = load(name), asked = [], waits = []; global.wx = wx
  const page = { data: { lookClass: look, chapter: { atmosphereClass: 'atmosphere--red' } } }, kit = { data: { kit: { type: 'x' }, inline: true }, selectOwnerComponent: () => page }
  const vm = Object.assign({}, def.methods, { renderer, data: Object.assign({}, def.data, data), selectOwnerComponent: () => kit, setData(p, cb) { Object.assign(this.data, p); if (cb) cb() } })
  vm.createSelectorQuery = () => { let cb; const q = { select: () => q, fields: (o, g) => { asked.push(o); cb = g; return q }, exec: (g) => { const go = () => (cb || g)(cb ? reply : [reply]); if (vm.late) waits.push(go); else go() } }; return q }
  return { vm, def, asked, waits, page }
}

test('硬币、骰子、检定：手机上只问画布和大小，普通页面和圣诞照旧带字样', () => {
  const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {}, width: 1 })), set: (t, k, v) => { t[k] = v; return true } })
  const node = () => ({ getContext: () => ctx, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, width: 0, height: 0 })
  const shapes = [['coinflip', '_mountCoin', { show: true }, { _coinMounted: true }], ['diceroll', '_mountD20', { show: true, mode: 'd20', rollMode: 'normal' }, { _d20Mounted: true }], ['diceroll', '_mountD6', { show: true, mode: 'd6' }, { _d20Mounted: true }], ['journey-check', '_mountDie', { show: true }, { _dieMounted: true }]]
  shapes.forEach(([name, go, data, own]) => [[PAPER, 'skyline', false], [XMAS, 'skyline', true], [PAPER, 'webview', true]].forEach(([look, renderer, old]) => {
    const m = make(name, { look, renderer, data, reply: { node: node(), width: 200, height: 200 } }); Object.assign(m.vm, own); m.vm[go]()
    assert.equal(m.asked.length, 1, name + go); assert.equal(!!m.asked[0].computedStyle, old, [name, go, look, renderer].join(' ')); assert.ok(m.asked[0].node && m.asked[0].size)
  }))
})

const BOX = { backgroundColor: 'rgb(1, 2, 3)', color: 'rgb(9, 9, 9)', borderTopColor: 'rgb(8, 8, 8)', borderBottomColor: 'rgb(7, 7, 7)', borderTopLeftRadius: '4px', fontFamily: 'serif' }
const people = { suspects: [{ id: 's1', name: '老周', initial: '老' }], pins: [{ name: '票根' }], cur: 0, reducedMotion: true, show: true, inline: true }
test('指认：题一露出来就问好，点的时候当场开；没回就等那一次，不重问；外观换了重问', () => {
  const m = make('accusation', { look: PAPER, data: people, reply: BOX }); m.vm.late = true
  m.def.observers['show, suspectList'].call(m.vm, true, people.suspects); assert.equal(m.asked.length, 1, '露出来就问')
  m.vm.onConfirm(); assert.equal(m.vm.data.confirmOpen, false); assert.equal(m.asked.length, 1, '还没回：等那一次'); m.waits.shift()()
  assert.equal(m.vm.data.confirmOpen, true); const same = m.vm._portalVars(BOX); assert.ok(same); assert.equal(m.vm.data.cfVars, same, '值和原来读到的一样')
  Object.assign(m.vm.data, { confirmOpen: false }); m.vm.onOpenClue({ currentTarget: { dataset: { i: 0 } } }); assert.equal(m.vm.data.clueOpen, 0, '当场开'); assert.equal(m.asked.length, 1)
  Object.assign(m.vm.data, { clueOpen: -1 }); m.page.data.chapter.atmosphereClass = 'atmosphere--blue'; m.vm.onConfirm(); assert.equal(m.asked.length, 2, '外观换了重问')
})
test('指认：没读到的下次再问；普通页面和圣诞点了才问', () => {
  const bad = make('accusation', { look: PAPER, data: people, reply: {} }); bad.vm._probe(); bad.vm.onConfirm(); assert.equal(bad.vm.data.confirmOpen, true); assert.equal(bad.vm.data.cfVars, ''); assert.equal(bad.asked.length, 2)
  ;[[PAPER, 'webview'], [XMAS, 'skyline']].forEach(([look, renderer]) => { const m = make('accusation', { look, renderer, data: people, reply: BOX }); m.def.observers['show, suspectList'].call(m.vm, true, people.suspects); assert.equal(m.asked.length, 0); m.vm.onConfirm(); assert.equal(m.asked.length, 1); assert.equal(m.vm.data.confirmOpen, true) })
})

test('答对那一下绿闪：手机上按嵌没嵌在故事里定，不问；普通页面和圣诞照旧问 position', async () => {
  assert.match(css('pages/playkit/style/gk-kit.wxss'), /\.gk \{[^}]*position: var\(--gkb-pos, absolute\)/); assert.match(css('pages/play/index.wxss'), /\.chfull__kit\{ --gkb-pos:relative;/)
  const gk = require('../../pages/playkit/utils/gk-result.js')
  const run = async (look, renderer, inline, position) => {
    const asked = [], q = { in: () => q, select: () => q, fields: (o, cb) => { asked.push(o); q.cb = cb; return q }, exec: () => q.cb({ position }) }; global.wx = { createSelectorQuery: () => q }
    const c = { renderer, data: { gres: { ok: true } }, setData(p) { Object.assign(this.data, p) }, selectOwnerComponent: () => ({ data: { kit: {}, inline }, selectOwnerComponent: () => ({ data: { lookClass: look } }) }) }
    gk.ok(c, '对', { silent: true, won: '对' }); await new Promise((ok) => setTimeout(ok, 15)); gk.clearTimers(c); return [asked.length, !!c.data.gkFlash]
  }
  assert.deepEqual([await run(PAPER, 'skyline', true), await run(PAPER, 'skyline', false)], [[0, true], [0, false]])
  assert.deepEqual([await run(PAPER, 'webview', true, 'relative'), await run(PAPER, 'webview', true, 'absolute'), await run(XMAS, 'skyline', true, 'relative')], [[1, true], [1, false], [1, true]])
})

test('按钮被压住往上让：手机上只问位置、底边距照样式表；回来时玩家碰过就不动', () => {
  assert.match(css('pages/play/index.wxss'), /\.chfull__kit\{ position:relative;[^}]*padding-bottom:calc\(var\(--cy-space-6\) \+ env\(safe-area-inset-bottom\) \+ 32rpx\)/); assert.match(css('style/tokens.wxss'), /--cy-space-6:\s*64rpx/)
  const aim = require('../../pages/play/utils/kit-aim.js')
  const run = (data, touch) => {
    const asked = [], went = []; global.wx = { getWindowInfo: () => ({ windowWidth: 375, screenHeight: 812, safeArea: { bottom: 778 } }) }
    const q = { select: () => q, fields: (o) => { asked.push(o); return q }, boundingClientRect: () => q, exec: (cb) => { if (touch) page._storyTouchAt = 200; const node = { scrollTo: (o) => went.push(o.top) }; cb([{ node, top: 0, height: 600, scrollTop: 100 }, { bottom: 800, paddingBottom: '82px' }, { top: 400 }, null]) } }
    const page = { data: Object.assign({ chapterFull: true }, data), createSelectorQuery: () => q, setData() {} }
    aim.liftAction(page, 'chapter-kit-7', 100); return { asked: !!asked[1].computedStyle, went }
  }
  const old = run({}, false), now = run({ sky: true }, false); assert.equal(old.went.length, 1); assert.deepEqual(now.went, old.went, '让的距离和原来一样'); assert.deepEqual([old.asked, now.asked], [true, false])
  assert.deepEqual(run({ sky: true }, true).went, [], '玩家已经在滑，不拽'); assert.equal(run({ sky: true, carol: true }, false).asked, true, '圣诞照旧'); assert.equal(run({ sky: true, carol: true }, true).went.length, 1)
})
