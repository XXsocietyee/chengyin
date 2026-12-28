'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { createEnv } = require('../playrun/pet/lib/host')

function open(t, kit, dice) {
  const root = path.resolve(__dirname, '../..')
  const env = createEnv({ root })
  const host = env.make('pages/playkit/components/playkit/index', { modern: true, dice, show: false })
  t.after(() => host.destroy())
  host.props({ kit, show: true })
  const child = host.self.selectComponent('.kit-piece').__i
  if (kit.type === 'streetseq') {
    const behavior = env.require(path.join(root, 'pages/playkit/utils/deduce-kit.js'))
    behavior.observers['show, kit'].call(child.self, true, kit)
  }
  return {
    child,
    buttons: name => child.find(n => n.at.bindtap === name),
    sends: () => host.events.filter(e => e.n === 'kitaction' && e.d.action === 'submit'),
  }
}

test('C03 量程中点与针下刻度一致，未操作不能交，调整后刻度跟随', t => {
  const { child, buttons, sends } = open(t, { type: 'estimate', min: -13, max: 31 }, false)
  const center = () => child.self.data.scale.find(tick => tick.left === 50).label
  assert.equal(+center(), 9)
  child.tap(buttons('onSubmit')[0])
  assert.equal(sends().length, 0)
  child.tap(buttons('onNudge')[1])
  assert.equal(+center(), 10)
  assert.equal(center(), child.self.data.curText)
})

for (const ids of [['L', 'U', 'R'], ['L', 'U', 'R', 'B']]) {
  test('C08 退一步只编辑路线，不占方向位，连点确认只交一次 ' + ids.length, t => {
    const icons = ids.map(id => ({ id, label: id }))
    const { child, buttons, sends } = open(t, { type: 'streetseq', mode: 'tap', length: 2, icons }, ids.includes('B'))
    const step = id => child.tap(buttons('onPad').find(b => b.at['data-id'] === id))
    const undo = () => child.tap(buttons('onUndo')[0])
    const confirm = () => child.tap(buttons('onConfirm')[0])
    assert.deepEqual(buttons('onPad').map(b => b.at['data-id']), ids)
    assert.equal(buttons('onUndo').length, 1)
    assert.equal(child.self.data.path[0].y, 96)
    undo()
    step(ids[0])
    step(ids[1])
    undo()
    assert.equal(child.self.data.trail.length, 1)
    confirm()
    assert.equal(sends().length, 0)
    step(ids.at(-1))
    confirm()
    confirm()
    undo()
    assert.equal(sends().length, 1)
    assert.deepEqual(sends()[0].d.detail.seq, [ids[0], ids.at(-1)])
    assert.equal(child.self.data.trail.length, 2)
  })
}
