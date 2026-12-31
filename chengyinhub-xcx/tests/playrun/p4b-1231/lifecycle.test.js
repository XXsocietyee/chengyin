'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { createEnv } = require('../pet/lib/host')
const { SHOTS } = require('../../../scripts/shot-matrix')
const { KITS } = require('../feel/phone')
const root = path.resolve(__dirname, '../../..')
const actions = {
  accusation: 'onConfirm', album: 'onNext', ballshake: 'onStart', barter: 'onPick',
  bingo: 'onCell', blindtaste: 'onPick', branch: 'onPick', casebook: 'onSubmit',
  classify: 'onDropTop', coinflip: 'onFlip', compare: 'onToggle', compass: 'onSkip',
  countdown: 'onStart', dailysign: 'onTearTap', diceroll: 'onRoll', estimate: 'onNudge',
  hangman: 'onPickPool', hidden: 'onConfirm', journeycheck: 'onRoll', match: 'onTapLeft'
}
function sample(type) {
  if (type === 'journeycheck') return { type, skill: '观察', tier: 'medium', mods: [], allowedActions: ['ROLL_CHECK'] }
  if (type === 'hangman') return KITS.hangman.kit
  const kit = { ...SHOTS.find(s => s.data?.kit?.type === type).data.kit }
  if (type === 'dailysign') Object.assign(kit, { address: '', revealed: false })
  if (type === 'blindtaste') Object.assign(kit, { locked: false, selectedKey: '' })
  if (type === 'coinflip') kit.face = ''
  if (type === 'diceroll') Object.assign(kit, { values: [], mode: 'd6', diceCount: 1 })
  return kit
}
for (const [type, action] of Object.entries(actions)) test(type + ' 全屏打开、操作、退后台、重新挂载、销毁', async () => {
  for (const reduced of [false, true]) {
    const env = createEnv({ root, size: { w: 366, h: 814 } })
    env.wx.getStorageSync = k => k === 'play_reduced_motion' && reduced
    // 这个宿主只合并 Behavior 的属性和方法。在首次观察 show 前传入同一份减动偏好。
    const make = env.make
    env.make = (file, props, id) => make(file, { ...props, reducedMotion: reduced }, id)
    // 系统窗口变化只由全局导航缓存监听，不和游戏传感器混算。
    const windowEvents = new Set()
    env.wx.onWindowResize = fn => windowEvents.add(fn)
    env.wx.offWindowResize = fn => windowEvents.delete(fn)
    for (let n = 0; n < 2; n++) {
      const kit = { ...sample(type), sessionId: 'entry-' + n }
      const shell = env.make('pages/playkit/components/playkit/index', { show: true, kit, modern: true, reduced, dice: true })
      try {
        const tag = 'cy-playkit-' + (type === 'journeycheck' ? 'journey-check' : type)
        const c = [...shell.kids.values()].find(x => x.tag === tag)
        assert.ok(c, tag)
        c.self.selectOwnerComponent = () => shell.self
        if (c.self._syncReducedMotionPreference) assert.equal(c.self.data.reducedMotion, reduced)
        await env.clock.wait(1800)
        assert.equal(shell.events.filter(e => e.n === 'kitaction').length, 0)
        const hit = c.find(e => [e.at.bindtap, e.at.catchtap, e.at.bindtouchstart, e.at.catchtouchstart].includes(action))[0]
        if (type === 'dailysign' && reduced) assert.equal(c.self.data.torn, true)
        else {
          assert.ok(hit, action)
          c.tap(hit, { x: 180, y: 400 })
        }
        await env.clock.wait(50)
        if (['accusation', 'barter', 'blindtaste', 'branch', 'casebook', 'classify', 'compare', 'estimate', 'hangman', 'hidden', 'match'].includes(type)) {
          assert.equal(shell.events.filter(e => e.n === 'kitaction').length, 0)
        }
        shell.page('hide')
        await env.clock.wait(100)
        shell.page('show')
        shell.props({ show: false })
      } finally { shell.destroy() }
      await env.clock.wait(100)
      assert.deepEqual(env.clock.errors, [])
      assert.equal(env.alive.size, 0)
      assert.deepEqual(env.gone(), { timers: 0, rafs: 0, images: 0, listeners: 0 })
      assert.ok(windowEvents.size <= 1)
    }
  }
})

