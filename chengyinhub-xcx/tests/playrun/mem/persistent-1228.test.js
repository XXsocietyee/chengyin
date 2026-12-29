'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const path = require('node:path'), fs = require('node:fs')
const { component } = require('../story-page/mount.js')
const H = require('../../helpers/route-playthrough-page.js')
const tags = require('../../../pages/play/index.json').usingComponents
const file = tag => path.join(__dirname, '../../..', tags[tag])

for (const end of ['hide', 'detached', 'show']) test('队伍层 ' + end + ' 后不接上次轮询的回包', t => {
  H.installGlobals()
  const calls = []
  global.getApp = () => ({ sendRequest: r => calls.push(r) })
  const c = component(file('cy-team-social'), { activityId: 7 })
  c.up()
  t.after(() => { if (c.live) c.gone() })
  assert.equal(calls.length, 1)
  if (end === 'detached') c.gone()
  else c.pageLife('hide')
  assert.ok(!c._t)
  if (end === 'show') {
    c.pageLife('show')
    calls[1].success({ code: 200, data: { available: true } })
    assert.ok(c.data.v.show)
    const timer = c._t
    calls[0].fail({ code: 404 })
    assert.ok(timer && c._t === timer)
  } else {
    const count = c.sent.length
    calls[0].success({ code: 200, data: { available: true } })
    assert.equal(c.sent.length, count)
    assert.ok(!c._state)
  }
})

test('背包徽章飞入，页面量到图标时组件已拆，不再查卡片', () => {
  H.installGlobals()
  let send
  global.getCurrentPages = () => [{ setData() {}, createSelectorQuery() {
    return { select() { return this }, boundingClientRect(cb) { send = cb; return this }, exec() {} }
  } }]
  const c = component(file('proto-bag'), { lookClass: 'look--cyber look-dice' })
  c.draw = () => {}   // 只挂徽章的宿主，背包内容未打开
  c.createSelectorQuery = () => assert.fail('组件已拆')
  c.up()
  c.setData({ drop: { badges: [{ code: 'x', name: '测试' }] } })
  assert.ok(c.data.badge)
  c.setData({ drop: null })
  assert.ok(c.data.badge.out)
  c.gone()
  send({ left: 1, top: 1, width: 25, height: 25 })
})

test('陪伴角色从绑定的按钮戳一下，退出时取消复位定时器', t => {
  H.installGlobals()
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const f = file('cy-play-companion'), c = component(f, {})
  c.up()
  c.setData({ show: true, info: { kind: 'cat', name: '测试' } })
  const tap = fs.readFileSync(f + '.wxml', 'utf8').match(/class="cpn__stage" bindtap="(\w+)"/)[1]
  c[tap]()
  assert.ok(c.data.happy && c.data.pokeKey)
  c.gone()
  c.setData = () => assert.fail('退出后写入')
  t.mock.timers.tick(3000)
})
