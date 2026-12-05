'use strict'
// cy-tabs 行进指示条(2026-12-05,liquid-rebound 原型 §4):在 Node 里跑 components/cy/tabs/indicator.wxs,
// 给它一个假的视图层(rect / setStyle / addClass / requestAnimationFrame 队列),逐帧推进,断言:
// 首次落位不动画且挂上 cy-tabs--travel-on;切换时前沿领跑、路上拉长、到站收拢;只写 transform / opacity;
// 减少动态效果原地 150ms 淡入;量不到尺寸就逐帧重试,始终量不到就不挂 travel-on(回退旧指示条)。
const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const ROOT = path.resolve(__dirname, '../..')
const WXS = path.join(ROOT, 'components/cy/tabs/indicator.wxs')
const SPRING = path.join(ROOT, 'utils/wxs/spring.wxs')
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8')

function loadWxs(file, extra) {
  const module = { exports: {} }
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), Object.assign({ module, Math, String, Number, parseFloat }, extra), { filename: file })
  return module.exports
}

function harness({ items, active, ds = {}, base = 36, hostLeft = 10 }) {
  let clock = 1000
  const spring = loadWxs(SPRING)
  const ind = loadWxs(WXS, {
    require: (p) => { assert.equal(p, '../../../utils/wxs/spring.wxs'); return spring },
    getDate: () => ({ getTime: () => clock }),
  })
  const frames = []
  const state = {}
  const styles = []
  const rootClasses = new Set()
  const world = { items, active, hidden: false }
  const rect = (left, width) => (world.hidden ? { left: 0, width: 0, right: 0 } : { left, width, right: left + width })
  const indEl = {
    getState: () => state,
    getDataset: () => Object.assign({ host: '.cy-tabs', root: '.cy-tabs', mode: 'center', anchor: '.cy-tabs__label', rm: false }, ds),
    setStyle(s) { this.style = Object.assign({}, s); styles.push(this.style) },
    getBoundingClientRect: () => rect(hostLeft, base),
  }
  const owner = {
    requestAnimationFrame: (cb) => frames.push(cb),
    selectComponent(sel) {
      if (sel === '.cy-tabs' || sel === '.cy-tabs__track') {
        return { getBoundingClientRect: () => rect(hostLeft, 400), addClass: (c) => rootClasses.add(c) }
      }
      const it = world.items[world.active]
      if (sel === '.cy-tabs__item--on') return { getBoundingClientRect: () => rect(hostLeft + it.left, it.width) }
      if (sel === '.cy-tabs__item--on .cy-tabs__label') return { getBoundingClientRect: () => rect(hostLeft + it.left + it.pad, it.width - 2 * it.pad) }
      return null
    },
  }
  function flush(max = 600) {
    let n = 0
    while (frames.length && n < max) { clock += 16; frames.shift()(); n += 1 }
    return n
  }
  function select(i) { world.active = i; ind.onChange(i + '|' + world.items.length, null, owner, indEl) }
  function edges(style) {
    const m = /translateX\(([-\d.]+)px\) scaleX\(([-\d.]+)\)/.exec(style.transform)
    return m ? { L: Number(m[1]), R: Number(m[1]) + Number(m[2]) * base } : null
  }
  return { world, frames, styles, rootClasses, flush, select, edges, state, base }
}

const ITEMS = [{ left: 0, width: 100, pad: 24 }, { left: 100, width: 140, pad: 24 }, { left: 240, width: 100, pad: 24 }, { left: 340, width: 60, pad: 12 }]

test('首次落位:不动画,直接到选中项文字正中,并给根节点挂 cy-tabs--travel-on', () => {
  const h = harness({ items: ITEMS, active: 1 })
  h.select(1)
  h.flush()
  const last = h.edges(h.styles[h.styles.length - 1])
  assert.ok(Math.abs((last.L + last.R) / 2 - 170) < 0.01, '中心对准第 2 项文字中心')
  assert.ok(Math.abs(last.R - last.L - h.base) < 0.01, '到站是基准宽(scaleX 1)')
  assert.ok(h.rootClasses.has('cy-tabs--travel-on'))
  assert.equal(h.styles.filter((s) => s.transform && s.transform !== 'none').length, 1, '首次只写一帧')
})

