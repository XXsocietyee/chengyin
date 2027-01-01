'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const rig = require('./rig')

for (const sky of [false,true]) test((sky ? 'Skyline' : 'WebView')+' 收包动画、快速重开、减弱动效与挂回渐隐', t => {
  t.mock.timers.enable({ apis:['setTimeout'] })
  const p = rig.page({ sky, modern:true, dice:{on:true} })
  const bag = rig.mount('pages/playkit/components/proto-bag/index.js', {})
  bag.selectOwnerComponent = () => p
  bag._attached = true
  const sync = v => {
    bag.data.show = v
    bag._syncSheet(v)
  }
  const maskOff = () => !!p.data.bagHeld
  sync(true)
  assert.equal(maskOff(),!sky)
  sync(false)
  assert.equal(bag.data.sheetOut,true)
  t.mock.timers.tick(390)
  assert.equal(bag.data.sheetOn,false)
  assert.equal(maskOff(),!sky)
  sync(true)
  t.mock.timers.tick(1000)
  assert.equal(maskOff(),!sky)
  bag.data.reducedMotion = true
  sync(false)
  assert.equal(bag.data.sheetOn,false)
  t.mock.timers.tick(1000)
  assert.equal(maskOff(),false)
})
