'use strict'
/* proto/pop-geometry-1208:同一批弹层里的数据缺口:背包读数卡 / 邮票的类数组,与 WXML 里读不到的 .length。
 * 现象与根因见 docs/handoff/proto-parity-1208/POP-GEOMETRY.md「同一批卡里的数据缺口」。 */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')

const ROOT = path.join(__dirname, '..', '..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')

test('这几张卡的 WXML 不读 .length(视图层读不到,#148);条数在 JS 里算好', () => {
  for (const f of ['pages/play/theme-backpack.wxml', 'pages/play/theme-plan-list.wxml', 'pages/playkit/components/proto-bag/index.wxml', 'pages/playkit/components/list-sheet/index.wxml']) {
    assert.doesNotMatch(read(f).replace(/<!--[\s\S]*?-->/g, ''), /\.length\b/, f)
  }
  const { countsOf } = require('../../pages/play/utils/theme-backpack.js')
  assert.deepEqual(countsOf({ items: [1, 2], clues: { 0: 'a', 1: 'b', 2: 'c' } }), { items: 2, clues: 3, pendingRows: 0, actionRows: 0, planRows: 0, planMaterials: 0, tradeTargets: 0, tradeRows: 0 })
})

test('背包读数卡 / 邮票:类数组进来也照常读(原型 5 / 10 / 3,邮票 0 / 8 枚)', () => {
  const bag = require('../../pages/playkit/components/proto-bag/index.js')
  const rows = { 0: { key: 'hp', name: '生命值', value: 5, max: 5 }, 1: { key: 'stamina', name: '体力', value: 10, max: 10 }, 2: { key: 'luck', name: '幸运值', value: 3, max: 5 } }
  assert.deepEqual(bag.statModel(rows, {}).map((r) => r.value), [5, 10, 3])
  assert.deepEqual(bag.statModel([rows[2], rows[0], rows[1]], {}).map((r) => r.name), ['生命值', '体力', '幸运值'])
  const nodes = {}; for (let i = 0; i < 8; i++) nodes[i] = { id: i, name: '站' + i, done: false }
  const st = bag.stampModel(nodes, 'look look--paper look-palette--default', '上海')
  assert.equal(st.total, 8); assert.equal(st.rows.length, 0); assert.equal(st.kind.noun, '路上的邮票')
  assert.deepEqual(bag.toList(null), []); assert.deepEqual(bag.toList([1]), [1])
})

test('背包组件不按 Array 卡类型:类数组的 nodes / tabs 不被框架重置成 [](邮票「0 / 0」的根因)', () => {
  let def = null
  const saved = global.Component
  global.Component = (d) => { def = d }
  try {
    delete require.cache[require.resolve('../../pages/playkit/components/proto-bag/index.js')]
    require('../../pages/playkit/components/proto-bag/index.js')
  } finally { global.Component = saved }
  assert.equal(def.properties.nodes.type, null)
  assert.equal(def.properties.tabs.type, null)
})

test('预览夹具喂原型开局状态,经 present() → 背包读数卡 = 5 / 10 / 3', () => {
  const src = read('scripts/_shot_parity.js')
  const m = /themeView: (\{[^\n]*\}),\n/.exec(src)
  assert.ok(m, '_shot_parity convert() 带 themeView')
  const view = Function('t', 'return ' + m[1])({ id: 'x' })
  const { present } = require('../../pages/play/utils/theme-backpack.js')
  const bagMod = require('../../pages/playkit/components/proto-bag/index.js')
  const b = present(view, [])
  assert.deepEqual(bagMod.statModel(b.valueRows, b.names || null).map((r) => r.name + '=' + r.value), ['生命值=5', '体力=10', '幸运值=3'])
  assert.match(read('pages/play/index.js'), /if \(that\.data\.isPreview && d\.themeView && typeof that\._applyThemeView === 'function'\) that\._applyThemeView\(d\.themeView\);/)
})

test('背包物品页不再另列「生命值 5 / 5」一行(原型只有顶上的读数卡)', () => {
  assert.doesNotMatch(read('pages/play/theme-backpack.wxml').replace(/<!--[\s\S]*?-->/g, ''), /wx:if="\{\{lookOn && themeBag\.hpEnabled\}\}"/)
})
