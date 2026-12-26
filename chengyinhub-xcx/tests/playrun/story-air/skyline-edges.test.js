'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const { page, style } = require('../m7-i/render.js')
const { parse } = require('../story/lib/wxml.js')
const { build } = require('../../../pages/playrun/components/story-air/model.js')
const { FADE, pad } = require('../../../pages/playrun/story/page-edges.js')

const edge = { top: 144, bottom: 149 }
const child = (node, cls) => node.kids.find(n => n.tag && (n.attrs.class || '').split(' ').includes(cls))
function render(patch = {}, more = {}) {
  const dice = { on: true, ready: true, scene: 'story', look: 'stardust', pal: 'default', h: 844, fall: '', edge, ...patch }
  const html = page({ chapterFull: true, chapter: {}, chapterParas: [], chapterGate: {}, chrome: {}, quiz: {}, playKit: {},
    lookClass: 'look-dice look--' + dice.look + ' look-palette--default', lookOn: true, sky: true, dice, ...more }, 'chfull')
  // 渲染器输出 HTML，交回 WXML 解析器前补齐 img 自闭合。
  const root = child(parse(html.replace(/<img\b[^>]*>/g, '$&</img>'))[0], 'chfull'), stage = child(root, 'chfull__stage')
  return { html, stage, edges: child(root, 'chfull__edges'), air: child(root, 'dice-air') }
}

test('四套 Skyline 只挂跟正文一起倒的 cover，收边不在滚动区里', () => {
  for (const look of ['stardust', 'paper', 'survival', 'cyber']) {
    const { html, stage, edges } = render({ look, fall: 'down#11' })
    assert.equal(html.match(/data-tag="story-veil"/g).length, 1)
    const cover = child(stage, 'dice-veil').attrs
    assert.deepEqual([cover['data-tag'], cover.cover, cover.look, cover.fall], ['story-veil', 'true', look, 'down#11'])
    assert.equal(edges.attrs['aria-hidden'], 'true')
    assert.match(edges.attrs.class, /is-off/)
    for (const fall of ['up#12', '']) assert.doesNotMatch(render({ look, fall }).edges.attrs.class, /is-off/)
  }
  assert.match(render({ veil: true }).edges.attrs.class, /is-off/)
  assert.equal(render({ ready: false }).edges, undefined)
  assert.equal(render({ edge: null }).edges, undefined)
  const web = render({}, { sky: false })
  assert.doesNotMatch(web.html, /story-veil|chfull__edge/)
  assert.match(web.stage.attrs.style, /--rt:144px;--rb:0px/)
})

test('宠物只撑高留白，正文底边是独立的 34px 渐隐节点，其他场景仍按实测收边', () => {
  for (const bottom of [3, 149, 237]) {
    const e = { top: 173, bottom }, { edges, stage } = render({ edge: e })
    const top = child(edges, 'chfull__edge--top'), low = child(edges, 'chfull__edge--bottom')
    assert.deepEqual([top.attrs['data-tag'], low.attrs['data-tag']], ['view', 'view'])
    assert.equal(top.attrs.style, '--edge:173px')
    assert.equal(low.attrs.style, '--edge:0px')
    const pads = child(stage, 'chfull__scroll').kids.filter(n => n.tag && n.attrs.class === 'chfull__pad')
    assert.equal(pads.at(-2).attrs.style, 'height:' + pad(e) + 'px')
    assert.equal(child(render({ edge: e, scene: 'read' }).edges, 'chfull__edge--bottom').attrs.style, '--edge:' + bottom + 'px')
  }
  const css = style()
  assert.match(css, /\.chfull__edges \{[^}]*position: absolute;[^}]*pointer-events: none/)
  assert.ok(css.includes('height: calc(var(--edge) + ' + FADE + 'px)'))
  assert.match(css, /\.chfull__edge--top \{ top: 0; background-image: linear-gradient\(180deg, rgba\(var\(--lk-bg-rgb\)/)
  assert.match(css, /\.chfull__edge--bottom \{ bottom: 0; background-image: linear-gradient\(0deg, rgba\(var\(--lk-bg-rgb\)/)
})

test('一份气氛层含星云、纸光或雷暴，开题锁定时暂停，返回后恢复', () => {
  const size = { W: 390, H: 844 }
  for (const [look, air, keys] of [
    ['stardust', { ...size, k: 'star', neb: { w: 800, h: 1500, u: 'n' }, stars: ['a', 'b'] }, ['neb', 's0', 's1', 'met']],
    ['paper', { ...size, k: 'paper' }, ['light']],
    ['survival', { ...size, k: 'sky', far: { y: 0, h: 400, u: 'f' }, flash: { w: 450, u: 'l' } }, ['far', 'glow', 'flash']],
  ]) {
    for (const lock of [false, true]) {
      const { html, air: layer } = render({ look, air, lock, scene: lock ? 'quiz' : 'story' }, { tilt: '1,0' })
      assert.equal(html.match(/data-tag="story-air"/g).length, 1)
      assert.equal(layer.attrs.tilt, '1,0')
      assert.equal(layer.attrs.stop === 'true', lock)
      const list = build(air, layer.attrs.part).list.map(item => item.k)
      for (const k of keys) assert.ok(list.includes(k), k)
    }
  }
  for (const state of [{ quiz: { lock: true } }, { reducedMotion: true }, { chapterGate: { show: true } }, { playKit: { show: true } }]) {
    assert.equal(render({ air: 'active' }, state).air.attrs.stop, 'true')
  }
  assert.equal(render({ air: 'active' }).air.attrs.air, 'active')
  assert.equal(render({ look: 'cyber' }).air, undefined)
})

test('题面开着时收边收起，不在标题后面留一条黑；看站卡时照旧', () => {
  const open = playKit => render({}, { advancedPlay: { show: true, node: {} }, playKit }).edges.attrs.class
  assert.match(open({ show: true, kit: { type: 'spell' } }), /is-kit/)
  assert.doesNotMatch(open({ show: true, kit: { type: 'spell' }, card: true }), /is-kit/)
  assert.doesNotMatch(render().edges.attrs.class, /is-kit/)
})
