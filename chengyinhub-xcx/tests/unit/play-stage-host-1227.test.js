'use strict'

const assert = require('node:assert/strict')
const test = require('node:test')
const { createEnv } = require('../playrun/pet/lib/host')
const makeEnv = () => createEnv({ root: require('node:path').resolve(__dirname, '../..') })

function open(kit, lookClass, dice, props = {}) {
  const env = makeEnv()
  const bar = []
  env.wx.setNavigationBarColor = opts => bar.push(opts.frontColor)
  const shell = env.make('pages/playkit/components/playkit/index', { modern: true, show: true, kit, dice, ...props })
  const component = kit.mode === 'CARD' ? 'objectcard' : kit.type === 'journeycheck' ? 'journey-check' : kit.type
  const child = shell.self.selectComponent('cy-playkit-' + component)
  const stage = child.selectComponent('#cy-play-stage')
  // 测试宿主没有自动建立反向的组件引用。
  shell.self.selectOwnerComponent = () => ({ data: { lookClass } })
  child.selectOwnerComponent = () => shell.self
  stage.selectOwnerComponent = () => child
  const hidden = new Set()
  const animate = child.animate
  child.animate = (sel, frames, ...rest) => {
    if (frames.every(frame => frame.opacity === 0)) hidden.add(sel)
    animate(sel, frames, ...rest)
  }
  child.clearAnimation = sel => hidden.delete(sel)
  stage.setData({ show: true })
  const actions = () => shell.events.filter(e => e.n === 'kitaction').map(e => e.d.action)
  return { env, shell, child, stage, hidden, actions, bar }
}

// 仅供已连接的开发者工具在私有试玩页逐帧调用。不改页面状态，不写文件。
exports.capture = async function capture(mp, phase, save) {
  const state = await mp.evaluate(() => {
    const page = getCurrentPages().slice(-1)[0]
    if (!page || !page.data.isPreview || page.data.carol) return null
    const host = page.selectComponent('#playKit')
    const stage = host && host._pkStage
    if (!stage || !stage.data.show || !stage.data.game) return null
    const { game, gkLook, verdict, palShown, resultAction, outcomeShown, outcomeCard } = stage.data
    const phase = !verdict && !resultAction ? 'start' : !outcomeShown ? 'score' :
      !palShown ? 'card' : verdict
    return { game, gkLook, phase, card: !!outcomeCard }
  })
  assert.ok(state, '需要在开发者工具打开新版整屏玩法试玩')
  assert.equal(state.phase, phase)
  return save(state, await mp.screenshot())
}

if (require.main === module) runChecks()

