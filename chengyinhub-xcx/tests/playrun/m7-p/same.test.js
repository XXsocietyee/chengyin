'use strict'
// 没开掷骰的主题和圣诞路线一处都不变：同一页走同一遍，把这次加的几处拿掉再走一遍，写进页面的、请求、分包、震动逐条一样
const test = require('node:test'), assert = require('node:assert/strict')
const { CASES, walk } = require('./trace.js')
const off = (dr) => { const { ping } = dr; dr.ping = Object.assign(() => {}, { came: () => false }); return () => { dr.ping = ping } }

for (const c of CASES) test(c.name + '：和没加这些时逐条一样', async () => {
  const now = await walk(c), was = await walk(c, off)
  assert.ok(now.set.length > 10 && now.paras, '没真的走起来'); assert.equal(!!now.carol, c.name === '圣诞')
  assert.deepEqual(now, was)
  assert.equal(now.dice.on, false); assert.deepEqual(Object.keys(now.dice).filter((k) => !['on', 'look', 'pal', 'leads', 'cards', 'seat', 'maps', 'mini'].includes(k)), []); assert.equal(now.stage, false); assert.deepEqual(now.packs, []); assert.ok(!now.log.some((x) => x.includes('/check/run/'))); assert.ok(!now.set.some((x) => x.startsWith('font')))
  assert.deepEqual(now.buzz.slice(0, 2), ['light', 'medium'], '到站还是原来那一轻一重')
})
