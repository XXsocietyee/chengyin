'use strict'
/* 真机 z35 Skyline Q74:故事流内嵌玩法打开时 ×36「Some keys are not unique while list updates: ""」,卡片空白要等弹层盖上才画。
 * glass-easel 取 key 的写法(DevTools 自带 WAService.js updateKeys):s = "*this"===键名 ? item : item[键名];null/undefined 记成 ""。
 * 只有 *this 特殊 —— wx:key="index" 取的是 item.index,元素没有 index 字段就全是 "",撞 key 后按 ""--n 补序号再 diff。
 * 钉住 components/cy 里三处:dropdown(字符串标签 / cells 对象都没有 index)、merchant-card(标签字符串)、skeleton(items 是 undefined 占位)。
 * 扫描器加「wx:key="index"」规则,option-sheet 的行对象自带 index,核过入 skyline-allow.json。 */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const { execFileSync } = require('child_process')

const ROOT = path.resolve(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')
// 与 glass-easel updateKeys 同口径
const keyOf = (item, name) => { const s = name === '*this' ? item : item == null ? undefined : item[name]; return s != null ? String(s) : '' }
const unique = (list, name) => { const ks = list.map((it) => keyOf(it, name)); return new Set(ks).size === ks.length }

test('取 key 口径:wx:key="index" 对没有 index 字段的元素全是 ""(这正是真机那条告警)', () => {
  assert.equal(unique(['甲', '乙'], 'index'), false)
  assert.equal(unique([{ label: 'a' }, { label: 'b' }], 'index'), false)
  assert.equal(unique([undefined, undefined], '*this'), false)
  assert.equal(unique([0, 1, 2], '*this'), true)
})

test('dropdown:普通档按下标数组 idx + *this,说明档 cells 带 k', () => {
  const wxml = read('components/cy/dropdown/index.wxml'), js = read('components/cy/dropdown/index.js')
  assert.match(wxml, /wx:for="\{\{cells\}\}" wx:key="k"/)
  assert.match(wxml, /wx:for="\{\{idx\}\}" wx:key="\*this"[\s\S]*?aria-label="\{\{labels\[item\]\}\}">\s*<text class="cdd__item-txt">\{\{labels\[item\]\}\}<\/text>/)
  assert.match(js, /return \{ k: i, label: labels\[i\]/)
  assert.match(js, /idx: labels\.map\(function \(_, i\) \{ return i; \}\)/)
  assert.ok(unique(['同名', '同名', ''].map((_, i) => i), '*this'), '重名 / 空标签也不撞')
})

test('merchant-card 标签(Set 去重的非空字符串)用 *this;skeleton 占位是 0..n-1', () => {
  assert.match(read('components/cy/merchant-card/index.wxml'), /wx:for="\{\{_tags\}\}" wx:key="\*this"/)
  const sk = read('components/cy/skeleton/index.wxml'), skjs = read('components/cy/skeleton/index.js')
  assert.equal((sk.match(/wx:for="\{\{items\}\}" wx:key="\*this"/g) || []).length, 8)
  assert.doesNotMatch(sk, /wx:key="index"/)
  assert.match(skjs, /const seq = \(n\) => Array\.from\(\{ length: n \}, \(_, i\) => i\);/)
  assert.doesNotMatch(skjs, /Array\.from\(\{ length: (?:n|Math\.max\(1, n\)) \}\)/)
})

test('扫描器:wx:key="index" 规则在;components/cy 里没有未核过的行', () => {
  assert.match(read('scripts/skyline-inventory.js'), /re: \/wx:key="index"\/g/)
  const items = JSON.parse(String(execFileSync(process.execPath, [path.join(ROOT, 'scripts/skyline-inventory.js'), '--json'], { cwd: ROOT, maxBuffer: 64 << 20 }))).items
  const rows = items.filter((r) => r.what === 'wx:key="index"')
  assert.ok(rows.length >= 1, '规则仍在出行')
  // 真机 Q107c(z49):游玩页范围里剩下的 wx:key="index" 全部是元素自带 index 字段、核过入清单的;没有未核过的行
  assert.deepEqual(rows.filter((r) => !r.ok).map((r) => r.file + ':' + r.line), [])
})
