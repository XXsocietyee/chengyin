'use strict'
// z53:活动规则原来只有走完全程后的礼物卡里有,没走完(含深圳)的玩家看不到。寻树弹窗(千元抽奖 · N / 5)里加一个小链接,同一份规则模板,弹窗内换页。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.join(__dirname, '../..')
const DIR = 'pages/playkit/components/carol-trees/'
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')

function mount() {
  let def
  const prev = { C: global.Component, wx: global.wx }
  global.Component = (d) => { def = d }
  global.wx = { getStorageSync: () => ({}), setStorageSync() {} }
  try { const f = path.join(ROOT, DIR, 'index.js'); delete require.cache[f]; require(f) } finally { global.Component = prev.C }
  const vm = Object.assign({ setData(o) { Object.assign(this.data, o) }, triggerEvent() {} }, def.methods)
  vm.data = Object.assign(structuredClone(def.data), { show: false, inline: false, reducedMotion: true, topicId: '9920901', city: 'sz' })
  return { vm, show(v) { vm.data.show = v; def.observers.show.call(vm, v) }, done() { def.lifetimes.detached.call(vm); global.wx = prev.wx } }
}

test('没集齐、没走完也能打开规则;返回回到 5 棵树;关掉再开从树开始', () => {
  const h = mount()
  try {
    h.show(true)
    assert.equal(h.vm.data.doneCount, 0); assert.equal(h.vm.data.rulesOn, false)
    h.vm.toggleRules(); assert.equal(h.vm.data.rulesOn, true)
    h.vm.toggleRules(); assert.equal(h.vm.data.rulesOn, false)
    h.vm.toggleRules(); h.show(false); h.show(true)
    assert.equal(h.vm.data.rulesOn, false)
  } finally { h.done() }
})

test('链接只在弹窗的树格下面;规则页用同一份模板,换页时弹窗自己的标题、正文、「收到」都让开', () => {
  const w = read(DIR + 'index.wxml')
  assert.match(w, /^<import src="\.\.\/carol-end\/rules\.wxml" \/>/)
  assert.equal((w.match(/>活动规则</g) || []).length, 1)
  const pop = w.slice(w.indexOf('<proto-pop'), w.indexOf('</proto-pop>'))
  assert.match(pop, /<view wx:if="\{\{pick < 0\}\}" class="cr__l" bindtap="toggleRules"[^>]*>活动规则</)
  assert.match(pop, /<template wx:if="\{\{rulesOn\}\}" is="carolRules" \/>\s*<block wx:else>/)
  for (const k of ['kicker', 'title', 'body']) assert.ok(pop.includes(`${k}="{{rulesOn ? '' : ${k}}}"`), k)
  assert.ok(pop.includes('acts="{{rulesOn ? noActs : acts}}"'))
  assert.match(read(DIR + 'index.wxss'), /^@import "\.\.\/carol-end\/rules\.wxss";/)
})
