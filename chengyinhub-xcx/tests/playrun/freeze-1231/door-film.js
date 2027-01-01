'use strict'
// 真页面在子进程走测试时钟。滚动区尺寸和每次写入的实际位置由浏览器回传。
const assert = require('node:assert/strict')
const { mock } = require('node:test')
const { once } = require('node:events')
const { start, KINDS, sleep } = require('../q-stuck/kit')
const { options } = require('../m7-q/told')
// 与 frames.js 一样，按当前视口折算模板和样式中的 rpx。
const file = require.resolve('../story-page/film-draw')
const source = require('node:fs').readFileSync(file, 'utf8').replace('v * 390 / 750', 'v * width / 750')
const draw = {}
new Function('require', 'module', '__dirname', 'width', source)(require('node:module').createRequire(file), draw, require('node:path').dirname(file), Number(process.argv[3]))
const { tree, PLAY, load, style, BASE } = draw.exports
const layout = load(PLAY)
Object.assign(layout.tpl, load(require.resolve('../../../pages/play/dice-card.wxml')).tpl)
const stop = layout.using['story-stop']
delete layout.using['story-stop'] // 透传站卡的默认插槽

async function film(look, width, mode) {
  const w = await start({
    cut: true, kinds: ['choice', 'story'], done: new Set([1, 2, 3, 4, 5, 6, 7]),
    look: { style: look.toUpperCase() }, lookClass: 'look--' + look + ' look-dice',
    wx(api) {
      const info = api.getWindowInfo()
      api.getWindowInfo = () => ({ ...info, windowWidth: width, screenWidth: width, windowHeight: 814, screenHeight: 814,
        safeArea: { ...info.safeArea, width, right: width, bottom: 814, height: 814 - (info.safeArea?.top || 0) } })
    },
    defs: { ...KINDS, story: { ...KINDS.story,
      face: () => ({ currentStep: { id: 's2', title: '门前', body: '身后传来脚步声。', options: [{ id: 'm', label: '敲门' }, { id: 'n', label: '离开' }] } }),
      next: (step, answer) => {
        assert.equal(answer.optionId, 'm')
        return { id: 's3', title: '有人应声', terminal: true, options: [] }
      }
    } },
    body(d) {
      const blocks = d.chapters.at(-1).blocks
      blocks[2].content = '楼道里的灯亮了。\n'.repeat(14) + '你停在门外。'
      blocks[4].content = '有人应声\n' + '灯又亮了。\n'.repeat(8)
    }
  })
  try {
    await w.opening()
    await w.door()
    await w.at(8)
    w.read(8)
    await w.until(() => w.kit.told && w.kit.kit.writable, '末站选项')
    const p = w.page, d = p.data
    assert.ok(!d.sky && d.dice.on && d.dice.look === look)
    p.setData({ reducedMotion: mode === 'still' })
    await sleep(200)
    const [door, other] = options(w)
    assert.equal(door.text, '敲门')
    const startAt = Date.now(), events = []
    let css = BASE + style([stop])
    mock.timers.enable({ apis: ['setTimeout', 'Date'], now: startAt })
    const queries = []
    const node = { scrollTo(o) { events.push({ top: o.top, animated: o.animated }) } }
    let scroll
    async function flush(ms) {
      while (events.length || queries.length) {
        const reads = queries.splice(0)
        process.send({ ms, events: events.splice(0), css, reads: reads.map(r => r.list) })
        css = null
        const [{ box, rects }] = await once(process, 'message')
        const moved = scroll && scroll.scrollTop !== box.scrollTop
        scroll = box
        if (moved) p.onStoryScroll({ detail: box })
        reads.forEach(({ cb, list }, i) => {
          if (list[0].s === '.chfull__scroll') rects[i][0].node = node
          cb(rects[i])
        })
      }
    }
    // 完成本次写入后再量。不能用 q-stuck 的定高行或上一次写入的 scrollHeight。
    function measured(make) {
      return () => {
        const q = make(), list = [], exec = q.exec
        for (const method of ['select', 'selectAll']) {
          const select = q[method]
          q[method] = s => { list.push({ s, all: method === 'selectAll' }); return select(s) }
        }
        q.exec = cb => {
          if (cb && ['.chfull__scroll', '.st-scroll', '.chfull'].includes(list[0]?.s)) queries.push({ list, cb })
          else exec(cb)
        }
        return q
      }
    }
    p.createSelectorQuery = measured(p.createSelectorQuery)
    wx.createSelectorQuery = measured(wx.createSelectorQuery)
    let last
    function record() {
      const page = tree(PLAY, d, () => null)
      const key = JSON.stringify(page)
      if (key !== last) events.push({ page })
      last = key
    }
    const set = p.setData
    p.setData = (patch, cb) => { set(patch, cb); record() }
    record()
    await flush(0)
    p.onStoryScroll({ detail: scroll })
    await flush(0)
    if (mode === 'slow') w.lag = 672
    // scroll-view 的 touchend 先于选项 catchtap，连点的抬手也会刷新读者触摸时间。
    p.skipReveal()
    door.tap()
    if (mode === 'repeat') {
      setTimeout(() => { p.skipReveal(); door.tap() }, 64)
      setTimeout(() => { p.skipReveal(); other.tap() }, 128)
    }
    for (let ms = 0; ms <= 4800; ms += 16) {
      if (ms) mock.timers.tick(16)
      await new Promise(setImmediate)
      await flush(ms)
    }
    assert.deepEqual(w.arrived, [8])
    assert.equal(w.log.filter(x => x === 'POST /api/play/advanced/action').length, 1)
    assert.ok(d.allDone && d.chapterParas.some(r => r.kind === 'stopdone' && r.nodeId == 9008))
    process.send({ done: true })
  } finally { mock.timers.reset(); w.close() }
}
film(process.argv[2], Number(process.argv[3]), process.argv[4]).then(() => process.disconnect())
