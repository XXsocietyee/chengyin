'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const draw = require('../playrun/story-page/film-draw.js')
const page = draw.load(draw.PLAY)
const card = draw.load(require.resolve('../../pages/play/dice-card.wxml'))
const all = nodes => nodes.flatMap(n => [n, ...all(n.kids || [])])
const native = n => n.tag === 'free-map' || n.tag === 'map'

test('正文所有模板、顶栏小图与雷达都没有活地图，显式打开的大地图和完成页保留', () => {
  assert.deepEqual(all(card.tree).filter(native), [])
  const maps = all(page.tree).filter(native)
  assert.deepEqual(maps.map(m => m.attrs.class), ['story-map__map', 'finsheet__routemap', 'finsheet__map-native'])
  assert.equal(maps[0].attrs['wx:elif'], '{{storyMap}}')
})

for (const name of ['diceLead', 'nextSeat', 'game', 'stopdone', 'prior', 'mini']) {
  test('不论旧地图是否忙碌都不再给 ' + name + ' 传地图挂载参数', () => {
    const nodes = all(page.tree)
    const host = name === 'mini' ? nodes.find(n => n.attrs?.['data-mini'])
      : name === 'game' || name === 'stopdone' ? nodes.find(n => n.attrs?.['wx:elif']?.includes("item.kind === '" + name + "' && modern") && (name === 'game' || n.attrs.data?.includes('subject:')))
      : name === 'prior' ? nodes.find(n => n.attrs?.data?.includes('m:dice.leads[c.id]'))
      : nodes.find(n => n.attrs?.id === name)
    assert.ok(host)
    const inside = all([host])
    assert.equal(inside.filter(native).length, 0)
    assert.ok(inside.some(n => name === 'mini' ? n.attrs?.catchtap === 'onDiceLead' : n.attrs?.is === 'stopCard'))
    assert.doesNotMatch(JSON.stringify(inside), /mapOn:|mapBusy|keepPin|dice\.stay|fmSubkey/)
  })
}
