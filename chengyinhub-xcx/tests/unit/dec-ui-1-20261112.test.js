'use strict'
// DEC-UI-1(业主 2026-11-11 决定页):D-63 失败图落地不抖 · D-56 翻页卡可左右滑。
// D-38 / D-46 / D-78 / D-119 的合同分别在 f-compliance-launch、l-play-20261110 / chapter-flip-round3、fabu-server-draft、blank-value-display-contract 等文件里。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')

test('D-63:失败插图落地后不再抖(e1–e3 抖动规则与时间表都去掉),落地与裂开保持', () => {
  // 减包 size-h(2026-12-24):Journey / P3 从没用过失败这张,副本里整张不带(名字与样式都没有),也就不可能抖
  for (const dir of ['subpackageJourney', 'subpackageP3']) {
    assert.doesNotMatch(read(dir + '/components/cy-illus/index.wxss'), /\.ib--fail/, dir + ' 不带失败插图的样式')
    assert.equal(require('../../' + dir + '/components/cy-illus/art-b.js').has('fail'), false, dir)
    assert.equal(require('../../' + dir + '/components/cy-illus/art-b.js').MOTION.fail, undefined, dir)
  }
  for (const dir of ['pages/playkit', 'subpackageMember']) {   // integ/r17:规范源从 pages/play 挪到 pages/playkit(包体)
    const css = read(dir + '/components/cy-illus/index.wxss')
    assert.doesNotMatch(css, /\.ib--fail\.e[23] /, dir + ' 没有抖动阶段')
    assert.doesNotMatch(css, /\.ib--fail\.e1 \.x-tile/, dir + ' 方砖落地后不再摆动')
    assert.match(css, /\.ib--fail\.is-on \.x-tile \{ opacity: 1; transform: none;/, dir + ' 落地保留')
    assert.match(css, /\.ib--fail\.e1 \.x-hl/, dir + ' 裂开保留')
    assert.match(read(dir + '/components/cy-illus/art-b.js'), /fail: \{ enter: \[1000\],/, dir + ' 时间表只剩裂开')
  }
})

function accusation() {
  let def
  global.Component = (d) => { def = d }
  global.Behavior = (o) => o; global.wx = global.wx || {}
  delete require.cache[require.resolve('../../pages/playkit/components/playkit-accusation/index.js')]
  require('../../pages/playkit/components/playkit-accusation/index.js')
  const timers = []
  const realSet = global.setTimeout
  global.setTimeout = (fn) => { timers.push(fn); return timers.length }
  const inst = Object.assign({ data: { suspects: [{ id: 1 }, { id: 2 }, { id: 3 }], cur: 0, confirmOpen: false, reducedMotion: true }, setData(p) { Object.assign(this.data, p) } }, def.methods)
  return { inst, timers, restore: () => { global.setTimeout = realSet } }
}

test('D-56 → 2026-12-07:翻页卡不再接滑动,上一位 / 下一位 两颗箭头 + 点按卡片翻页', () => {
  const { inst, timers, restore } = accusation()
  try {
    assert.equal(typeof inst.onDeckTouchStart, 'undefined', '滑动翻页已去掉(业主「按钮,不要滑动」)')
    inst.onFlipNext(); while (timers.length) timers.shift()()
    assert.equal(inst.data.cur, 1, '下一位')
    inst.onFlipPrev(); while (timers.length) timers.shift()()
    assert.equal(inst.data.cur, 0, '上一位')
    inst.onFlipPrev(); while (timers.length) timers.shift()()
    assert.equal(inst.data.cur, 2, '第一位往前回到最后一位')
  } finally { restore() }
  const wxml = read('pages/playkit/components/playkit-accusation/index.wxml')
  // pop-motion 1210:按钮上的 press.wxs 水滴弹簧(按下 / 松手)不是滑动翻页,先剔掉再查
  assert.doesNotMatch(wxml.replace(/bindtouch(start|end|cancel)="\{\{press\.(down|up)\}\}"/g, ''), /bindtouchstart|bindtouchend/)
  assert.match(wxml, /catchtap="onFlipPrev" aria-role="button" aria-label="上一位"/)
  assert.match(wxml, /bindtap="onFlipNext"/)
  assert.doesNotMatch(read('pages/playkit/components/playkit-accusation/index.wxss'), /@keyframes/)
})
