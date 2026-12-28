'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const diceRun = require('../../pages/play/utils/dice-run.js')

function makePage(opts = {}) {
  const scrolled = []
  const timers = []
  const origSetTimeout = global.setTimeout
  const origClearTimeout = global.clearTimeout
  let seq = 1
  const pending = new Map()
  const flush = () => {
    let guard = 0
    while (pending.size && guard++ < 20) {
      const entries = [...pending.entries()]
      pending.clear()
      for (const [, fn] of entries) fn()
    }
  }
  const page = Object.assign(
    diceRun.methods(),
    {
      _playDisposed: false,
      _storyTouchAt: 0,
      _storyTouching: false,
      data: {
        carol: !!opts.carol,
        chapterFull: opts.chapterFull !== false,
        reducedMotion: !!opts.reducedMotion,
        dice: Object.assign(
          { on: true, scene: 'story', edge: { top: 44, bottom: opts.edgeBottom != null ? opts.edgeBottom : 80 } },
          opts.dice || {}
        ),
        themeBag: { names: { hp: '体力' } },
      },
      _diceSet(patch) { Object.assign(this.data.dice, patch) },
      _applyBagRun() {},
      _applyRunPanels() {},
      _taleRun() {},
      _taleHold() {},
      _taleLet() {},
      _leadLay() {},
      _storyTo(node, o) { scrolled.push(o); if (node && node.scrollTo) node.scrollTo(o) },
      createSelectorQuery() {
        const res = [
          { node: { scrollTo() {} }, top: 0, height: opts.viewH || 700, scrollTop: opts.scrollTop || 100 },
          opts.miss || [],
          opts.sideGo || null,
          opts.mid || null,
        ]
        const q = {
          select() { return q },
          selectAll() { return q },
          fields() { return q },
          boundingClientRect() { return q },
          exec(cb) { cb(res) },
        }
        return q
      },
      setTimeout(fn, ms) {
        const id = seq++
        pending.set(id, fn)
        timers.push(ms)
        return id
      },
    }
  )
  // Run with controlled synchronous timers inside test helper
  page._flush = flush
  page._scrolled = scrolled
  page._installTimers = () => {
    global.setTimeout = (fn, ms) => {
      const id = seq++
      pending.set(id, fn)
      timers.push(ms)
      return id
    }
    global.clearTimeout = (id) => { pending.delete(id) }
    return () => {
      global.setTimeout = origSetTimeout
      global.clearTimeout = origClearTimeout
    }
  }
  return page
}

test('侧掷输了后结果行在底部按钮/宠物下面：平滑滚到刚好看见', () => {
  const page = makePage({
    scrollTop: 200,
    viewH: 700,
    edgeBottom: 80, // clear = max(80+44, 135*0.5)+8 = 132 => viewBottom = 568
    miss: [{ top: 620, bottom: 680 }],
  })
  const restore = page._installTimers()
  try {
    page.onDiceRun({ detail: { run: { enabled: true, sessionId: 's1', mid: { final: true, ok: false, die: 3 } } } })
    page.onDiceView({ detail: { scene: 'duel', kind: 'mid', step: 'leave' } })
    page.onDiceView({ detail: { scene: 'story' } })
    page._flush()
    assert.equal(page._scrolled.length, 1)
    assert.equal(page._scrolled[0].animated, true)
    assert.equal(page._scrolled[0].top, 200 + (680 - 568))
  } finally { restore() }
})

test('侧掷赢了后物品/支线链接在屏外：同样平滑滚进视线', () => {
  const page = makePage({
    scrollTop: 100,
    viewH: 700,
    edgeBottom: 80,
    miss: [],
    sideGo: { top: 600, bottom: 650 },
  })
  const restore = page._installTimers()
  try {
    page.onDiceRun({ detail: { run: { enabled: true, sessionId: 's1', mid: { final: true, ok: true, die: 16 } } } })
    page.onDiceView({ detail: { scene: 'story' } })
    page._flush()
    assert.equal(page._scrolled.length, 1)
    assert.equal(page._scrolled[0].animated, true)
    assert.equal(page._scrolled[0].top, 100 + (650 - 568))
  } finally { restore() }
})

test('结果已经看得见：不动', () => {
  const page = makePage({
    scrollTop: 150,
    viewH: 700,
    edgeBottom: 80,
    miss: [{ top: 300, bottom: 380 }],
  })
  const restore = page._installTimers()
  try {
    page.onDiceRun({ detail: { run: { enabled: true, sessionId: 's1', mid: { final: true, ok: false, die: 4 } } } })
    page.onDiceView({ detail: { scene: 'story' } })
    page._flush()
    assert.equal(page._scrolled.length, 0)
  } finally { restore() }
})

test('玩家手指正按着或滑过：不抢滚动', () => {
  const page = makePage({
    scrollTop: 200,
    viewH: 700,
    edgeBottom: 80,
    miss: [{ top: 620, bottom: 680 }],
  })
  const restore = page._installTimers()
  try {
    page.onDiceRun({ detail: { run: { enabled: true, sessionId: 's1', mid: { final: true, ok: false, die: 2 } } } })
    page.onDiceView({ detail: { scene: 'story' } })
    page.onDicePet({ type: 'touchstart', currentTarget: { dataset: { do: 'touchstart' } } })
    page._flush()
    assert.equal(page._scrolled.length, 0)
  } finally { restore() }
})

test('减弱动态：直接到位（animated: false）', () => {
  const page = makePage({
    scrollTop: 200,
    viewH: 700,
    edgeBottom: 80,
    reducedMotion: true,
    miss: [{ top: 620, bottom: 680 }],
  })
  const restore = page._installTimers()
  try {
    page.onDiceRun({ detail: { run: { enabled: true, sessionId: 's1', mid: { final: true, ok: false, die: 1 } } } })
    page.onDiceView({ detail: { scene: 'story' } })
    page._flush()
    assert.equal(page._scrolled.length, 1)
    assert.equal(page._scrolled[0].animated, false)
    assert.equal(page._scrolled[0].top, 200 + (680 - 568))
  } finally { restore() }
})

test('再掷/认了更新结果：重新滚进视线；圣诞颂歌不滚', () => {
  const page = makePage({
    scrollTop: 200,
    viewH: 700,
    edgeBottom: 80,
    miss: [{ top: 620, bottom: 680 }],
  })
  const restore = page._installTimers()
  try {
    page.onDiceRun({ detail: { run: { enabled: true, sessionId: 's1', mid: { final: true, ok: false, die: 2, dice: [2] } } } })
    page.onDiceView({ detail: { scene: 'story' } })
    page._flush()
    assert.equal(page._scrolled.length, 1)
    // 再掷得到新结果
    page.onDiceRun({ detail: { run: { enabled: true, sessionId: 's1', mid: { final: true, ok: true, die: 15, dice: [2, 15] } } } })
    page._flush()
    assert.equal(page._scrolled.length, 2)
  } finally { restore() }

  const carol = makePage({ carol: true, scrollTop: 200, viewH: 700, edgeBottom: 80, miss: [{ top: 620, bottom: 680 }] })
  const restoreC = carol._installTimers()
  try {
    carol.onDiceRun({ detail: { run: { enabled: true, sessionId: 's1', mid: { final: true, ok: false, die: 2 } } } })
    carol.onDiceView({ detail: { scene: 'story' } })
    carol._flush()
    assert.equal(carol._scrolled.length, 0)
  } finally { restoreC() }
})
