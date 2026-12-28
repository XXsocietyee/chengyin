const test = require('node:test')
const assert = require('node:assert/strict')
const { createEnv } = require('../playrun/pet/lib/host')

function open(kit, options = {}) {
  const env = createEnv({ root: require('node:path').resolve(__dirname, '../..') })
  const shell = env.make('pages/playkit/components/playkit/index', { modern: true, show: true, kit, ...options })
  const child = [...shell.kids.values()].find(c => c.tag === 'cy-playkit-' + kit.type)
  child.self.selectOwnerComponent = () => shell.self
  const submits = () => shell.events.filter(e => e.n === 'kitaction' && e.d.action === 'submit').map(e => e.d.detail)
  return { shell, child, submits, env }
}

test('磁带外观、读屏、点选不受静音及单轨音源影响', () => {
  const tapes = [0, 1].map(i => {
    const tracks = ['甲', '乙'].map((label, n) => ({ label, id: label, muted: n === i, audio: n === i ? '' : 'x' }))
    const { child, submits } = open({ type: 'mixer', tracks })
    const screen = () => JSON.stringify(child.find(() => true).map(n => n.at)) + child.text()
    const before = screen()
    const [a] = child.find(q => q.at.bindtap === 'onArtPick')
    // 12-27 业主定稿 C05：选带只试听，点击确认才提交，连点只提交一次。
    child.tap(a)
    child.tap(a)
    assert.equal(submits().length, 0)
    const [confirm] = child.find(q => q.at.bindtap === 'onConfirm')
    child.tap(confirm)
    assert.equal(submits().length, 1)
    child.tap(confirm)
    assert.equal(submits().length, 1)
    assert.doesNotMatch(before, /现在静音|mx__m\b/)
    return before + screen()
  })
  assert.equal(tapes[0], tapes[1])
})

test('重来后迟到的确认不能交半份交换计划', () => {
  const { child, submits } = open({ type: 'barter', start: ['a'], goals: [{ need: 'c' }],
    items: ['a', 'b', 'c'].map(id => ({ id, name: id })),
    offers: [{ id: 'x', give: 'a', get: 'b' }, { id: 'y', give: 'b', get: 'c' }] })
  const tap = name => child.tap(child.find(q => q.at.bindtap === name)[0])
  const pick = id => child.tap(child.find(q => q.at['data-id'] === id)[0])
  assert.equal(child.self.data.v.goals[0].label, 'c')
  pick('x'); pick('y')
  const [old] = child.find(q => q.at.bindtap === 'onSubmit')
  tap('onUndo'); pick('x')
  child.tap(old)
  assert.equal(submits().length, 0)
  pick('y'); tap('onSubmit'); tap('onSubmit')
  assert.equal(JSON.stringify(submits()), '[{"order":["x","y"]}]')
})

test('关掉后才量完图，迟到的点击与量框都作废', async () => {
  const { child, shell, submits, env } = open({ type: 'hidden', imageUrl: 'x', total: 1 })
  let finish, rect
  env.wx.createSelectorQuery = () => ({
    in() { return this }, select() { return this }, boundingClientRect(cb) { finish = cb; return this }, exec() {},
  })
  child.self.onTapScene({ detail: { x: 10, y: 20 } })
  shell.self.measureDiceHero(r => { rect = r })
  child.self.onClose()
  finish({ left: 0, top: 0, width: 100, height: 100 })
  await env.clock.wait(80)
  assert.equal(submits().length, 0)
  assert.equal(rect, null)
})

test('数字仅按回执分档，普通不唤宠，旧版不换样', async () => {
  const kit = { type: 'estimate', min: 1, max: 8, attempts: 0 }
  for (const modern of [false, true]) for (const dice of [false, true]) {
    const { shell, env } = open(kit, { modern, dice })
    const said = []
    const pet = { say: t => said.push(t), lean() {}, tucked: () => false, hush() {} }
    shell.self.selectOwnerComponent = () => ({ data: { dice: { on: dice, scene: 'story' } }, _diceStage: { selectComponent: () => pet } })
    shell.props({ kit: { ...kit, tier: 'HIT', submitted: true, attempts: 1 } })
    await env.clock.wait(1400)
    assert.equal(/lit/.test(shell.self.data.art), modern)
    assert.equal(said.length, Number(modern && dice))
    shell.destroy()
  }
})
