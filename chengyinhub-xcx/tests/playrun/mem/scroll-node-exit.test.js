'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { queryObjects } = require('node:v8')
const fs = require('node:fs')
const H = require('../../helpers/route-playthrough-page.js')
const scroll = fs.readFileSync(H.WXML, 'utf8').match(/<scroll-view class="chfull__scroll [^>]*worklet:onscrollupdate="(\w+)"/)[1]

const runOnJS = fn => fn
function visit(pending, Marker, silent) {
  H.installGlobals()
  wx.worklet = { runOnJS }
  const p = H.makePage(H.loadPageConfig(), { topicId: 1 })
  p._sky = true
  p.marker = new Marker()
  Object.assign(p.data, { chapterFull: true, chapterParas: [{ text: '甲' }, { text: '乙' }], sky: true })
  p.data.dice.on = true
  p._tailOn()
  p[scroll]({ detail: { scrollTop: 300, scrollHeight: 2400 } })
  assert.equal(p._storyTop, 300)
  const node = { scrollTo() { assert.fail('退页后滚动') } }
  let reads = 0
  const query = p.createSelectorQuery
  p.createSelectorQuery = () => {
    const q = query(), select = q.select, fields = q.fields, exec = q.exec
    let sel, want
    q.select = s => { sel = s; return select(s) }
    q.fields = spec => { want = spec; return fields(spec) }
    q.exec = f => {
      if (sel === '#storyTail') { if (silent) f([{ top: 1200, height: 3000 }]); else pending.push(f) }
      else if (sel === '.chfull__scroll' && want?.node) {
        reads++
        if (silent) return pending.push(f)
        f([{ scrollTop: 300, height: 800, bottom: 800, node }])
      } else exec(f)
    }
    return q
  }
  p.setData({ chapterParas: [{ text: '甲' }] })
  assert.ok(p.data.tail)
  return { p, node, reads: () => reads }
}

for (const mode of ['滚动区不回', '章底不回且正等补量', '章底不回且已缓存滚动节点']) test('正文缩短后退页释放滚动节点与查询：' + mode, async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 10000 })
  class Marker {}
  const pending = []
  let w = visit(pending, Marker, mode === '滚动区不回')
  t.mock.timers.tick(80)
  assert.equal(w.reads(), 1)
  assert.equal(pending.length, 1)
  if (mode === '章底不回且已缓存滚动节点') {
    t.mock.timers.tick(160)
    assert.equal(w.p._tailBox.node, w.node)
  }
  w.p.onUnload()
  const n = w.reads()
  t.mock.timers.tick(2000)
  assert.equal(w.reads(), n)
  assert.ok(!w.p._tailBox)
  w = null
  t.mock.timers.reset()
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(queryObjects(Marker), 0, '未回的章底查询不能持有已卸载页面')
  pending.forEach(reply => reply([{ top: 5, height: 200 }]))
})