const plays = {
  hidden: ['onConfirm', (tap, kit, c) => c.self.onTapScene({ detail: { x: 90, y: 140 } })],
  casebook: ['onSubmit', (tap, kit, c) => {
    for (let i = 0; i < kit.panels[0].blanks.length; i++) {
      c.self.onChip({ currentTarget: { dataset: { id: kit.chips[i].id } } })
      c.self.onBlank({ currentTarget: { dataset: { b: kit.panels[0].blanks[i].id } } })
    }
  }],
  accusation: ['onConfirmGo', tap => tap('onConfirm')],
  blindtaste: ['onConfirm', tap => { tap('onPick'); tap('onPick', 1) }],
  branch: ['onConfirm', tap => { tap('onPick'); tap('onPick', 1) }],
  compare: ['onSubmit', tap => tap('onToggle')],
  estimate: ['onSubmit', tap => tap('onNudge', 1)],
  barter: ['onSubmit', tap => { tap('onPick'); tap('onPick', 1) }],
  hangman: ['onSubmit', tap => { tap('onPickPool'); tap('onPickPool', 1) }],
  match: ['onSubmit', (tap, kit) => kit.left.forEach((_, i) => {
    tap('onTapLeft', i)
    tap('onTapRight', i)
  })]
}
for (const [type, [confirm, play]] of Object.entries(plays)) test(type + ' 未完成、改选和连点确认只产生一个作答', async t => {
  const env = createEnv({ root })
  const kit = sample(type)
  const shell = env.make('pages/playkit/components/playkit/index', { show: true, kit, modern: true, dice: true })
  t.after(() => shell.destroy())
  const c = [...shell.kids.values()].find(x => x.tag === 'cy-playkit-' + type)
  c.self.selectOwnerComponent = () => shell.self
  if (type === 'hidden') env.wx.createSelectorQuery = () => ({ in: vm => vm.createSelectorQuery() })
  if (type === 'casebook') {
    // pet/lib/host 只合并 Behavior 的方法和属性，显式触发生产观察器。
    const b = env.require(path.join(root, 'pages/playkit/utils/deduce-kit.js'))
    const owned = kit.chips.map(chip => chip.owned ? chip : { ...chip, owned: true, label: '钥匙' })
    b.observers['show, kit'].call(c.self, true, { ...kit, chips: owned })
    t.after(() => b.lifetimes.detached.call(c.self))
  }
  const find = name => c.find(n => (n.at.bindtap || n.at.catchtap) === name)
  const tap = (name, i = 0) => {
    const node = find(name)[i]
    assert.ok(node, name + ' ' + i)
    c.tap(node)
  }
  const sent = () => shell.events.filter(e => e.n === 'kitaction')
  await env.clock.wait(800)
  if (find(confirm).length) tap(confirm)
  assert.equal(sent().length, 0)
  play(tap, kit, c)
  await env.clock.wait(500)
  assert.equal(sent().length, 0)
  assert.equal(find(confirm).length, 1)
  tap(confirm)
  c.self[confirm]()
  assert.equal(sent().length, 1)
  assert.equal(sent()[0].d.type, type)
  assert.deepEqual(env.clock.errors, [])
})

for (const reducedMotion of [false, true]) test('自定 D20 按住不掷、松手和紧随的点击只掷一次，减弱动态=' + reducedMotion, async () => {
  const env = createEnv({ root })
  const kit = { ...sample('diceroll'), mode: 'd20', dc: 12, modifier: 1, rollMode: 'normal' }
  const shell = env.make('pages/playkit/components/playkit/index', { show: true, modern: true, kit })
  try {
    const c = [...shell.kids.values()].find(x => x.tag === 'cy-playkit-diceroll')
    c.props({ reducedMotion })
    await env.clock.wait(1000)
    const n = c.find(x => x.at.bindtouchstart === 'onHoldStart')[0]
    assert.ok(n)
    const rolls = () => shell.events.filter(e => e.n === 'kitaction' && e.d.action === 'roll')
    c.fire(n, 'touchstart')
    await env.clock.wait(1450)
    assert.equal(c.self.data.holding, true)
    assert.equal(rolls().length, 0)
    c.fire(n, 'touchend')
    c.fire(n, 'tap')
    assert.equal(rolls().length, 1)
    assert.equal(c.self.data.holding, false)
    assert.ok(!c.self.data.result)
  } finally { shell.destroy() }
  await env.clock.wait(300)
  assert.deepEqual(env.clock.errors, [])
  assert.deepEqual(env.gone(), { timers: 0, rafs: 0, images: 0, listeners: 0 })
})