test('切换:前沿领跑、路上拉长,到站收拢到基准宽;每帧只写 transform / opacity', () => {
  const h = harness({ items: ITEMS, active: 0 })
  h.select(0)
  h.flush()
  const start = h.styles.length
  h.select(2)
  h.flush()
  const path_ = h.styles.slice(start).map(h.edges).filter(Boolean)
  assert.ok(path_.length > 10, '是逐帧动画,不是一步到位')
  const maxW = Math.max(...path_.map((e) => e.R - e.L))
  assert.ok(maxW > h.base * 1.5, '向右走时右沿领跑,条被拉长:最大宽 ' + maxW.toFixed(1))
  const end = path_[path_.length - 1]
  assert.ok(Math.abs((end.L + end.R) / 2 - 290) < 0.5 && Math.abs(end.R - end.L - h.base) < 0.5, '到站收拢')
  for (const s of h.styles.slice(start)) {
    for (const k of Object.keys(s)) assert.ok(['transform', 'opacity'].includes(k), '只写 transform / opacity,出现了 ' + k)
  }
  assert.equal(h.state.running, false, '落定后停止逐帧')
})

test('向左走时左沿领跑(镜像)', () => {
  const h = harness({ items: ITEMS, active: 3 })
  h.select(3)
  h.flush()
  const start = h.styles.length
  h.select(0)
  for (let i = 0; i < 6; i++) { h.frames.length && h.frames.shift()() }
  const mid = h.edges(h.styles[h.styles.length - 1])
  const startEdges = h.edges(h.styles[start - 1])
  assert.ok(startEdges.L - mid.L > startEdges.R - mid.R, '左沿比右沿走得远')
})

test('wide 档撑满选中项', () => {
  const h = harness({ items: ITEMS, active: 1, ds: { mode: 'full' } })
  h.select(1)
  h.flush()
  const last = h.edges(h.styles[h.styles.length - 1])
  assert.ok(Math.abs(last.L - 100) < 0.01 && Math.abs(last.R - 240) < 0.01)
})

test('减少动态效果:原地换位后 150ms 淡入,不走位不伸缩', () => {
  const h = harness({ items: ITEMS, active: 0, ds: { rm: true } })
  h.select(0)
  h.flush()
  const start = h.styles.length
  h.select(2)
  h.flush()
  const after = h.styles.slice(start)
  assert.equal(after.length, 2)
  assert.deepEqual([after[0].opacity, after[0].transition], [0, 'none'])
  assert.deepEqual([after[1].opacity, after[1].transition], [1, 'opacity 150ms linear'])
  assert.equal(after[0].transform, after[1].transform, '位置一步到位')
  const e = h.edges(after[1])
  assert.ok(Math.abs(e.R - e.L - h.base) < 0.01, '不伸缩')
})

test('量不到尺寸(组件还藏着)逐帧重试;一直量不到就不挂 travel-on,旧指示条照常', () => {
  const h = harness({ items: ITEMS, active: 0 })
  h.world.hidden = true
  h.select(0)
  const n = h.flush()
  assert.ok(n > 20 && n < 40, '有限次重试:' + n)
  assert.equal(h.rootClasses.size, 0)
  h.world.hidden = false
  h.select(1)
  h.flush()
  assert.ok(h.rootClasses.has('cy-tabs--travel-on'), '露出来后再切一次就能落位')
})

test('WXS 是 ES5:不许 let / const / 箭头函数', () => {
  for (const f of [WXS, SPRING]) {
    const code = fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    assert.doesNotMatch(code, /\blet\s|\bconst\s|=>/, path.basename(f))
  }
})

test('接线:默认 / fill / icon 三支都有指示条,plain 与 segmented 没有;旧伪元素只在 travel-on 下收起', () => {
  const wxml = read('components/cy/tabs/index.wxml')
  assert.match(wxml, /^<wxs module="ind" src="\.\/indicator\.wxs" \/>/)
  const inds = wxml.match(/<view[^>]*class="cy-tabs__ind"[^>]*>/g) || []
  assert.equal(inds.length, 3)
  for (const v of inds) assert.match(v, /change:sig="\{\{ind\.onChange\}\}" sig="\{\{active\}\}\|\{\{tabs\.length\}\}"/)
  assert.match(inds[0], /data-host="\.cy-tabs__track"/, 'fill 的条在可横滑的 track 里,跟着内容滚')
  assert.match(wxml, /wx:if="\{\{!plain && variant !== 'segmented'\}\}" class="cy-tabs__ind"/)
  const css = read('components/cy/tabs/index.wxss')
  assert.match(css, /\.cy-tabs__ind \{[^}]*transform-origin: 0 0;[^}]*opacity: 0;/)
  assert.doesNotMatch(/\.cy-tabs__ind \{[^}]*\}/.exec(css)[0], /transition/, '指示条靠 WXS 逐帧,不挂 CSS 过渡')
  assert.match(css, /\.cy-tabs--travel-on \.cy-tabs__item \.cy-tabs__label::after,/)
})
