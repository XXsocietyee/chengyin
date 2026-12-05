'use strict'
// 优惠码过场的两块纯逻辑:化尘粒子(dust.js)与合计逐位翻(sum-roll.js)。
// 都不碰 wx,直接在 node 里跑。
const test = require('node:test')
const assert = require('node:assert/strict')
const { createDust, buildSpine } = require('../../pages/activity/components/promo-magic/dust.js')
const { buildRoll, place } = require('../../pages/activity/utils/sum-roll.js')

// iPhone 14 上结算页的真实位置:票在优惠码行右侧,小票位在底栏合计左端
const GEO = { from: { x: 215, y: 500, w: 160, h: 30 }, to: { x: 16, y: 770, w: 44, h: 18 }, width: 390 }

function runToEnd(dust, frameMs) {
  let t = 0, head = 0
  while (!dust.done && t < 6000) {
    dust.step(frameMs)
    t += frameMs
    if (!head && dust.absorbed > 0) head = t
  }
  return { t, head }
}

test('每一粒尘都落进小票位,全程不超过两秒', () => {
  const dust = createDust(GEO)
  const { t, head } = runToEnd(dust, 16)
  assert.equal(dust.done, true)
  assert.ok(t < 2000, '整段时长 ' + t + 'ms')
  assert.ok(head > 600 && head < 1300, '第一粒落位 ' + head + 'ms')
  for (let i = 0; i < dust.count; i++) {
    const p = dust.peek(i)
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y), '第 ' + i + ' 粒坐标不是数')
    assert.ok(p.x >= GEO.to.x - 4 && p.x <= GEO.to.x + GEO.to.w + 4 && p.y >= GEO.to.y - 4 && p.y <= GEO.to.y + GEO.to.h + 4,
      '第 ' + i + ' 粒停在小票位之外: ' + p.x.toFixed(1) + ',' + p.y.toFixed(1))
  }
})

test('票面是从扫的起点开始化尘的:左端的粒先生', () => {
  const dust = createDust(GEO)
  let left = 0, right = 0, nl = 0, nr = 0
  for (let i = 0; i < dust.count; i++) {
    const p = dust.peek(i)
    if (p.x < GEO.from.x + GEO.from.w / 2) { left += p.born; nl++ } else { right += p.born; nr++ }
  }
  assert.ok(left / nl < right / nr)
  const back = createDust(Object.assign({}, GEO, { dir: -1 }))
  left = right = nl = nr = 0
  for (let i = 0; i < back.count; i++) {
    const p = back.peek(i)
    if (p.x < GEO.from.x + GEO.from.w / 2) { left += p.born; nl++ } else { right += p.born; nr++ }
  }
  assert.ok(left / nl > right / nr)
})

test('掉帧不会把弹簧炸飞:一帧几百毫秒照样收敛', () => {
  const dust = createDust(GEO)
  const { t } = runToEnd(dust, 400)
  assert.equal(dust.done, true)
  assert.ok(t <= 6000)
  for (let i = 0; i < dust.count; i += 37) {
    const p = dust.peek(i)
    assert.ok(Number.isFinite(p.x) && Math.abs(p.x) < 2000 && Math.abs(p.y) < 3000)
  }
})

test('同一个种子两次结果一致', () => {
  const a = createDust(GEO), b = createDust(GEO)
  for (let i = 0; i < 40; i++) { a.step(16); b.step(16) }
  for (let i = 0; i < a.count; i += 53) assert.deepEqual(a.peek(i), b.peek(i))
})

test('弧线的控制点不出屏', () => {
  for (const dir of [1, -1]) {
    const s = buildSpine(GEO.from, GEO.to, GEO.width, dir)
    for (const p of [s.p1, s.p2]) assert.ok(p.x >= 14 && p.x <= GEO.width - 14)
  }
})

test('逐位翻:¥128 → ¥39,¥ 不动、高位收掉、其余两位依次换', () => {
  const r = buildRoll('¥128', '¥39')
  assert.deepEqual(r.cols.map((c) => [c.o, c.n, c.cls, c.d]), [
    ['¥', '', '', 0], ['1', '', 'gone', 0], ['2', '3', 'chg', 45], ['8', '9', 'chg', 90],
  ])
  assert.equal(r.ms, 420 + 2 * 45 + 60)
})

test('逐位翻:清除优惠码时翻回去,多出来的高位长出来', () => {
  const r = buildRoll('¥39', '¥128')
  assert.deepEqual(r.cols.map((c) => [c.o, c.cls]), [['¥', ''], ['1', 'add'], ['3', 'chg'], ['9', 'chg']])
})

test('逐位翻:小数点对齐在右,金额没变就不翻', () => {
  const r = buildRoll('¥128', '¥99.5')
  assert.equal(r.cols.map((c) => c.cls === 'add' ? c.o : (c.n || c.o)).join(''), '¥99.5')
  assert.equal(buildRoll('¥39', '¥39').ms, 0)
  assert.equal(buildRoll('¥39', '¥39').cols.every((c) => c.cls === ''), true)
})

test('让位只用位移:位数变少时右边的列左移消失那一列的宽度', () => {
  const cols = place(buildRoll('¥128', '¥39').cols, [14, 12, 12, 12])
  assert.deepEqual(cols.map((c) => [c.cls, c.x0, c.x]), [['', 0, 0], ['gone', 0, 0], ['chg', 0, -12], ['chg', 0, -12]])
})

test('让位只用位移:位数变多时新的一位直接落在最终位置,右边的列右移给它让位', () => {
  const cols = place(buildRoll('¥39', '¥128').cols, [14, 12, 12, 12])
  assert.deepEqual(cols.map((c) => [c.cls, c.x0, c.x]), [['', 0, 0], ['add', 14, 14], ['chg', 0, 12], ['chg', 0, 12]])
})
