'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const anyPass = require('../../pages/play/utils/any-pass.js')
const { chapterPickActs } = require('../../pages/play/utils/play-stage-pops.js')
const storyContinuous = require('../../pages/play/utils/story-continuous.js')

const CARDS = [
  { id: 101, meta: '第一章', title: '失物招领' },
  { id: 102, meta: '第二章', title: '簿子上的名字' },
  { id: 103, meta: '第三章', title: '秘密结局' },
]

test('onPassPill: 多章时掷骰和普通主题都打开章节列表弹窗；单章保留护照；颂歌不动', () => {
  for (const diceOn of [true, false]) {
    let opened = 0, booked = 0, passed = 0
    const page = Object.assign(
      {
        data: { carol: false, dice: { on: diceOn }, chapterCards: CARDS, allDone: false, topicCompleted: false },
        openStackOrChapters() { opened += 1 },
        onDiceBook() { booked += 1 },
        _passGo() { passed += 1 },
      },
      anyPass.methods(() => Promise.resolve())
    )
    page.onPassPill()
    assert.equal(opened, 1, `dice=${diceOn} with >1 chapter must open chapter list`)
    assert.equal(booked, 0)
    assert.equal(passed, 0)
  }

  // 单章保留原护照行为
  let booked = 0
  const single = Object.assign(
    {
      data: { carol: false, dice: { on: true }, chapterCards: [CARDS[0]] },
      openStackOrChapters() { throw new Error('should not open list for 1 chapter') },
      onDiceBook() { booked += 1 },
    },
    anyPass.methods(() => Promise.resolve())
  )
  single.onPassPill()
  assert.equal(booked, 1)

  // 圣诞颂歌不动
  let carolOpened = 0
  const carol = Object.assign(
    {
      data: { carol: true, dice: { on: false }, chapterCards: CARDS },
      openStackOrChapters() { carolOpened += 1 },
      _passGo() { carolOpened += 1 },
    },
    anyPass.methods(() => Promise.resolve())
  )
  carol.onPassPill()
  assert.equal(carolOpened, 0)
})

test('chapterPickActs: 锁住的章不露章名（防剧透）、disabled=true、写未解锁；已完成写已完成；当前章主按钮', () => {
  const acts = chapterPickActs(CARDS, ['completed', 'current', 'locked'], 1, '')
  assert.equal(acts[0].text, '第一章\u3000失物招领')
  assert.equal(acts[0].ghost, true)
  assert.equal(acts[0].disabled, false)
  assert.equal(acts[0].note, '已完成')

  assert.equal(acts[1].text, '第二章\u3000簿子上的名字')
  assert.equal(acts[1].ghost, false)
  assert.equal(acts[1].disabled, false)
  assert.equal(acts[1].note, '')

  assert.equal(acts[2].text, '第三章', 'locked chapter must NOT leak title')
  assert.equal(acts[2].ghost, true)
  assert.equal(acts[2].disabled, true)
  assert.equal(acts[2].note, '未解锁')
})

test('_scrollToChapter: 选当前章也关弹窗并回到 chapter-cur；选已完成折叠章先展开再滚并关弹窗', () => {
  const patches = [], landed = []
  let unfolded = 0
  const page = Object.assign(
    {
      data: {
        chapterFull: true,
        chapter: { id: 102 },
        chapterPrior: [{ id: 101, fold: true }],
      },
      _priorOpen: {},
      setData(p, cb) { patches.push(p); if (cb) cb() },
    },
    storyContinuous.methods,
    { _syncPrior() { unfolded += 1 }, _landAt(a) { landed.push(a) } }
  )

  // 点当前章
  page._readBack = true   // 从列表看过前面的章才带回来；本来就在这章只关弹窗（业主 1.06）
  assert.equal(page._scrollToChapter(CARDS[1]), true)
  assert.equal(patches[0]['chapterPick.show'], false)
  assert.equal(patches.some((p) => p.chapterGameAnchor === 'chapter-cur'), true, 'picking current chapter should scroll back to chapter-cur')

  // 点已完成的折叠章
  patches.length = 0; landed.length = 0
  assert.equal(page._scrollToChapter(CARDS[0]), true)
  assert.equal(unfolded, 1, 'folded prior chapter must unfold first')
  assert.equal(patches[0]['chapterPick.show'], false)
  assert.deepEqual(landed, ['chapter-prior-101'])
})
