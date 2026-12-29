'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path')
const X = path.resolve(__dirname, '../..')

test('chapter-switch: 滚动或切回第一章时更新顶栏 storyBarTitle，回到当前章清空；圣诞颂歌不动', () => {
  const cs = require(path.join(X, 'pages/play/utils/chapter-switch.js'))
  assert.equal(typeof cs.paint, 'function', 'chapter-switch 应导出 paint 供选章直跳调用')

  const updates = []
  const p = {
    _look: { style: 'PAPER', palette: 'DEFAULT', legacy: false },
    _playDisposed: false,
    _toneTopic: 't1',
    _storyBase: null,
    _storyLook: null,
    data: {
      topicId: 't1',
      carol: false,
      chapterFull: true,
      reducedMotion: true,
      dice: { on: true, storyTitle: '一张车票' },
      chapter: { id: '2', name: '一张车票' },
      chapterCards: [{ id: '1', title: '关门以前。' }, { id: '2', title: '一张车票' }],
      storyTone: '',
      storyBarTitle: '',
    },
    setData(patch, cb) {
      updates.push(patch)
      Object.assign(this.data, patch)
      if (cb) cb()
    },
  }
  p._storyBase = p._look

  // 切到第 1 章（即使配色相同，顶栏章名也必须换成「关门以前」）
  cs.paint(p, '1')
  assert.equal(p.data.storyBarTitle, '关门以前', '读到第 1 章时顶栏应显示「关门以前」')
  const countAfterCh1 = updates.length

  // 同一章重复触发不该再 setData（滚动不每帧 setData）
  cs.paint(p, '1')
  assert.equal(updates.length, countAfterCh1, '留在同一章不应重复 setData')

  // 回到进行中的第 2 章：清空 storyBarTitle 恢复默认
  cs.paint(p, '2')
  assert.equal(p.data.storyBarTitle, '', '回到当前章应清空 storyBarTitle')

  // 圣诞颂歌不改 storyBarTitle
  p.data.carol = true
  cs.paint(p, '1')
  assert.equal(p.data.storyBarTitle, '', '圣诞颂歌不应写入 storyBarTitle')
})

test('index.wxml storyNav 优先读 storyBarTitle（仅掷骰非颂歌）且不改动正文 chh__t', () => {
  const wxml = fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8')
  assert.match(wxml, /<template is="storyNav"[^>]*storyBarTitle/, 'storyNav 必须接收 storyBarTitle')
  assert.doesNotMatch(wxml, /chh__t.*storyBarTitle/, '正文当前章标题 chh__t 不得被 storyBarTitle 改写')
})