function runChecks() {
  const cases = [
    ['coinflip', { face: 'HEADS' }, '.gres .sbtn2', 'onFlip', 'flip'],
    ['diceroll', { values: [1] }, '.g-btn', 'onRoll', 'roll'],
    ['bingo', { filledPositions: [0, 1, 2] }, '.gres .sbtn2'],
    ['scan', { scanned: true }, '.sc__cont'],
  ]

  for (const [type, result, selector, start, action] of cases) {
    for (const [i, look] of ['stardust', 'paper', 'survival', 'cyber'].entries()) {
      test(type + ' / ' + look + ' 整屏由台面收口一次', async () => {
        const cached = start && i < 2
        const kit = { type, ...(cached ? result : {}) }
        const { env, shell, child, stage, hidden, actions, bar } = open(kit, 'look--' + look, !!(i % 2))
        await env.clock.wait(1500)
        assert.equal(stage.data.game, type)
        assert.equal(stage.data.head, null)
        assert.equal(bar.at(-1), ['diceroll', 'bingo'].includes(type) ? '#000000' : '#ffffff')
        assert.ok(stage.data.contentTop > env.wx.getMenuButtonBoundingClientRect().bottom)
        assert.ok(stage.data.backMid - 22 >= env.wx.getWindowInfo().statusBarHeight)
        assert.ok(stage.data.insetBottom >= 44)
        assert.equal(stage.data.resultAction, '')
        if (start) {
          assert.ok(!child.data.shown && !child.data.sum)
          child[start]()
          child[start]()
          assert.deepEqual(actions(), cached ? [] : [action])
        }
        if (!cached) shell.props({ kit: { ...kit, ...result } })
        await env.clock.wait(4800)
        assert.equal(stage.data.verdict, 'win')
        assert.equal(stage.data.resultAction, '继续')
        assert.ok(stage.data.palShown && stage.selectComponent('#resultPet'))
        assert.equal(stage.data.outcomeCard, null)
        const controls = child.__i.find(n => n.at['aria-label'] === '继续')
        // 12 月 27 日真机反馈：全屏只留台面一个「继续」。九宫格和扫码已从模板移除旧按钮。
        if (type === 'bingo' || type === 'scan') {
          assert.equal(controls.length, 0)
        } else {
          assert.equal(controls.length, 1)
          assert.ok(controls[0].at.class.split(' ').includes(selector.split('.').at(-1)))
          assert.ok(hidden.has(selector))
        }
        assert.equal(stage.__i.find(n => n.at.catchtap === 'onResultTap').length, 1)
        if (start) assert.deepEqual(actions(), cached ? ['settled'] : [action, 'settled'])
        stage.onResultTap()
        stage.onResultTap()
        assert.equal(actions().filter(a => a === 'close').length, 1)
        assert.ok(!hidden.has(selector))
        shell.destroy()
      })
    }
  }

  // 挂真实路由和宠物，单独驱动台面的展示契约，未给完成型玩法增加判负。
  const games = 'countdown reaction stopwatch random coinflip diceroll predict ballshake quiethold bingo dailysign blindtaste walk compass shout journeycheck typein scan profile note photocheck objectcard album'.split(' ')
  for (const game of games) {
    test(game + ' 台面先留成绩，再出卡和宠物，等待时不响应点击', async () => {
      const kit = game === 'objectcard' ? { type: 'photocheck', mode: 'CARD' } : { type: game }
      kit.outcomeRules = { pass: { reply: String(1) }, fail: { reply: String(0) } }
      const { env, shell, stage, actions } = open(kit, '', false)
      await env.clock.wait(20)
      assert.equal(stage.data.game, game)
      assert.equal(stage.data.fullTitle, '')
      for (const verdict of ['win', 'fail']) {
        stage.setData({ verdict, reducedMotion: false })
        const pet = stage.selectComponent('#resultPet')
        const moves = []
        const act = pet.act.bind(pet)
        pet.act = (name, ms) => { moves.push(name); return act(name, ms) }
        await env.clock.wait(1000)
        assert.equal(stage.data.outcomeShown, false)
        stage.onResultTap()
        await env.clock.wait(150)
        assert.equal(stage.data.outcomeShown, true)
        assert.equal(stage.data.outcomeCard.reply, verdict === 'win' ? '1' : '0')
        assert.equal(stage.data.palShown, false)
        await env.clock.wait(700)
        assert.equal(stage.data.palShown, true)
        assert.equal(stage.data.resultAction, verdict === 'win' || game === 'journeycheck' ? '继续' : '再试一次')
        assert.deepEqual(moves, verdict === 'win' ? ['walk', 'cheer'] : ['sad'])
        stage.setData({ verdict: '' })
        assert.equal(stage.data.resultAction, '')
      }
      assert.deepEqual(actions(), [])
      shell.destroy()
    })
  }

  test('Skyline 扫码减动直接显示，关闭后只撤本次隐藏样式', async () => {
    const { shell, child, stage, env } = open({ type: 'scan' }, '', true)
    child.renderer = 'skyline'
    stage.setData({ reducedMotion: true })
    const cleared = []
    let mounted
    child.applyAnimatedStyle = (sel, update, opts, done) => {
      assert.equal(sel, '.sc__cont')
      assert.equal(update().opacity, 0)
      assert.equal(opts.immediate, true)
      mounted = done
    }
    child.clearAnimatedStyle = (sel, ids) => cleared.push([sel, ...ids])
    shell.props({ kit: { type: 'scan', scanned: true } })
    await env.clock.wait(10)
    assert.equal(stage.data.palShown, true)
    stage.onResultTap()
    mounted({ styleId: 1 })
    assert.deepEqual(cleared, [['.sc__cont', 1]])
    shell.destroy()
  })

  test('新一局不能沿用上一局已经揭晓的状态', async () => {
    const kit = { type: 'coinflip', sessionId: 1, face: 'HEADS' }
    const { shell, child, stage, env } = open(kit, '', false)
    child.onFlip()
    await env.clock.wait(4500)
    assert.equal(stage.data.verdict, 'win')
    shell.props({ kit: { ...kit, sessionId: 2, face: 'TAILS' } })
    await env.clock.wait(1500)
    assert.ok(!child.data.shown)
    assert.equal(stage.data.resultAction, '')
    shell.destroy()
  })

  test('明确回看、内嵌、旧版不额外等一次操作', () => {
    for (const props of [{ inline: true }, { modern: false }, { carol: true }]) {
      const { child, stage, shell } = open({ type: 'diceroll', values: [1] }, '', false, props)
      assert.deepEqual(child.data.values, [1])
      assert.equal(stage.data.game, '')
      shell.destroy()
    }
    const kit = { type: 'coinflip', face: 'HEADS' }
    const { shell, child, actions } = open(kit, '', false)
    shell.props({ show: false })
    shell.self.selectOwnerComponent = () => ({ data: { advancedPlay: { node: { done: true } } } })
    shell.props({ show: true })
    assert.equal(child.data.shown, kit.face)
    assert.deepEqual(actions(), [])
    shell.destroy()
  })
}
