'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { createEnv } = require('../playrun/pet/lib/host')
const { pickPlayKit, pickJourneyCheck, checkReceiptView, retryableKitSubmit } = require('../../pages/play/utils/playkit-view')

const makeEnv = () => createEnv({ root: require('node:path').resolve(__dirname, '../..') })
const project = (name, segment = {}, view = {}) => pickPlayKit({
  sessionId: 1, version: 1, playKit: { [name]: segment }, ...view,
})

function open(kit, props = {}) {
  const env = makeEnv()
  const shell = env.make('pages/playkit/components/playkit/index', { modern: true, show: true, kit, ...props })
  const child = [...shell.kids.values()].find(c => c.tag === 'cy-playkit-' + kit.type)
  const stage = child.self.selectComponent('#cy-play-stage')
  // 测试宿主默认没有父链，按实际组件树补回引用。
  child.self.selectOwnerComponent = () => shell.self
  stage.selectOwnerComponent = () => child.self
  shell.self._pkStage = stage
  stage._pkHost = shell.self
  stage.setData({ reducedMotion: true })
  const actions = () => shell.events.filter(e => e.n === 'kitaction').map(e => e.d.action)
  return { env, shell, child, stage, actions }
}

test('逐字猜词字池填满后等待确认，原格判错只回应一次，重试成功不重判', async () => {
  const kit = project('hangman', { inputMode: 'pool', pool: [String(0)], slots: [{}] })
  const { env, shell, child, actions } = open(kit, { inline: true, dice: true, reduced: true })
  const said = []
  const pet = { say: t => said.push(t), tucked: () => false, hush() {} }
  shell.self.selectOwnerComponent = () => ({ data: { dice: { on: true, scene: 'story' } }, _diceStage: { selectComponent: () => pet } })
  child.self.onPickPool({ currentTarget: { dataset: { k: 0 } } })
  assert.equal(child.self.data.canSubmit, true)
  assert.deepEqual(actions(), [])
  child.self.onSubmit()
  child.self.onSubmit()
  assert.deepEqual(actions(), ['submit'])
  shell.props({ kit: { ...kit, wrongFeedback: '再试一次' } })
  await env.clock.wait(30)
  assert.equal(said.length, 0)
  assert.equal(child.self.data.submitting, true)
  const miss = { ...kit, version: 2, wrongFeedback: '再试一次' }
  shell.props({ kit: miss })
  await env.clock.wait(30)
  assert.equal(child.self.data.submitting, false)
  assert.equal(said.length, 1)
  child.self.onSubmit()
  shell.props({ kit: { ...kit, version: 3, solved: true } })
  await env.clock.wait(30)
  assert.deepEqual(actions(), ['submit', 'submit'])
  assert.deepEqual(said.slice(1), ['这次稳了'])
  shell.destroy()
})

test('八种新版题面只按回执展示成功或超时，普通和掷骰共用，不重放已完成结果', () => {
  const games = {
    hangman: { solved: true }, qa: { passed: true }, estimate: { submitted: true, tier: 'HIT' },
    hiddenObject: { total: 1, targets: [{ found: true }] }, mixer: { passed: true },
    barter: { passed: true }, testimony: { passed: true }, streetSeq: { passed: true },
  }
  for (const [name, result] of Object.entries(games)) for (const dice of [false, true]) {
    const kit = project(name)
    const { shell, stage, actions } = open(kit, { dice })
    assert.match(shell.self.data.art, /crafted/, name)
    assert.equal(stage.data.verdict, '', name)
    const won = project(name, result, { version: 2, couponIssued: true, medal: { rank: 1, name: '勋章' } })
    shell.props({ kit: won })
    assert.equal(stage.data.resultAction, '继续', name)
    assert.equal(stage.data.outcomeCard.couponIssued, true, name)
    assert.equal(stage.data.outcomeCard.medals.length, 1, name)
    assert.deepEqual(actions(), [], name)
    shell.destroy()
    const replay = open(won, { dice })
    assert.equal(replay.stage.data.resultAction, '', name)
    replay.shell.destroy()

    const expired = open(kit, { dice })
    expired.shell.props({ kit: project(name, {}, { version: 2, status: 'EXPIRED', canRetry: true }) })
    assert.equal(expired.child.dead, 0, name)
    assert.equal(expired.stage.data.resultAction, '再试一次', name)
    expired.stage.onResultTap()
    expired.stage.onResultTap()
    assert.deepEqual(expired.actions(), ['retry'], name)
    expired.shell.destroy()
  }
})

