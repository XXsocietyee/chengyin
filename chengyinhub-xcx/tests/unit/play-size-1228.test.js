'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const read = file => fs.readFileSync(path.join(__dirname, '../../pages/play', file), 'utf8')

test('顶栏每局使用罗盘，雷达沿用平面图，不再带旧的存储键和原生地图定位规则', () => {
  assert.equal(require('../../pages/play/utils/play-topbar.js').data.navMap, false)
  assert.match(read('index.wxml'), /<image class="radar__img"[^>]+src="{{radarImg}}"/)
  assert.doesNotMatch(read('utils/play-topbar.js'), /cy_play_nav_mode|\bNAV_KEY\b/)
  assert.ok(!read('play-topbar.wxss').includes('.fx-story__radar-map'))
})

// 合并声明时保留每个选择器的完整限定，不能只剩最后一项或把减弱动态变成常态。
function sharedRule(file, selectors, body) {
  const rules = [...read(file).replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]+)\}/g)]
  const group = rules.filter(m => m[2].trim() === body && m[1].split(',').some(s => selectors.includes(s.trim())))
  assert.equal(group.length, 1)
  assert.deepEqual(group[0][1].split(',').map(s => s.trim()).sort(), selectors.sort())
}

test('顶栏三处减少动态效果共用同一条规则', () => {
  sharedRule('play-topbar.wxss', ['.chfull__tasks', '.chfull__opt-chev', '.chfull .hud2']
    .map(s => '.play--reduced-motion ' + s), 'transition:none;')
})

test('商家站卡的八个按压过渡使用同一条声明', () => {
  sharedRule('merchant/index.wxss', ['.mp-back', '.mp-addr', '.mp-opt__i', '.mp-sheet__err',
    '.mp-sheet__btn', '.mp-cta__ghost', '.mp-cta__main', '.mp-sheet__minor'], 'transition: var(--cy-tr-press);')
})

test('商圈卡片与选中项复用同值声明，选中颜色仍在普通选项之后', () => {
  const file = 'circle/index.wxss'
  sharedRule(file, ['.hero', '.subtitle', '.combination', '.invite', '.choice-active', '.complete'],
    'color: var(--cy-color-text-inverse);')
  sharedRule(file, ['.share-btn', '.readonly', '.offer', '.interaction', '.complete', '.cy-status'],
    'border-radius: var(--cy-radius-md);')
  const css = read(file)
  assert.ok(css.indexOf('.choice { color: var(--cy-color-text-secondary)') >= 0)
  assert.ok(css.indexOf('color: var(--cy-color-text-inverse)') > css.indexOf('.choice { color: var(--cy-color-text-secondary)'))
})
