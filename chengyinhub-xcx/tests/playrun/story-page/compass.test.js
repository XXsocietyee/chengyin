'use strict'
// 点罗盘：路线没坐标也出导航卡，故事留着。以前会把故事关掉，只剩一张空地图层，回不来。
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const { open } = require('./kit.js'), nav = require('../m7-nav/kit.js'), { GRID, manifest } = require('../m7-nav/sample.js')
const bare = (page) => { page.data.nodes.forEach((n) => { n.lat = n.lng = null }); page.data.fmNodes = page.data.fmNodes.map((n) => ({ nodeId: n.nodeId })); page.data.fmPolyline = []; page.data.nextNode = page.data.nodes.find((n) => !n.done) || null; return page }

for (const dice of [true, false]) {
  test('真页面，' + (dice ? '开了' : '没开') + '掷骰，站没坐标：点罗盘故事还在，关了卡还在原来那一行', async (t) => {
    const w = await open(dice ? { rolls: [15] } : { dice: false, topic: 9 }); t.after(() => w.close()); const p = w.page; await w.enter()
    if (dice) { await w.tap('run-duel'); await w.until(() => w.run.start, '掷出'); if (!w.run.start.final) await w.tap('run-duel', 1); await w.tap('run-duel'); await w.tap('run-open'); await w.tap('run-points'); await w.until(() => w.run.stat, '分好点'); await w.tap('run-points') }
    await w.until(() => p.data.order === 'read', '到正文'); await w.until(() => p.data.chapterFull && p.data.chapterParas.length, '故事'); assert.ok(!(p.data.fmNodes || []).some((n) => n.lat && n.lng), '样例本来就没坐标')
    p._storyTop = 640; const words = p.data.chapterParas.length
    for (let i = 0; i < 2; i += 1) {
      p.onNavTap(); assert.equal(p.data.chapterFull, true, '故事没了')
      if (dice) {   // 开了掷骰：画的那张路线图，卡上是下一站
        assert.deepEqual([p.data.storyMap, p.data.dice.map.flat, p.data.mapPopup.show], [true, true, false]); assert.ok(p.data.dice.map.k && p.data.dice.map.name && !p.data.dice.map.lat); p.closeStoryMap(); assert.deepEqual([p.data.storyMap, p.data.dice.map], [false, null])
      } else {
        await w.until(() => p.data.mapPopup.show, '出导航卡'); assert.equal(p.data.storyMap, false)
        const s = p.data.mapPopup.info.stop; assert.ok(s.num >= 1 && s.name, '第几站、站名'); assert.ok(!s.lat); p.closeMapPopup(); assert.equal(p.data.mapPopup.show, false)
      }
      assert.equal(p.data.chapterFull, true); assert.equal(p._storyTop, 640); assert.equal(p.data.chapterParas.length, words)
    }
    p.openStoryMap(); p.continueNext(); assert.equal(p.data.chapterFull, true, '别的入口也不关故事')
    p.closeChapterFull(); assert.equal(p.data.chapterFull, false); p.openLeaveConfirm(); assert.equal(p.data.leavePop.show, true); p.onLeaveConfirm({ detail: { value: 0 } })
    await w.until(() => p.data.chapterFull && !p.data.leavePop.show, '「留在故事里」把故事打开'); assert.equal(p.data.chapterParas.length, words); assert.equal(p.data.chapterGate.show, false, '开场又放了一遍')
  })
}

test('卡上：没坐标只写第几站和站名，不出「导航去这里」；有没有烘图都一样', async () => {
  const RF = require(path.join(nav.X, 'pages/play/utils/route-fly.js'))
  for (const layout of [null, RF.layoutFromManifest(manifest(GRID))]) {
    const k = nav.open({ grid: GRID, layout, done: 2 }); bare(k.page); k.page.openMapPopup(); await nav.settle()
    const v = k.view(); assert.ok(v, '没出卡'); assert.equal(v.title, '导航 · 第 3 站'); assert.equal(v.sub, k.page.data.nodes[2].name); assert.equal(v.left, ''); assert.ok(!v.info.stop.lat); assert.equal(k.opened.length, 0)
    k.page.closeMapPopup()
  }
  const wxml = require('node:fs').readFileSync(path.join(nav.X, 'pages/playkit/components/map-popup/index.wxml'), 'utf8')
  assert.match(wxml, /wx:if="\{\{info\.stop\.lat\}\}" bindtap="onNavigate"/)
})
