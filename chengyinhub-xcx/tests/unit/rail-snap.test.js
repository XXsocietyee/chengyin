'use strict'
// 2026-12-14 业主「横滑的磁吸是歪的…滑完第二张也要吸到第一张的位置」:utils/rail-snap 的停靠点与接线合同。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')
const railSnap = require('../../utils/rail-snap.js')

test('停靠点:每张卡的首位,加「最右」;滑到底不把最后一张拽回去', () => {
  const { targetOf } = railSnap
  assert.equal(targetOf(0, 227, 771), 0)
  assert.equal(targetOf(100, 227, 771), 0)        // 没过半张:回第一张
  assert.equal(targetOf(130, 227, 771), 227)      // 过了半张:第二张吸到第一张的位置
  assert.equal(targetOf(460, 227, 771), 454)
  assert.equal(targetOf(771, 227, 771), 771)      // 已经到底:停在最右(681 是最近的卡位,但会切掉最后一张)
  assert.equal(targetOf(740, 227, 771), 771)      // 离最右更近:贴右
  assert.equal(targetOf(700, 227, 771), 681)      // 离卡位更近:回卡位
  assert.equal(targetOf(1300, 344.5, 1179), 1179) // 最后一张的卡位超出可滚范围:贴右
  assert.equal(targetOf(-30, 227, 771), 0)        // 回弹越界
  assert.equal(targetOf(800, 227, 771), 771)
  assert.equal(targetOf(172, 344.5, 5000), 0)
  assert.equal(targetOf(173, 344.5, 5000), 345)   // 目标取整到 px,真机一定滚得到
})

function harness(box) {
  const calls = []
  const timers = []
  const realSet = global.setTimeout
  const realClear = global.clearTimeout
  global.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length }
  global.clearTimeout = (id) => { if (id) timers[id - 1] = null }
  global.wx = { getWindowInfo: () => ({ windowWidth: 375 }) }
  const ctx = {
    data: {},
    createSelectorQuery() {
      return { select(sel) { calls.push(['select', sel]); return { fields() { return { exec(cb) { cb([Object.assign({ node: { scrollTo: (o) => calls.push(['scrollTo', o]) } }, box)]) } } } } } }
    },
  }
  // 表号不回收(和真 setTimeout 一样):到点的表只置空,不缩数组
  const fire = () => { timers.forEach((t, i) => { if (t) { timers[i] = null; t.fn() } }) }
  const ev = (type, detail) => ({ type, detail, currentTarget: { id: 'r1', dataset: { snap: '454' } } })
  return { ctx, calls, fire, ev, pending: () => timers.filter(Boolean).length, delays: () => timers.filter(Boolean).map((t) => t.ms), restore() { global.setTimeout = realSet; global.clearTimeout = realClear; delete global.wx } }
}

test('停手后按 data-snap 吸过去;手指按着先不吸,松手才起短表;同一处不来回拉', () => {
  const box = { scrollLeft: 130, scrollWidth: 1146, width: 375 }
  const h = harness(box)
  try {
    railSnap.on(h.ctx, h.ev('scroll', { scrollLeft: 130, scrollWidth: 1146 }))
    assert.deepEqual(h.delays(), [120])
    h.fire()
    assert.deepEqual(h.calls, [['select', '#r1'], ['scrollTo', { left: 227, animated: true }]])

    h.calls.length = 0
    railSnap.on(h.ctx, h.ev('dragstart', {}))
    railSnap.on(h.ctx, h.ev('scroll', { scrollLeft: 300, scrollWidth: 1146 }))
    assert.deepEqual(h.delays(), [600], '手指还按着:只留一张兜底的长表')
    box.scrollLeft = 300
    railSnap.on(h.ctx, h.ev('dragend', {}))
    assert.deepEqual(h.delays(), [120], '松手没有惯性也要吸')
    h.fire()
    assert.deepEqual(h.calls.pop(), ['scrollTo', { left: 227, animated: true }])

    h.calls.length = 0
    railSnap.on(h.ctx, h.ev('scroll', { scrollLeft: 300, scrollWidth: 1146 }))
    h.fire()
    assert.equal(h.calls.filter((c) => c[0] === 'scrollTo').length, 0, '同一处同一目标只试一次')

    box.scrollLeft = 227
    railSnap.on(h.ctx, h.ev('scroll', { scrollLeft: 227, scrollWidth: 1146 }))
    h.fire()
    assert.equal(h.calls.filter((c) => c[0] === 'scrollTo').length, 0, '已对齐不再滚')

    h.ctx.data.reducedMotion = true
    box.scrollLeft = 771
    railSnap.on(h.ctx, h.ev('scroll', { scrollLeft: 760, scrollWidth: 1146 }))
    box.scrollLeft = 760
    h.fire()
    assert.deepEqual(h.calls.pop(), ['scrollTo', { left: 771, animated: false }])

    // scroll-view 自己带左缩进:可视宽要扣掉,最右 = 1146 - (375 - 15.5) = 786
    h.ctx.data.reducedMotion = false
    Object.assign(box, { paddingLeft: '15.5px', paddingRight: '0px', scrollLeft: 780 })
    railSnap.on(h.ctx, h.ev('dragstart', {}))
    railSnap.on(h.ctx, h.ev('dragend', {}))
    h.fire()
    assert.deepEqual(h.calls.pop(), ['scrollTo', { left: 786, animated: true }])

    railSnap.on(h.ctx, h.ev('scroll', { scrollLeft: 10, scrollWidth: 1146 }))
    railSnap.clear(h.ctx)
    assert.equal(h.pending(), 0, '卸载清表')
    railSnap.on(h.ctx, { type: 'scroll', detail: {}, currentTarget: { id: 'r2', dataset: {} } })
    assert.equal(h.pending(), 0, '没写 data-snap 的不吸')
  } finally { h.restore() }
})

