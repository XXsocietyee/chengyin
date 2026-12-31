'use strict'

/* launch 底座(2026-11-10 qx-base):主题内外观变量 --lk-* 与 cy-illus 插图组件。
 * 规格来源:docs/delivery/questo-ui-20261109/proto/game/look.js(PAL / STYLES)与 icons.js,业主已批准。
 * 这里把原型的色板逐字抄成夹具,防止后续有人改了 wxss 却没对原型。 */

const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')

const copiesGen = require('../../scripts/gen-shared-copies.js')
const XCX = path.resolve(__dirname, '../..')
const TOKENS = fs.readFileSync(path.join(XCX, 'pages/play/look-tokens.wxss'), 'utf8')
const art = require('../../subpackageMember/components/cy-illus/art.js')

/* xfer-20261207(业主决定 1):配色改用原型 web/src/world/palettes.css,唯一来源是 scripts/gen-look-palettes.js 的 PAL 表
 * (含生成时的对比度修正);这里从生成器取夹具 [bg, ink, mute, a, b],只看 4 × 5 主表。 */
const gen = require('../../scripts/gen-look-palettes.js')
const PAL = {}
for (const p of gen.all()) if (p.key !== 'XMAS') (PAL[p.style] = PAL[p.style] || {})[p.key] = [p.bg, p.ink, p.mute, p.a, p.b]
const VARS = ['--lk-bg', '--lk-ink', '--lk-mute', '--lk-a', '--lk-b']

function ruleFor(selectorStart) {
  const line = TOKENS.split('\n').find((l) => l.startsWith(selectorStart))
  assert.ok(line, 'missing rule ' + selectorStart)
  return line
}

test('四种外观 × 五种配色都按原型 PAL 落成 --lk-*,章节配色同值覆盖', () => {
  for (const [style, pals] of Object.entries(PAL)) {
    const st = style.toLowerCase()
    for (const [pal, vals] of Object.entries(pals)) {
      const line = ruleFor(`.look--${st}.look-palette--${pal.toLowerCase()}, .look--${st} .atmosphere--${pal.toLowerCase()} {`)
      VARS.forEach((v, i) => assert.ok(line.includes(`${v}:${vals[i]};`), `${style}/${pal} ${v}`))
    }
    const base = ruleFor(`.look--${st} {`)
    VARS.forEach((v, i) => assert.ok(base.includes(`${v}:${pals.DEFAULT[i]};`), `${style} 默认 ${v}`))
    for (const k of ['--lk-fd', '--lk-fw', '--lk-r', '--lk-rb', '--lk-cut', '--lk-card', '--lk-pop', '--lk-ctl', '--lk-dim', '--lk-ink-rgb']) assert.ok(base.includes(k + ':'), `${style} ${k}`)
  }
})

