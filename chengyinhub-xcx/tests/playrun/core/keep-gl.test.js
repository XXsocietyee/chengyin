'use strict'
// 红米真机 1224：题开着就换页，下一次开题整个小程序闪退。离开游玩页时屏上的画布不碰，别的时候照旧还。
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path')
const root = path.join(__dirname, '../../..'), files = ['pages/playrun', 'subpackagePass/run', 'subpackagePass/run-passport/lib'].map((d) => path.join(root, d, 'core/canvas.js'))
const fresh = (f) => { delete require.cache[f]; return require(f) }
const kit = () => { const g = { lost: 0, isContextLost: () => false, getExtension: () => ({ loseContext() { g.lost += 1 } }) }; return { g, on: { width: 300, height: 300, requestAnimationFrame() {} }, off: { width: 300, height: 300 } } }
const world = (t, page, stack) => { const g = { playPage: page }; global.getApp = () => ({ globalData: g }); global.getCurrentPages = () => stack; t.after(() => { delete global.getApp; delete global.getCurrentPages }); return g }
const run = (f) => { const { loseContext, freeCanvas } = fresh(f), k = kit(); loseContext(k.g); freeCanvas(k.on); freeCanvas(k.off); return [k.g.lost, k.on.width, k.off.width] }
const page = (o) => Object.assign({ data: { dice: {} } }, o)

files.forEach((f) => {
  const name = path.relative(root, f)
  test(name + '：没有游玩页、还在这一页：都照旧还', (t) => { assert.deepEqual(run(f), [1, 1, 1]); const p = page(); world(t, p, [{}, p]); assert.deepEqual(run(f), [1, 1, 1]) })
  test(name + '：正在走：屏上的不碰，离屏的照收', (t) => { const p = page({ _playLeft: true }), g = world(t, p, [p]); assert.deepEqual(run(f), [0, 300, 1]); assert.equal(g.glKept, 2) })
  test(name + '：onUnload 还没到，栈里已经没有它', (t) => { world(t, page(), [{}]); assert.deepEqual(run(f), [0, 300, 1]) })
  test(name + '：keepGl -1 回到老收法', (t) => { world(t, page({ _playLeft: true, data: { dice: { keepGl: -1 } } }), []); assert.deepEqual(run(f), [1, 1, 1]) })
})
test('页面那头：进页就记，走的时候在收骰子以前做记号，走完放手', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const src = fs.readFileSync(path.join(root, 'pages/play/index.js'), 'utf8'), at = src.indexOf('\n  onUnload() {')
  assert.match(src.slice(at, at + 90), /playBoot\.left\(this\); this\._diceFree\(\)/)
  const boot = fs.readFileSync(path.join(root, 'pages/play/utils/play-boot.js'), 'utf8'), a = boot.indexOf('function mark('), b = boot.indexOf('function boot(')
  const { mark, left } = new Function(boot.slice(a, b) + ';return { mark, left }')()
  const p = page(), g = world(t, null, [p]); mark(p); t.mock.timers.tick(1000); assert.equal(g.playPage, p)
  left(p); assert.equal(p._playLeft, true); t.mock.timers.tick(3000); assert.equal(g.playPage, null)
  mark(p); p._playLeft = false; global.getCurrentPages = () => []; t.mock.timers.tick(1000); assert.equal(g.playPage, null)
})

test('离开游玩页：漂浮物那只走 11 天的钟停掉，再进来重新起', () => {
  const was = global.wx, off = []; global.wx = { worklet: { cancelAnimation: (v) => off.push(v) } }
  try {
    const { methods } = require('../../../pages/play/utils/story-sky.js'), { left } = require('../../../pages/play/utils/play-boot.js'), clock = { value: 3 }
    const page = Object.assign({ data: {} }, { _skyOff: methods._skyOff, _skyClock: clock, _skyDotsKey: 'snow:9' })
    left(page); assert.deepEqual(off, [clock]); assert.equal(page._skyClock, null); assert.equal(page._skyAt, 3); assert.equal(page._skyDotsKey, '')
    left(page); assert.equal(off.length, 1)
  } finally { global.wx = was }
})
