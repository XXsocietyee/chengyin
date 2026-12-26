'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const W = require('./lib/wxml.js')

// 只给本用例的模拟挂载器换两个内部名字。否则它覆盖组件的 draw，组件的 gone 又覆盖它的卸载函数。
const Module = require('node:module')
const mount = require.resolve('../story-page/mount.js')
const compile = Module.prototype._compile
try {
  Module.prototype._compile = function (src, file) {
    if (file === mount) src = src.replaceAll('c.draw', 'c.renderChildren').replaceAll('.gone()', '.unmountChild()').replace('c.gone =', 'c.unmountChild =')
    return compile.call(this, src, file)
  }
  require(mount)
} finally {
  Module.prototype._compile = compile
}
const { X, open, opening, sleep } = require('../m7-bag/kit.js')
const read = file => W.parse(fs.readFileSync(path.join(X, 'pages', file + '.wxml'), 'utf8'))
const story = read('play/index'), top = read('play/dice-top'), mode = read('playrun/components/run-pet-mode/index')
function buttons(tpl, data) {
  const nodes = []
  W.walk(W.expand(tpl, data), n => { if (n.at && n.at.bindtap) nodes.push(n) })
  return nodes
}
function tap(c, node) {
  assert.ok(node, '缺少可点的入口')
  const a = node.at
  c[a.bindtap]({ currentTarget: { dataset: { do: a['data-do'], i: a['data-i'], turn: a['data-turn'] } } })
}

test('故事到站 → 宠物问话 → 出示 → 背包丢弃，迟到的追问不能变成主问题', async t => {
  const w = await open({ topic: 9, rolls: [15] })
  t.after(() => w.close())
  await opening(w)
  await w.right()
  const p = w.page
  await w.until(() => w.run.leg?.play === 'ask' && p.data.dice.face, '问话站')
  // 合成距离，先远后近，只让宿主算距离，不给组件塞 leg 或 run。
  p.setData({ nextNode: { ...p.data.nextNode, lat: 1, lng: 1 }, 'flowCompass.state': 'far' })
  p._loc = { latitude: 2, longitude: 1 }
  p._dicePet.locate()
  const storyButtons = buttons(story, {
    ...p.data, plim: { head: x => x, end: () => true, go: () => false }, img: { one: x => x, fit: x => x },
    lk: { rows: () => [] }, hud: { topBanner: () => '' }, helpHere: { on: () => false }, ring: { svg: () => '' }
  })
  tap(p, storyButtons.find(n => n.at['data-do'] === 'open'))
  const pet = () => w.stage.c.kids['run-pet-mode']
  await w.until(() => pet()?.data.face === 'road', '还在路上')
  const c = pet()
  assert.ok(c.data.data.leg.m > 20)
  assert.ok(!buttons(mode, c.data).some(n => ['tapPart', 'tapOption'].includes(n.at.bindtap)))
  assert.equal(c.data.log.length, 0)
  assert.equal(w.op('ask'), 0)
  p._loc = { latitude: 1, longitude: 1 }
  p._dicePet.locate()
  await w.until(() => c.data.part?.now, '到站按钮')
  assert.deepEqual(c.data.run.items, w.run.items)
  assert.equal(c.data.data.leg.stop, 2)
  assert.ok(c.data.data.leg.ask.items.every(q => !q.give))
  const item = w.run.items[0]
  assert.equal(typeof item.id, 'string')
  assert.equal(typeof item.stop, 'number')
  const find = (action, key) => buttons(mode, c.data).find(n => n.at.bindtap === action && (key === undefined || n.at['data-i'] === key))
  const pick = key => tap(c, find('tapOption', key))
  tap(c, find('tapPart'))
  pick('bag')
  const shown = buttons(mode, c.data).find(n => n.at.bindtap === 'tapOption' && W.text(n) === item.name)
  tap(c, shown)
  await w.until(() => c.gs.back, '出示后可追问')
  const stale = find('tapOption', 0)
  assert.ok(stale)
  tap(p, buttons(top, p.data).find(n => n.at['data-do'] === 'bag'))
  await w.until(() => p.data.themeBackpackOpen && !p.data.themeBagBusy, '背包')
  assert.equal(w.press('DISCARD', 'run:' + item.stop), true)
  await w.until(() => !c.data.run.items.length, '物品移出背包')
  p.closeThemeBackpack()
  await w.until(() => !c.data.ice, '收起背包')
  assert.equal(c.gs.back, null)
  tap(c, stale)
  await sleep(600)
  assert.equal(w.op('ask'), 0)
  assert.deepEqual(c.gs.left, [0, 1])
  tap(c, find('quit'))
  tap(c, find('tapPart'))
  pick('bag')
  assert.ok(find('tapOption', 'clue'))
  assert.ok(!find('tapOption', shown.at['data-i']))
  pick('fold')
  const main = find('tapOption', 1)
  tap(c, main)
  tap(c, main)
  await w.until(() => c.data.run.items.some(x => x.from === 'ask'), '问话赠品')
  assert.equal(w.op('ask'), 1)
  assert.equal(c.data.run.items.length, 1)
  assert.equal(c.data.run.items[0].stop, 2)
  await w.until(() => c.gs.st === 'you', '恢复主问题')
  pick(0)
  await w.until(() => c.gs.back, '旧反问')
  pick(0)
  await w.until(() => c.data.options.some(q => q.fin), '收尾')
  pick(0)
  await w.until(() => c.data.end?.win, '聊完了')
  assert.equal(w.op('ask'), 2)
  assert.equal(c.data.run.items.length, 1)
  tap(c, find('tapClose'))
  await w.until(() => w.scene === 'story', '回到故事')
})
