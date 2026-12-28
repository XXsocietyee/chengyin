'use strict'
// z55 结算分页条:用规范组件 cy-tabs;没有内容的那一页不出签;点签换页并收起半屏
require('../helpers/loaded-acts.js');
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.join(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')

test('分页条:战绩常在,其余按有没有内容出签', () => {
  const m = { exports: {} }
  new Function('module', read('pages/play/utils/wxs/fin-tabs.wxs'))(m)
  const keys = (...a) => m.exports.tabs(...a).map((t) => t.key)
  assert.deepEqual(keys(null, 0, null), ['rec'])
  assert.deepEqual(keys({ title: '结局' }, 2, null), ['rec', 'story', 'log'])
  assert.deepEqual(keys(undefined, false, { id: 1 }), ['rec', 'next'])
})

test('接线:cy-tabs 的 change 事件换页,同一页不重复 setData,换页时收起半屏', () => {
  assert.match(read('pages/play/index.wxml'), /<cy-tabs variant="chip" shared-slab="\{\{true\}\}" tabs="\{\{ft\.tabs\([^"]*finishRouteRecommendation \|\| finishPassOffer\)\}\}" active="\{\{finTab\}\}"[^>]*bind:change="onFinTab" \/>/)
  assert.equal(JSON.parse(read('pages/play/index.json')).usingComponents['cy-tabs'], '/components/cy/tabs/index')
  const pops = require('../../pages/play/utils/play-stage-pops.js')
  const page = Object.assign({ data: { finTab: 'rec', finAll: true }, n: 0, setData(p) { this.n += 1; Object.assign(this.data, p) } }, pops.methods())
  page.onFinTab({ detail: { key: 'rec' } }); assert.equal(page.n, 0)
  page.onFinTab({ detail: { key: 'next' } })
  assert.deepEqual(page.data, { finTab: 'next', finAll: false })
})