test('星尘是液态玻璃、末世是磨砂天气玻璃(xfer-20261207 原型 popskin,锈蚀已撤);结算/平台不挂 look 类(.lk-plain 已删)', () => {
  assert.match(TOKENS, /\.look--stardust \.lk-pop[^{]*\{[^}]*backdrop-filter: blur/)
  assert.match(TOKENS, /\.look--survival \.lk-pop \{[^}]*--lk-wx:[^}]*backdrop-filter: blur\(44rpx\) saturate\(1\.5\)/)
  assert.doesNotMatch(TOKENS, /lk-rust/)
  // L02-115(业主 2026-11-24 默认 A):.lk-plain 没有任何页面挂,两份一起删;结算 / 平台页本来就不挂 look 类
  assert.doesNotMatch(TOKENS.replace(/\/\*[\s\S]*?\*\//g, ''), /\.lk-plain\b/)
})

test('玩家页引入外观变量;底座不新增 keyframes、不用 color-mix', () => {
  const idx = fs.readFileSync(path.join(XCX, 'pages/play/index.wxss'), 'utf8')
  assert.ok(/^@import "\.\/nodes-failure\.wxss";\n@import "\.\/look-tokens\.wxss";/.test(idx))
  const illusCss = fs.readFileSync(path.join(XCX, 'subpackageMember/components/cy-illus/index.wxss'), 'utf8')
  for (const css of [TOKENS, illusCss]) {
    assert.doesNotMatch(css, /@keyframes/)
    assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ""), /color-mix\(/)
    assert.doesNotMatch(css, /transition:\s*all/)
  }
  // D-118:旧 .il 画法删除,减少动态效果规则只剩风格 B 的 .ib
  assert.match(illusCss, /\.ib\.is-reduced \.ib__l \{ transition: none; opacity: 1; transform: none; clip-path: none; \}/)
})

test('cy-illus 插图集与原型同为 25 张,未知名回落线索,章节印数字转义', () => {
  assert.equal(art.LIST.length, 25)
  for (const n of ['clue', 'success', 'fail', 'wait', 'pass', 'seal', 'trophy', 'locked', 'unlocked', 'envelope']) assert.ok(art.has(n), n)
  const x = art.layers('nope')
  assert.equal(x.name, 'clue')
  assert.ok(x.blob.startsWith('data:image/svg+xml;charset=utf8,'))
  assert.ok(x.fg.startsWith('data:image/svg+xml;charset=utf8,'))
  // l-iconsB:章节印换成风格 B v2(印记是白星,不画数字);n 不再进图,也就不会把宿主给的字符串拼进 SVG
  const seal = decodeURIComponent(art.layers('seal', '<3>').fg)
  assert.ok(!seal.includes('<3>') && !seal.includes('</text>'))
})

// 2026-12-24 减包 size-h:副本改成由 gen-shared-copies 按用到的插画生成 —— 重新生成一遍必须和仓库里的一样,
// 且每一张用得到的插画,图层 / 时间表 / 样式规则都和规范源一样。
test('cy-illus 只有一份规范实现;其他分包的副本都登记在案,重新生成一遍和仓库里的一样', () => {
  const canon = path.join(XCX, 'subpackageMember/components/cy-illus')
  const files = ['art.js', 'art-b.js', 'index.js', 'index.json', 'index.wxml', 'index.wxss']
  const copies = []
  ;(function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (['node_modules', 'miniprogram_npm', 'tests', 'scripts', 'docs'].includes(e.name)) continue
      const p = path.join(dir, e.name)
      if (e.isDirectory()) { if (e.name === 'cy-illus' && p !== canon) copies.push(p); else walk(p) }
    }
  })(XCX)
  const planned = new Map(copiesGen.plan().map((x) => [x.dest, x]))
  assert.ok(copies.length >= 3)
  for (const c of copies) {
    for (const f of files) {
      const hit = planned.get(path.relative(XCX, path.join(c, f)))
      assert.ok(hit, c + '/' + f + ' 没有登记进 shared-copies.json')
      assert.equal(fs.readFileSync(path.join(c, f), 'utf8'), hit.expected, c + '/' + f)
    }
  }
})

