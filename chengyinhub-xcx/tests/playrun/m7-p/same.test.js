'use strict'
// 没开掷骰的主题和圣诞路线一处都不变：同一页走同一遍，把这次加的几处拿掉再走一遍，写进页面的、请求、分包、震动逐条一样
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { CASES, walk } = require('./trace.js')
const off = (dr) => { const { ping, came } = dr; dr.ping = () => {}; dr.came = () => false; return () => Object.assign(dr, { ping, came }) }

for (const c of CASES) test(c.name + '：和没加这些时逐条一样', async () => {
  const now = await walk(c), was = await walk(c, off)
  assert.ok(now.set.length > 10 && now.paras, '没真的走起来'); assert.equal(!!now.carol, c.name === '圣诞')
  assert.deepEqual(now, was)
  assert.deepEqual(now.dice, { on: false }); assert.equal(now.stage, false); assert.deepEqual(now.packs, []); assert.ok(!now.log.some((x) => x.includes('/check/run/'))); assert.ok(!now.set.some((x) => x.startsWith('font')))
  assert.deepEqual(now.buzz.slice(0, 2), ['light', 'medium'], '到站还是原来那一轻一重')
})
test('故事页的模板里，这次只在总控那个节点上加了一个属性', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../../pages/play/index.wxml'), 'utf8')
  assert.equal(src.split('dice.remote').length, 2); assert.match(src, /<view wx:if="\{\{dice\.ready && dice\.where === 'page'\}\}"[^>]*><run-stage id="diceStage" remote="\{\{!!dice\.remote\}\}"/, '没开掷骰时这一层不渲染')
})
