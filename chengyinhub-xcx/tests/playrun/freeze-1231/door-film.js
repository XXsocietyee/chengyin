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
delete layout.using['story-stop']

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
    let css = BASE + style([require.resolve('../../../pages/playrun/components/story-stop/index.js').slice(0, -3)])
    mock.timers.enable({ apis: ['setTimeout', 'Date'], now: startAt })
    const flush = async () => {
      if (!events.length) return
      process.send({ events: events.splice(0), css })
      css = null
      const [box] = await once(process, 'message')
      Object.assign(scroll, box)
    }
    const scroll = { node: { scrollTo(o) { events.push({ top: o.top, animated: o.animated }) } } }
    const query = p.createSelectorQuery
    p.createSelectorQuery = () => {
      const q = query(), select = q.select, exec = q.exec
      let box = false
      q.select = s => { if (s === '.chfull__scroll') box = true; return select(s) }
      q.exec = cb => exec(rows => {
        if (box && rows[0]?.node) rows[0] = scroll
        cb?.(rows)
      })
      return q
    }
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
    await flush()
    p.onStoryScroll({ detail: scroll })
    await flush()
    if (mode === 'slow') w.lag = 480
    door.tap()
    if (mode === 'repeat') { door.tap(); other.tap() }
    for (let ms = 0; ms <= 4800; ms += 16) {
      if (ms) mock.timers.tick(16)
      await new Promise(setImmediate)
      const before = scroll.scrollTop
      if (events.length) {
        events[0].ms = ms
        await flush()
        if (before !== scroll.scrollTop) p.onStoryScroll({ detail: scroll })
      }
    }
    assert.deepEqual(w.arrived, [8])
    assert.equal(w.log.filter(x => x === 'POST /api/play/advanced/action').length, 1)
    assert.ok(d.allDone && d.chapterParas.some(r => r.kind === 'stopdone' && r.nodeId == 9008))
    process.send({ done: true })
  } finally { mock.timers.reset(); w.close() }
}
film(process.argv[2], Number(process.argv[3]), process.argv[4]).then(() => process.disconnect())
