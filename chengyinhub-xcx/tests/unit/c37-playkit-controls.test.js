'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { createEnv } = require('../playrun/pet/lib/host')
const { pickPlayKit } = require('../../pages/play/utils/playkit-view')
const root = path.resolve(__dirname, '../..')
const tap = dataset => ({ currentTarget: { dataset } })

function mount(kit) {
  const env = createEnv({ root })
  const shell = env.make('pages/playkit/components/playkit/index', { modern: true, show: true, kit })
  const child = shell.self.selectComponent('.kit-piece')
  child.selectOwnerComponent = () => shell.self
  const submits = () => shell.events.filter(e => e.n === 'kitaction' && e.d.action === 'submit')
  // 测试宿主只合并行为的方法、属性和数据，推理组另调原有行为观察器。
  if (kit.type === 'streetseq' || kit.type === 'testimony') {
    const behavior = env.require(path.join(root, 'pages/playkit/utils/deduce-kit.js'))
    behavior.observers['show, kit'].call(child, true, kit)
  }
  return { env, shell, child, submits }
}

test('C01、C02 走正式视图，默认打字模式不回落旧版', () => {
  for (const type of ['qa', 'hangman']) {
    const kit = pickPlayKit({ sessionId: 1, version: 1, playKit: { [type]: {} } })
    const { shell, child } = mount(kit)
    assert.match(child.data.art, /crafted/)
    assert.ok(child.__i.text().includes('确认'))
    assert.equal(child.__i.find(n => String(n.at.class).includes('dice-hero')).length, 1)
    shell.destroy()
  }
})

test('C07 首句可直接选证据，换句后只确认当前一对', () => {
  const statements = [0, 1].map(String).map(id => ({ id }))
  const evidence = [{ id: String(statements.length), owned: true }]
  const { child, shell, submits } = mount({ type: 'testimony', statements, evidence })
  child.onEvidence(tap(evidence[0]))
  assert.equal(child.data.pin.id, statements[0].id)
  child.onGo(tap({ i: 1 }))
  assert.equal(submits().length, 0)
  child.onConfirm()
  child.onConfirm()
  assert.equal(submits().length, 1)
  assert.equal(submits()[0].d.detail.statementId, statements[1].id)
  assert.equal(submits()[0].d.detail.evidenceId, evidence[0].id)
  shell.destroy()
})

test('C08 点选不接受已撤销或不在题面的步骤，填满仍等确认', () => {
  const icons = [0, 1].map(String).map(id => ({ id, label: id }))
  const { child, shell, submits } = mount({ type: 'streetseq', mode: 'tap', length: icons.length, icons })
  child.onPad(tap({}))
  assert.equal(child.data.trail.length, 0)
  for (const icon of icons) child.onPad(tap(icon))
  child.onUndo()
  child.onConfirm()
  child.onPad(tap(icons[1]))
  assert.equal(submits().length, 0)
  child.onConfirm()
  child.onConfirm()
  assert.equal(submits().length, 1)
  assert.equal(submits()[0].d.detail.seq.length, icons.length)
  shell.destroy()
})

test('C04 从后台回来只恢复同局手电位置，换局时不交旧点', async () => {
  for (const same of [true, false]) {
    const kit = { type: 'hidden', sessionId: 1, imageUrl: 'x', total: 1 }
    const { env, child, shell, submits } = mount(kit)
    env.wx.createSelectorQuery = () => ({
      in() { return this }, select() { return this }, exec() {},
      boundingClientRect(cb) { cb({ left: 0, top: 0, width: 100, height: 100 }); return this },
    })
    child.onTapScene({ detail: { x: 10, y: 20 } })
    assert.ok(child.data.spot)
    shell.page('hide')
    if (!same) shell.props({ kit: { ...kit, sessionId: 2 } })
    shell.page('show')
    await env.clock.wait(32)
    child.onConfirm()
    child.onConfirm()
    assert.equal(submits().length, Number(same))
    shell.destroy()
  }
})
