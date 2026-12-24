// l-editor(2026-11-10):发布分包里的 --lk-* 外观变量是 pages/play/look-tokens.wxss 的副本,只留发布页用到的部分(2026-12-24 减包 size-h)
// (分包之间不能互相 require,弹窗预览要在编辑器里用同一套变量)。改玩家页那份,再跑 scripts/gen-shared-copies.js --write。
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

test('pages/publish/fabu/look-tokens.wxss 由 pages/play/look-tokens.wxss 生成,重新生成一遍一样', () => {
  const publish = fs.readFileSync(path.join(__dirname, '../../pages/publish/fabu/look-tokens.wxss'), 'utf8')
  assert.equal(publish, require('../../scripts/gen-shared-copies.js').expectedCopy('pages/publish/fabu/look-tokens.wxss', 'pages/play/look-tokens.wxss'))
})

test('故事编辑器样式引入了这份副本,弹窗预览读 --lk-*', () => {
  const wxss = fs.readFileSync(path.join(__dirname, '../../pages/publish/fabu/index.wxss'), 'utf8')
  assert.match(wxss, /@import "\.\/look-tokens\.wxss"/)
  assert.match(wxss, /\.pvl \{[^}]*var\(--lk-bg\)/)
})

// 减包 size-h(2026-12-24):裁掉的变量 / 类,发布页和它拉起的全部组件(含跨分包异步组件)里一处都没有;
// 留下的规则与玩家页那份逐条相同、先后不变。
test('look-tokens 裁掉的部分在发布页的组件闭包里没人读,留下的逐条相同', () => {
  const X = path.join(__dirname, '../..')
  const has = (f) => fs.existsSync(path.join(X, f)) && fs.statSync(path.join(X, f)).isFile()
  const rd = (f) => fs.readFileSync(path.join(X, f), 'utf8')
  const join = (from, r) => (r.startsWith('/') ? r.slice(1) : path.posix.join(path.posix.dirname(from), r))
  const files = new Set(); const comps = new Set()
  const add = (f) => {
    if (files.has(f) || !has(f)) return
    files.add(f)
    const s = rd(f)
    const re = f.endsWith('.wxss') ? /@import\s+['"]([^'"]+)['"]/g : f.endsWith('.wxml') ? /<(?:import|include|wxs)\b[^>]*?src\s*=\s*["']([^"']+)["']/g : /require(?:\.async)?\(\s*['"`]([^'"`]+)['"`]/g
    for (const m of s.matchAll(re)) { const t = join(f, m[1]); for (const e of ['', '.js', '.wxml', '/index.js']) add(t + e) }
  }
  const queue = ['pages/publish/fabu/index', ...Object.values(JSON.parse(rd('app.json')).usingComponents || {}).map((x) => x.slice(1))]
  add('app.wxss'); add('app.js')
  while (queue.length) {
    const c = queue.pop(); const base = has(c + '.json') ? c : c + '/index'
    if (comps.has(base) || !has(base + '.json')) continue
    comps.add(base)
    for (const e of ['.js', '.wxml', '.wxss']) add(base + e)
    const j = JSON.parse(rd(base + '.json'))
    for (const r of [...Object.values(j.usingComponents || {}), ...Object.values(j.componentGenerics || {}).map((g) => g && g.default).filter(Boolean)]) queue.push(join(base, r))
  }
  assert.ok(comps.size > 60 && comps.has('pages/publishkit/components/look-preview/index') && comps.has('pages/playrun/components/story-side/index'), '闭包要带上跨分包组件')
  const COPY = 'pages/publish/fabu/look-tokens.wxss'
  const noComment = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/^\s*\/\/.*$/gm, '')
  const text = [...files].filter((f) => f !== COPY).map((f) => [f, noComment(rd(f))])
  const rule = require('../../scripts/shared-copies.json').families.find((f) => f.name === 'look-tokens').trim['pages/publish/fabu']['look-tokens.wxss']
  const copy = noComment(rd(COPY))
  for (const v of rule.dropVars) {
    const re = new RegExp(v + '(?![\\w-])')
    assert.deepEqual(text.filter(([, s]) => re.test(s)).map(([f]) => f), [], v + ' 有人读')
    assert.doesNotMatch(copy, re, v + ' 留下的规则还在读')
  }
  // 'atmosphere--' + 档名 只在主包 utils/chapter-atmosphere.js 的 atmosphereClass() 里拼;闭包里除了它自己没有人取这个函数
  const MAKER = 'utils/chapter-atmosphere.js'
  assert.deepEqual(text.filter(([f, s]) => f !== MAKER && /\batmosphereClass\b/.test(s)).map(([f]) => f), [])
  for (const c of rule.dropClasses) {
    // atmosphere--x 是拼出来的类名:连前缀一起查
    const re = new RegExp('(?<![\\w-])' + (c.startsWith('atmosphere--') ? 'atmosphere--' : c + '(?![\\w-])'))
    assert.deepEqual(text.filter(([f, s]) => f !== MAKER && re.test(s)).map(([f]) => f), [], c + ' 有人用')
  }
  const css = (s) => [...noComment(s).matchAll(/([^{}]+)\{((?:"[^"]*"|[^{}"])*)\}/g)].map((m) => [m[1].split(',').map((x) => x.trim()), m[2].split(/;(?=(?:[^"]*"[^"]*")*[^"]*$)/).map((x) => x.trim()).filter(Boolean)])
  const cls = (x) => rule.dropClasses.some((c) => new RegExp('\\.' + c + '(?![\\w-])').test(x))
  const want = css(rd('pages/play/look-tokens.wxss'))
    .map(([s, d]) => [s.filter((x) => !cls(x)), d.filter((x) => !rule.dropVars.includes(x.split(':')[0].trim()))]).filter(([s, d]) => s.length && d.length)
  assert.deepEqual(css(rd(COPY)), want)
  assert.ok(want.length > 80)
})
