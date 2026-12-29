'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { createRequire } = require('node:module')
const source = require.resolve('../../pages/play/utils/theme-backpack')
const own = createRequire(source)
const read = file => fs.readFileSync(file, 'utf8')
const ops = '../../../subpackagePass/play/utils/theme-backpack-ops.js'

test('拾取去重、轮询回包比对和奖励计时与原来的背包操作同包', () => {
  const before = read(source), after = read(own.resolve(ops))
  for (const key of ['collectPickedIds', 'refreshBagRoute', 'thoughtRowSignature', 'paintsThoughtRows', 'GAIN_LOOK', 'GAIN_MS']) {
    assert.ok(!before.includes(key), key)
    assert.ok(after.includes(key), key)
  }
})

test('从故事背包按钮进来，取包失败不打开，再点可打开；已拾取的物品不重发', async t => {
  const before = global.wx
  t.after(() => { global.wx = before })
  global.wx = { showToast() {} }
  const calls = []
  const load = id => own(id)
  load.async = async id => {
    calls.push(id)
    if (calls.length === 1) throw Error('断网')
    return own(id)
  }
  const mod = { exports: {} }
  new Function('require', 'module', 'exports', read(source))(load, mod, mod.exports)
  const bag = mod.exports
  const page = {
    ...bag.methods(assert.fail), data: { ...bag.data, lookOn: true },
    setData(patch) { Object.assign(this.data, patch) },
    refreshThemeBackpack() { return true }
  }
  const tap = read(own.resolve('../index.wxml')).match(/id="storyBag"[^\n]*?bindtap="(\w+)"/)[1]
  assert.equal(await page[tap](), false)
  assert.equal(page.data.themeBackpackOpen, false)
  await page[tap]()
  assert.equal(page.data.themeBackpackOpen, true)
  assert.equal(page.data.themeBackpackTab, 'items')
  page._roadPickupState = { carrying: { id: 'a' } }
  assert.equal(page.addPickupSurprise({ id: 'a' }), null)
  page.addPickupSurprise({ id: 'b' }, { rng: () => 0 })
  assert.equal(page.addPickupSurprise({ id: 'b' }), null)
  assert.equal(page.data.themeBag.items.filter(x => x.id === 'b').length, 1)
  assert.deepEqual(calls, [ops, ops])
})

test('两类背包行、控件和空态复用相同声明，小按钮仍能覆盖默认高度', () => {
  const css = read(own.resolve('../theme-backpack.wxss'))
  const rules = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]+)\}/g)]
  function shared(body, ...selectors) {
    const groups = rules.filter(m => m[2].trim() === body)
    assert.equal(groups.length, 1, body)
    assert.deepEqual(groups[0][1].split(',').map(s => s.trim()).sort(), selectors.sort())
  }
  shared('border-top:1rpx solid var(--cy-comp-sheet-player-divider)', '.tb-row + .tb-row', '.tb-detail-row + .tb-detail-row')
  shared('min-height:var(--cy-btn-h)', '.tb-button', '.tb-number')
  assert.ok(css.indexOf('min-height:var(--cy-btn-h)') < css.indexOf('.tb-button--small'))
  shared('color: var(--cy-comp-sheet-role-text-secondary);', '.theme-story-hud', '.hud2-line', '.ch-free', '.ch-empty')
  shared('font-size: var(--cy-font-label);', '.ch-free', '.ch-err', '.ch-empty', '.fx-tile__lock')
})