test('原局失败保留题面和重试，换局、无权限、颂歌不接管', async () => {
  const kit = project('estimate')
  const failed = project('estimate', { submitted: true, attempts: 1, tier: 'CLOSE' },
    { version: 2, status: 'FAILED', canRetry: true, outcomeRules: { fail: { reply: '再试一次' } } })
  const { shell, stage, child, actions, env } = open(kit)
  shell.props({ kit: failed })
  assert.equal(child.dead, 0)
  assert.equal(shell.self.data.retryHere, true)
  assert.equal(stage.data.outcomeCard.reply, '再试一次')
  stage.onResultTap()
  stage.onResultTap()
  assert.deepEqual(actions(), ['retry'])
  shell.props({ kit: { ...kit, version: 3 } })
  await env.clock.wait(30)
  assert.equal(child.dead, 1)
  assert.equal(shell.self.data.retryHere, false)
  shell.destroy()
  for (const patch of [{ canRetry: false }, { sessionId: 2 }, { carol: true }]) {
    const other = open(kit, { carol: !!patch.carol })
    other.shell.props({ kit: { ...failed, ...patch } })
    assert.ok(!other.shell.self.data.retryHere)
    assert.equal(other.child.dead, 1)
    other.shell.destroy()
  }
})

test('交换只在未结束、未通过时允许解除提交锁', () => {
  const kit = project('barter')
  const retry = k => retryableKitSubmit('SUBMIT_BARTER', k)
  assert.equal(kit.failureSeq, 0)
  assert.equal(retry(kit), true)
  assert.equal(retry({ ...kit, finished: true }), false)
  assert.equal(retry({ ...kit, passed: true }), false)
  const { shell, child, actions } = open(kit)
  child.self.setData({ submitting: true })
  shell.props({ kit: { ...kit, failureSeq: 1 } })
  assert.equal(child.self.data.submitting, false)
  assert.deepEqual(actions(), [])
  shell.destroy()
})

test('D18 无文案扫码回执只出一次结果，颂歌不变', () => {
  for (const carol of [false, true]) {
    const { shell, stage, actions } = open(project('scan'), { carol })
    assert.equal(stage.data.verdict, '')
    shell.props({ kit: project('scan', { scanned: true }) })
    assert.equal(stage.data.verdict, carol ? '' : 'win')
    assert.equal(stage.data.outcomeCard, null)
    assert.deepEqual(actions(), [])
    shell.destroy()
  }
})

test('D20 直挂检定仅结算后展示实发奖励，失败仍继续', () => {
  const rules = { pass: { reply: '继续' }, fail: { reply: '再试一次' } }
  const medal = { rank: 1, name: '勋章' }
  const check = pickJourneyCheck({ allowedActions: ['check'], check: { checkId: 1, outcomeRules: rules, couponIssued: true, medal } })
  for (const success of [true, false]) {
    const env = makeEnv()
    const child = env.make('pages/playkit/components/playkit-journey-check/index', { show: true })
    const stage = child.self.selectComponent('#cy-play-stage')
    stage.selectOwnerComponent = () => child.self
    child.self.selectOwnerComponent = () => ({ data: { journeyCheck: { ...check, show: true } } })
    stage.setData({ reducedMotion: true })
    const raw = { success, couponIssued: true, medal, detailsHidden: true }
    const pending = checkReceiptView({ ...raw, pending: true, settled: true })
    assert.equal(pending.couponIssued, undefined)
    child.props({ receipt: pending })
    assert.equal(stage.data.verdict, '')
    const before = checkReceiptView(raw)
    assert.equal(before.medal, undefined)
    child.props({ receipt: before })
    assert.equal(stage.data.verdict, '')
    child.props({ receipt: checkReceiptView({ ...raw, settled: true }) })
    assert.equal(stage.data.resultAction, '继续')
    assert.equal(stage.data.outcomeCard.kind, success ? 'pass' : 'fail')
    assert.equal(stage.data.outcomeCard.couponIssued, success)
    assert.equal(stage.data.outcomeCard.medals.length, Number(success))
    stage.onResultTap()
    stage.onResultTap()
    assert.deepEqual(child.events.map(e => e.n), ['close'])
    child.destroy()
  }
})

test('D20 通用局只读本次已结算回执，不从配置或其他检定取奖励', () => {
  const { checkView } = require('../../pages/play/utils/r5-player-runtime')
  const view = { sessionId: 1, nodeId: 1, check: { attemptId: '1', detailsHidden: true, tier: 'easy' },
    config: { couponIssued: true, outcomeRules: { pass: { reply: '继续' } } } }
  const settled = { attemptId: '1', settled: true, status: 'SETTLED', outcome: 'PASS',
    couponIssued: true, medal: { rank: 2, name: '勋章' } }
  for (const match of [true, false]) {
    const env = makeEnv()
    const journeyCheck = checkView(view, { lastOutcome: settled })
    const child = env.make('pages/playkit/components/playkit-journey-check/index', { show: true, r5: true })
    const stage = child.self.selectComponent('#cy-play-stage')
    stage.selectOwnerComponent = () => child.self
    const lastOutcome = match ? settled : { ...settled, attemptId: '2' }
    child.self.selectOwnerComponent = () => ({ data: { journeyCheck }, _r5CheckView: view, _themeView: { lastOutcome } })
    child.props({ receipt: journeyCheck.receipt })
    assert.equal(stage.data.outcomeCard.reply, '继续')
    assert.equal(stage.data.outcomeCard.couponIssued, match)
    assert.equal(stage.data.outcomeCard.hasMedals, match)
    child.destroy()
  }
})
