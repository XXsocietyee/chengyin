'use strict'
// 底栏弹簧(2026-12-05,liquid-rebound 原型 §3):按下图标沉到 .86、弹跳档弹回;选中软胶囊从 60% 宽长满;
// 换 tab 成功一次轻触感;每页一个底栏实例,各自停在自己那格(2026-12-14 起切 tab 不重放上一格)。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { createRequire } = require('node:module')

const ROOT = path.resolve(__dirname, '../..')
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8')

function load(globals) {
  let def
  const file = path.join(ROOT, 'components/tabBar/index.js')
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), Object.assign({
    Component: (v) => { def = v }, require: createRequire(file), console, setTimeout, clearTimeout, Date,
    getCurrentPages: () => [], Behavior: (b) => b,
  }, globals), { filename: file })
  return def
}

function mount(def, data) {
  const sets = []
  const comp = Object.assign({}, def.methods, {
    data: Object.assign({ mode: def.properties.mode.value, activePath: '', activeKey: '' }, JSON.parse(JSON.stringify(def.data)), data),
    setData(v, cb) { sets.push(Object.assign({}, v)); Object.assign(this.data, v); if (cb) cb() },
  })
  return { comp, sets }
}

test('换 tab:不再记离开的格子;switchTab 成功才震一次轻触感', (t) => {
  const globalData = {}
  const vib = []
  const wx = { switchTab: (o) => o.success && o.success(), vibrateShort: (o) => vib.push(o.type), getStorageSync: () => '' }
  // utils/motion.js 的 haptic 读的是真全局 wx(它经 require 加载,不在 vm 沙箱里)
  global.wx = wx
  t.after(() => { delete global.wx })
  const def = load({ wx, getApp: () => ({ globalData }) })
  const { comp } = mount(def, { active: 0 })
  comp.onChange({ currentTarget: { dataset: { index: 2 } } })
  assert.deepEqual(globalData, {}, '新页不重放上一格,不用记来源')
  assert.deepEqual(vib, ['light'])

  const failing = load({ wx: Object.assign({}, wx, { switchTab: (o) => o.fail && o.fail({}) }), getApp: () => ({ globalData }), console: { error() {} } })
  vib.length = 0
  mount(failing, { active: 0 }).comp.onChange({ currentTarget: { dataset: { index: 1 } } })
  assert.deepEqual(vib, [], '切换失败不震')

  vib.length = 0
  mount(def, { active: 0, reducedMotion: true }).comp.onChange({ currentTarget: { dataset: { index: 1 } } })
  assert.deepEqual(vib, [], '减少动态效果不震')
})

// 2026-12-14 业主「一级页面切换不要闪」:tab 页实例常驻,切回来时栏本来就停在自己;
// 旧的「先退回上一格、下一帧再换回自己」让两枚图标 src 来回换两次、胶囊一灭一亮 —— 那就是闪。
test('切回已打开的 tab:栏已停在自己,show 零 setData(不退回上一格)', () => {
  const globalData = { tabBarLeaving: { mode: 'consumer', index: 0, at: Date.now() } }
  const def = load({ wx: { getStorageSync: () => '' }, getApp: () => ({ globalData }),
    getCurrentPages: () => [{ route: 'pages/roam/index' }] })
  const { comp, sets } = mount(def, { active: 1 })
  comp.updateActive()
  assert.deepEqual(sets, [])
  assert.equal(def.data._dip, undefined, '没有「首帧停在 .86」那一格')
})

test('新开的 tab 页:底栏挂载时一次落到自己(并进首帧数据),不经过上一格', () => {
  const def = load({ wx: { getStorageSync: () => '' }, getApp: () => ({ globalData: {} }),
    getCurrentPages: () => [{ route: 'pages/member/index/index' }] })
  const { comp, sets } = mount(def, { active: 0 })
  comp.updateActive()
  assert.deepEqual(sets, [{ active: 4 }])
  const merchant = mount(def, { active: 0, mode: 'merchant', activeKey: 'relation', list: [{ key: 'workbench' }, { key: 'marketing' }, { key: 'template' }, { key: 'relation' }] })
  merchant.comp.updateActive()
  assert.deepEqual(merchant.sets, [{ active: 3 }])
})

test('样式:图标按下 .86、松手弹跳档;胶囊 60% → 满宽走标准弹簧;减动效只淡', () => {
  const css = read('components/tabBar/index.wxss')
  const wxml = read('components/tabBar/index.wxml')
  assert.match(wxml, /hover-class="tabbar__li--press"/)
  assert.match(wxml, /<view class="tabbar__pill" aria-hidden="true"><\/view>/)
  assert.match(css, /\.tabbar__icon\s*\{[^}]*transform var\(--cy-motion-spring-bouncy\) var\(--cy-spring-bouncy\)/)
  assert.match(css, /\.li\.tabbar__li--press \.tabbar__icon \{ transform: scale\(\.86\);/)
  assert.doesNotMatch(css + wxml, /tabbar__li--dip|_dip/, '不再有「首帧落下」的沉降态')
  assert.match(css, /\.tabbar__pill \{[^}]*transform: scaleX\(\.6\);/)
  assert.match(css, /\.li\.active \.tabbar__pill \{[^}]*transition: transform var\(--cy-motion-spring\) var\(--cy-spring\)/)
  assert.match(css, /\.tabbar\.tabbar--reduced-motion \.list \.ul \.li\.active \.tabbar__pill \{ transform: none; transition: opacity var\(--cy-motion-crossfade\) linear; \}/)
  // 只动 transform / opacity
  const pillRules = css.match(/[^}]*tabbar__(?:pill|li--)[^{]*\{[^}]*\}/g) || []
  for (const r of pillRules) {
    const t = /transition:\s*([^;]+)/.exec(r)
    if (!t || t[1].trim() === 'none') continue
    for (const seg of t[1].split(',')) assert.match(seg.trim(), /^(transform|opacity)\b/, r)
  }
})
