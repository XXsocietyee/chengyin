'use strict'
// 离开游玩页时画布也照样还：画笔还掉、缩到 1×1。曾经改成放着不碰（以为能治开题闪退），没治好，每进出一次多留 4 块画布。
const test = require('node:test'), assert = require('node:assert'), path = require('path')
const root = path.join(__dirname, '../../..'), files = ['pages/playrun', 'subpackagePass/run', 'subpackagePass/run-passport/lib'].map((d) => path.join(root, d, 'core/canvas.js'))
const fresh = (f) => { delete require.cache[f]; return require(f) }

files.forEach((f) => test(path.relative(root, f) + '：页面正在走、已经不在栈里，都照样还', (t) => {
  global.getApp = () => ({ globalData: { playPage: { _playLeft: true, data: { dice: {} } } } }); global.getCurrentPages = () => []; t.after(() => { delete global.getApp; delete global.getCurrentPages })
  const { loseContext, freeCanvas } = fresh(f), g = { lost: 0, isContextLost: () => false, getExtension: () => ({ loseContext() { g.lost += 1 } }) }, on = { width: 300, height: 300, requestAnimationFrame() {} }
  loseContext(g); freeCanvas(on); assert.deepEqual([g.lost, on.width, on.height], [1, 1, 1])
}))

test('离开游玩页：漂浮物那只走 11 天的钟停掉，再进来重新起', () => {
  const was = global.wx, off = []; global.wx = { worklet: { cancelAnimation: (v) => off.push(v) } }
  try {
    const { methods } = require('../../../pages/play/utils/story-sky.js'), { left } = require('../../../pages/play/utils/play-boot.js'), clock = { value: 3 }
    const page = Object.assign({ data: {} }, { _skyOff: methods._skyOff, _skyClock: clock, _skyDotsKey: 'snow:9' })
    left(page); assert.deepEqual(off, [clock]); assert.equal(page._skyClock, null); assert.equal(page._skyAt, 3); assert.equal(page._skyDotsKey, '')
    left(page); assert.equal(off.length, 1)
  } finally { global.wx = was }
})