test('cy-illus 按名单裁过的副本:宿主用到的每一张(含回落的线索)图层、时间表、样式都和规范源逐项相同', () => {
  const canonDir = 'subpackageMember/components/cy-illus'
  const canon = require(path.join(XCX, canonDir, 'art.js'))
  const canonB = require(path.join(XCX, canonDir, 'art-b.js'))
  const bare = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '')
  // 一张图能命中的规则(按书写顺序):不带 .ib--名字 的通用规则 + 自己名字的规则
  const rulesFor = (css, name) => [...bare(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => [
    m[1].split(',').map((x) => x.trim()).filter((x) => { const n = /\.ib--([\w-]+)/.exec(x); return !n || n[1] === name }).join(','), m[2].trim(),
  ]).filter((x) => x[0])
  const canonCss = fs.readFileSync(path.join(XCX, canonDir, 'index.wxss'), 'utf8')
  // 宿主里写到的名字:wxml 的 name="…"、P3 相册分段的 illus: '…'、seats 的 layers('…')
  const hosts = { 'pages/playkit': ['clue', 'key', 'success', 'sparkles'], subpackageJourney: ['trophy', 'sparkles', 'star', 'envelope'], subpackageP3: ['badge', 'stamp', 'gem'] }
  const read = (dir) => fs.readdirSync(path.join(XCX, dir), { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && /\.(js|wxml)$/.test(e.name) && !path.join(e.parentPath, e.name).includes('cy-illus'))
    .map((e) => fs.readFileSync(path.join(e.parentPath, e.name), 'utf8')).join('\n')
  for (const [pkg, names] of Object.entries(hosts)) {
    const src = pkg === 'pages/playkit' ? read(pkg) + read('pages/play') : read(pkg)
    const tags = src.match(/<cy-illus\b[^>]*>/g) || []
    const seen = new Set(tags.map(tag => /\bname="([^"]+)"/.exec(tag)?.[1] || 'clue').filter(n => !n.startsWith('{{')))
    if (pkg === 'pages/playkit') {
      assert.deepEqual(Object.keys(require('../../pages/playkit/components/cy-illus/art-b.js').NAMES).sort(), [...names].sort())
    } else {
      for (const m of src.matchAll(/(?:\billus:\s*|\billus\.layers\()'([\w-]+)'/g)) seen.add(m[1])
    }
    assert.deepEqual([...seen].sort(), [...names].sort(), pkg + ' 用到的插画变了:先改 shared-copies.json 的名单')
    // 名字不是写死的只有 P3 相册那一处(取自上面的 illus: 表);多出别的动态名字要重新核
    const dynamic = [...src.matchAll(/<cy-illus\b[^>]*?\bname="(\{\{[^"]+)"/g)].map((m) => m[1])
    assert.deepEqual(dynamic, pkg === 'subpackageP3' ? ['{{item.illus}}'] : [], pkg)
    const dir = path.join(XCX, pkg, 'components/cy-illus')
    const copy = require(path.join(dir, 'art.js')); const copyB = require(path.join(dir, 'art-b.js'))
    const css = fs.readFileSync(path.join(dir, 'index.wxss'), 'utf8')
    for (const n of [...names, 'clue', '没有这张']) {
      assert.deepEqual(copy.layers(n), canon.layers(n), pkg + ' ' + n)
      assert.deepEqual(copyB.MOTION[n], canonB.MOTION[n], pkg + ' MOTION ' + n)
      assert.deepEqual(rulesFor(css, n), rulesFor(canonCss, n), pkg + ' wxss ' + n)
    }
  }
})

test('cy-illus 组件:进场后加 is-on,减少动态效果直接终态且不起计时器', () => {
  let def
  global.Component = (d) => { def = d }
  const modPath = require.resolve('../../subpackageMember/components/cy-illus/index.js')
  delete require.cache[modPath]
  require(modPath)
  delete global.Component
  function make(props) {
    const vm = { properties: Object.assign({ name: 'success', n: null, delay: 0, loop: true, reducedMotion: null }, props), data: Object.assign({}, def.data) }
    vm.setData = (o) => Object.assign(vm.data, o)
    Object.assign(vm, def.methods)
    return vm
  }
  const r = make({ reducedMotion: true })
  def.lifetimes.attached.call(r)
  assert.equal(r.data.reduced, true)
  assert.equal(r.data.on, true)
  assert.equal(r._idleT, undefined)
  def.lifetimes.detached.call(r)

  const m = make({ reducedMotion: false, name: 'key' })
  def.lifetimes.attached.call(m)
  assert.equal(m.data.on, false)
  assert.ok(m.data.layers.length > 0)
  def.lifetimes.detached.call(m)

  // D-118:15 枚补画的图没有 MOTION,只做通用弹出,不起待机计时
  const o = make({ reducedMotion: false, name: 'sparkles' })
  def.lifetimes.attached.call(o)
  assert.ok(o.data.layers.length > 0)
  def.lifetimes.detached.call(o)
})
