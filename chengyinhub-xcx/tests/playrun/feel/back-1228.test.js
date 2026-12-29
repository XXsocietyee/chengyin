'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { createEnv } = require('../pet/lib/host')
const H = require('../../helpers/route-playthrough-page')
H.installGlobals()
const cfg = H.loadPageConfig()
const root = path.resolve(__dirname, '../../..')
const page = fs.readFileSync(root + '/pages/play/index.wxml', 'utf8')
const bag = fs.readFileSync(root + '/pages/play/theme-backpack.wxml', 'utf8')

for (const reducedMotion of [false, true]) test('系统返回逐层退到原章原位置，减弱动态 ' + reducedMotion, async t => {
  const env = createEnv({ root })
  const p = H.makePage(cfg, { topicId: 1 }), d = p.data
  const chapter = { id: 1, name: '甲' }
  Object.assign(d, { reducedMotion, chapterFull: true, chapter, chapterCards: [chapter, { id: 2, name: '乙' }],
    chapterParas: [{ kind: 'dream', images: [{ url: 'a' }, { url: 'b' }] }], themeBackpackOpen: true, chapterGameAnchor: 'row-12' })
  p._storyTop = 1370
  const mount = (file, data) => {
    const inst = env.make(file + '/index', data)
    t.after(() => inst.destroy())
    return inst
  }
  const back = async () => {
    await env.clock.wait(120)
    const guards = [...env.alive].filter(c => c.find(n => n.tag === 'page-container').length)
    assert.equal(guards.length, 1)
    const c = guards[0], hit = c.find(n => n.tag === 'page-container')[0]
    c.fire(hit, 'beforeleave')
    c.fire(hit, 'afterleave')
    await env.clock.wait(120)
    assert.deepEqual([p._storyTop, d.chapter.id, d.chapterGameAnchor], [1370, 1, 'row-12'])
  }
  const b = mount('pages/playkit/components/proto-bag', { show: true, reducedMotion, lookClass: 'look--stardust look-dice',
    bag: { items: [{ id: '1', name: '物品' }] } })
  b.on = name => {
    if (name !== 'close') return
    p[/<proto-bag\b[^>]*bind:close="(\w+)"/.exec(bag)[1]]()
    b.props({ show: d.themeBackpackOpen })
  }
  const item = () => b.find(n => n.at.bindtap === 'openItem')[0]
  b.tap(item())
  assert.ok(b.find(n => n.at.bindtap === 'backToBag').length)
  const guard = key => {
    const g = mount('components/cy/back-guard', { show: d[key].show })
    const handler = new RegExp('<cy-back-guard show="\\{\\{' + key + '\\.show\\}\\}" bind:back="(\\w+)"').exec(page)[1]
    g.on = name => { if (name === 'back') p[handler]() }
    return g
  }
  // 已覆盖的入口不能实际再点，用绑定的事件和同一个守卫栈模拟重叠到达。
  p[/catchtap="(openAlbum)"/.exec(page)[1]]({ currentTarget: { dataset: { i: 0 } } })
  const album = guard('album')
  p[/bindtap="(onPassPill)"/.exec(page)[1]]()
  assert.ok(d.chapterPick.show)
  const pick = mount('components/proto-pop', { show: true, reducedMotion, acts: d.chapterPick.acts, list: true })
  pick.on = name => { if (name === 'close') p[/id="chpick"[^>]*bind:close="(\w+)"/.exec(page)[1]]() }
  p.setData({ sheet: { show: true, node: { done: true } } })
  const sheet = guard('sheet')
  await back()
  if (!reducedMotion) { assert.ok(d.sheetOut); await new Promise(resolve => setTimeout(resolve, 600)) }
  assert.equal(d.sheet.show, false)
  sheet.props({ show: false })
  assert.ok(d.chapterPick.show && d.album.show && d.themeBackpackOpen)
  await back()
  assert.equal(d.chapterPick.show, false)
  pick.props({ show: false })
  assert.ok(d.album.show && d.themeBackpackOpen)
  await back()
  assert.equal(d.album.show, false)
  album.props({ show: false })
  assert.ok(d.themeBackpackOpen && b.self.data.detail)
  await back()
  assert.ok(d.themeBackpackOpen && item(), '从物品详情退回背包')
  await back()
  assert.equal(d.themeBackpackOpen, false)
})
