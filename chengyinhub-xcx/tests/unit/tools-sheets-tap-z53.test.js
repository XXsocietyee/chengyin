'use strict'
// 真机 z53 Q110h(Skyline 安卓):游玩工具 → 提示,底部卡画出来了,「好的」和 × 都点不动,只有系统返回关得掉。
// 返回与 × 走同一个 close(proto-pop/sheet onBack / onX → proto-sheets onClose),所以不是没绑,是点按没落到卡上:
// 卡壳(.shw fixed)套在 .ps-layer(fixed)里,中间的组件宿主高 0(Skyline position 默认 relative,没有 static)。
// 提示 / 站点奖励 / 我的记录 / 设置 / 这一趟 / 分享卡同一个壳,一起修。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.join(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')
const DIR = 'pages/playkit/components/proto-sheets/'
const rule = (css, sel) => {
  const m = css.replace(/\/\*[\s\S]*?\*\//g, '').split('}').map((r) => r.split('{')).find((r) => r[1] && r[0].trim() === sel)
  return m ? Object.fromEntries(m[1].split(';').map((d) => d.split(':').map((x) => x.trim())).filter((d) => d[1])) : null
}

test('proto-sheets 里每一张底部卡:Skyline 下宿主铺满 .ps-layer,遮罩改 absolute;WebView 不变', () => {
  const wxml = read(DIR + 'index.wxml'), css = read(DIR + 'index.wxss')
  const sheets = wxml.match(/<proto-sheet\b[^>]*>/g)
  assert.equal(sheets.length, 2)
  for (const s of sheets) assert.match(s, /class="ps-fill"/)
  assert.match(wxml, /class="ps-layer \{\{_sky \? 'is-sky' : ''\}\}"/)
  const fill = rule(css, '.ps-layer.is-sky .ps-fill')
  assert.ok(fill, '缺 Skyline 铺满规则')
  assert.equal(fill.position, 'absolute')
  for (const k of ['top', 'right', 'bottom', 'left']) assert.equal(fill[k], '0')
  assert.equal(fill['--shw-pos'], 'absolute')
  assert.equal(rule(css, '.ps-fill'), null, '不带门的规则会动 WebView')
  assert.equal(rule(read('components/proto-pop/sheet/index.wxss'), '.shw.is-sky').position, 'var(--shw-pos,fixed)')
})

test('只在 renderer = skyline 时挂 _sky;「好的」/ × 与系统返回同一个 close', () => {
  let def
  const prev = global.Component
  global.Component = (d) => { def = d }
  try { const f = path.join(ROOT, DIR, 'index.js'); delete require.cache[f]; require(f) } finally { global.Component = prev }
  for (const renderer of ['skyline', 'webview']) {
    const vm = { renderer, data: {}, setData(p) { Object.assign(this.data, p) } }
    def.lifetimes.attached.call(vm)
    assert.equal(!!vm.data._sky, renderer === 'skyline')
  }
  const fired = []
  def.methods.onClose.call({ triggerEvent: (n) => fired.push(n) })
  assert.deepEqual(fired, ['close'])
  assert.match(read(DIR + 'index.wxml'), /class="ps__ok" catchtap="onClose"/)
})

test('游玩工具打开的其他底部卡(人物表 / 线索 / 证据 / 游玩记录)直接挂在页面层,没有套进 fixed 层', () => {
  const page = read('pages/play/index.wxml')
  for (const [file, tag] of [['pages/play/play-help.wxml', 'list-sheet'], ['pages/play/cast-play.wxml', 'list-sheet']]) {
    const src = read(file).replace(/<!--[\s\S]*?-->/g, '').replace(/<wxs\b[\s\S]*?(?:\/>|<\/wxs>)/g, '')
    for (const m of src.matchAll(new RegExp('<' + tag + '\\b', 'g'))) {
      const before = src.slice(0, m.index)
      assert.equal((before.match(/<view\b/g) || []).length, (before.match(/<\/view>/g) || []).length, file + ':' + tag + ' 外面不许再包层')
    }
  }
  assert.match(page, /<view class="theme-dark"><cy-theme-records /)
  assert.match(read('pages/playkit/components/list-sheet/index.wxml'), /\n<proto-sheet /, 'list-sheet 根就是底部卡')
})