test('接线:卡带都带 id + data-snap + enhanced,三件事件进同一个 onRail;步长与 WXSS 的卡宽 + 间距一致', () => {
  const rails = [
    ['pages/index/index.wxml', 'recoRail', '689'], ['pages/index/index.wxml', 'evRail', '454'], ['pages/index/index.wxml', 'xmasRail', '604'],
    ['pages/roam/index.wxml', 'entryRail', '563'], ['pages/roam/index.wxml', 'tileRail', '327'], ['pages/roam/index.wxml', 'tripRail', '638'], ['pages/roam/index.wxml', 'liveRail', '443'],
    ['pages/templatedetail/shelf/index.wxml', 'featTopicRail', '642'], ['pages/templatedetail/shelf/index.wxml', 'featGameRail', '656'],
    ['pages/templatedetail/shelf/index.wxml', 'topicShelf{{ index }}', '{{ shelf.rows ? 642 : 444 }}'], ['pages/templatedetail/shelf/index.wxml', 'gameShelf{{ index }}', '604'],
    ['pages/templatedetail/templatedetail.wxml', 'nodeRail', '252'], ['pages/templatedetail/topic-detail/index.wxml', 'nodeRail', '252'],
    ['pages/topic/components/cy/merchant-cards/index.wxml', 'mcRail', '484'],
    ['pages/activity/official-detail/index.wxml', 'odCardRail', '356'],
    ['pages/square/detail/index.wxml', 'mediaRail', '{{merchantView ? 0 : 614}}'],
    ['subpackageB/pages/im/list/index.wxml', 'inviteRail', '644'],
    ['subpackageMember/components/cy/profile/index.wxml', 'orderRail', '520'], ['subpackageMember/components/cy/profile/index.wxml', 'projectRail', '660'],
    ['subpackageRoam/nearby/index.wxml', 'stripRail', '678'], ['subpackageRoam/nearby/index.wxml', 'poiQuoteRail', '489'], ['subpackageRoam/nearby/index.wxml', 'poiReviewRail', '489'],
  ]
  for (const [file, id, step] of rails) {
    const wxml = read(file)
    // 属性值里会有「>」(wx:if="{{ a > 1 }}"),不能按 [^>]* 切标签:从 id 往前找 <scroll-view,往后到本行行尾
    const tags = []
    for (let at = wxml.indexOf(`id="${id}"`); at >= 0; at = wxml.indexOf(`id="${id}"`, at + 1)) {
      const end = wxml.indexOf('\n', at)
      tags.push(wxml.slice(wxml.lastIndexOf('<scroll-view', at), end < 0 ? wxml.length : end))
    }
    assert.ok(tags.length >= 1, `${file} #${id}`)
    for (const tag of tags) {
      assert.ok(tag.includes(`data-snap="${step}"`), `${file} #${id} 步长`)
      assert.match(tag, /\benhanced\b/, `${file} #${id} 要 enhanced 才拿得到 ScrollViewContext`)
      assert.match(tag, /bindscroll="on(Rail|XmasRail|RailScroll)"/, `${file} #${id}`)
      assert.match(tag, /binddragstart="onRail" binddragend="onRail"/, `${file} #${id}`)
      assert.doesNotMatch(tag, /scroll-left=|paging-enabled(?!="\{\{false\}\}")/, `${file} #${id} 不再往 data 写 scroll-left / 整屏翻页`)
    }
    const js = read(file.replace(/\.wxml$/, '.js'))
    // 几个页面的契约测试用严格的 require 桩加载页面脚本:那几处在处理函数里就地 require,不占模块顶层
    assert.match(js, /onRail\(e\) \{ (railSnap|require\('(\.\.\/)+utils\/rail-snap\.js'\))\.on\(this, e\); \}/, file)
  }
  // 主题详情的节点卡 / 评价卡是普通 view 的 overflow-x:用原生 scroll-snap
  const topicWxss = read('pages/topic/index/index.wxss')
  assert.match(topicWxss, /\.topic \.det4 \.temp-list \.ul \{ scroll-snap-type: x mandatory; scroll-padding-left: 31rpx; \}/)
  assert.match(topicWxss, /\.topic \.det6 \.scroll-list \.li \{ scroll-snap-align: start; \}/)
})
