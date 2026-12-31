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
  if (type === 'coinflip') kit.face = ''
  if (type === 'diceroll') Object.assign(kit, { values: [], mode: 'd6', diceCount: 1 })
  return kit
}
for (const [type, action] of Object.entries(actions)) test(type + ' 全屏打开、操作、退后台、重新挂载、销毁', async () => {
  for (const reduced of [false, true]) {
    const env = createEnv({ root, size: { w: 366, h: 814 } })
    env.wx.getStorageSync = k => k === 'play_reduced_motion' && reduced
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
