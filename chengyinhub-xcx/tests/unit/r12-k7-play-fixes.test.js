/* 第十二轮 k7(j3 第二轮复查):
   N4 d20 检定站整屏黑:r5 检定开局时 advancedPlay.show 为真而 playKit.kit 为空,故事流层被 hidden 藏起来,
      内嵌检定段永远量不到、永远 in:false;检定卡改为在这种时候不藏故事流,量不出来就换整屏检定卡。
   N1 预测「选」印落在没选的那张上:印钉在屏幕右上角而转盘还在转;改为点中即停到正中、印盖在正中那张。
   N2 猜数字带结果反馈,「重新开始本次玩法」后「就这个数」不发请求:locked 只增不减。
   N3 状态主题背包:PROOF_PENDING 不是「待审核」。 */
const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.join(__dirname, '../..')

function loadComponent(rel) {
  const file = path.join(ROOT, rel)
  const prev = { Behavior: global.Behavior, Component: global.Component, wx: global.wx }
  let captured = null
  global.Behavior = (b) => b
  global.Component = (c) => { captured = c }
  global.wx = global.wx || {}
  try { delete require.cache[require.resolve(file)]; require(file) } finally { Object.assign(global, prev) }
  return captured
}
function ctxOf(config, data, extra) {
  const events = []
  const ctx = Object.assign({
    data: Object.assign({}, config.data, data),
    setData(p) { Object.assign(this.data, p) },
    triggerEvent(name, detail) { events.push({ name, detail }) },
    selectComponent() { return null },
  }, config.methods, extra)
  return { ctx, events }
}
function observe(config, ctx, needle, ...args) {
  const key = Object.keys(config.observers).find((k) => k.includes(needle))
  config.observers[key].call(ctx, ...args)
}

test('N4:r5 检定开着时故事流层不被盖住(is-covered)', () => {
  const wxml = fs.readFileSync(path.join(ROOT, 'pages/play/index.wxml'), 'utf8')
  const line = wxml.split('\n').find((l) => l.includes('<view class="chfull ') && l.includes('is-covered'))
  assert.ok(line, '找得到故事流外层')
  assert.match(line, /advancedPlay\.show && !playKit\.kit && !\(journeyCheck\.show && journeyCheck\.present === 'inline'\)/)
})

test('N4:故事流没开时内嵌检定改为整屏;开着时铺进故事流并挂上兜底', () => {
  const runtime = require(path.join(ROOT, 'pages/play/utils/r5-player-runtime.js'))
  const m = runtime.methods()
  const view = { sessionId: 7, nodeId: 73, present: 'inline', config: { outcomeRulesVersion: 1, check: { enabled: true, tier: 'medium' } },
    check: { allowedActions: ['ROLL_CHECK'] } }
  const make = (chapterFull) => {
    const page = { data: { chapterFull, journeyCheck: {}, themeBag: {}, chapterParas: [] }, opened: 0, guarded: 0,
      setData(p) { Object.assign(this.data, p) }, refreshThemeBackpack() {}, openChapterFull() { this.opened++ },
      _applyR5PlainOutcome() {} }
    Object.assign(page, m, { _guardInlineCheck() { page.guarded++ }, _applyR5PlainOutcome() {} })
    return page
  }
  const closed = make(false)
  assert.equal(closed._applyR5AdvancedView(view), true)
  assert.equal(closed.data.journeyCheck.present, 'fullscreen')
  assert.equal(closed.opened, 0)
  const open = make(true)
  open._applyR5AdvancedView(view)
  assert.equal(open.data.journeyCheck.present, 'inline')
  assert.equal(open.opened, 1)
  assert.equal(open.guarded, 1)
})

test('N4:内嵌检定段到时还没显形 ⇒ 换整屏检定卡,并把那一段从故事流里摘掉', () => {
  const runtime = require(path.join(ROOT, 'pages/play/utils/r5-player-runtime.js'))
  const timers = []
  const realSet = global.setTimeout, realClear = global.clearTimeout
  global.setTimeout = (fn) => { timers.push(fn); return timers.length }
  global.clearTimeout = () => {}
  try {
    const page = { data: { chapterFull: true, journeyCheck: { show: true, present: 'inline' },
      chapterParas: [{ i: 0, kind: 'text', in: false }, { i: 1, kind: 'journeyCheck', in: false }] },
    setData(p) { for (const k of Object.keys(p)) { if (k === 'journeyCheck.present') this.data.journeyCheck.present = p[k]; else this.data[k] = p[k] } } }
    Object.assign(page, runtime.methods())
    page._guardInlineCheck(); timers.pop()()
    assert.equal(page.data.journeyCheck.present, 'fullscreen')
    assert.deepEqual(page.data.chapterParas.map((p) => p.kind), ['text'])
    // 已经显形:不动
    const ok = { data: { chapterFull: true, journeyCheck: { show: true, present: 'inline' },
      chapterParas: [{ i: 0, kind: 'journeyCheck', in: true }] }, setData() { throw new Error('不该改') } }
    Object.assign(ok, runtime.methods())
    ok._guardInlineCheck(); timers.pop()()
  } finally { global.setTimeout = realSet; global.clearTimeout = realClear }
})

// 2026-12-07 kitsB:原型 KIT.predict 是一列选项 + 「就选它」,没有转盘和火漆印 —— 选中即高亮那一行,发出去的就是那一行(业主「与 HTML 完全一致」)
test('N1:点中一项就高亮那一项;押定时发出去的就是它', () => {
  const config = loadComponent('pages/playkit/components/playkit-predict/index.js')
  const { ctx, events } = ctxOf(config, { options: [{ key: 'A', label: '会' }, { key: 'B', label: '不会' }], reducedMotion: true, show: true }, {})
  ctx.onPick({ currentTarget: { dataset: { i: 1 } } })
  assert.equal(ctx.data.picked, 1)
  assert.equal(ctx.data.cards[1].cls, 'opt--sel')
  ctx.onCommit()
  assert.equal(ctx.data.committed, true)
  assert.deepEqual(events.pop(), { name: 'submit', detail: { key: 'B', index: 1 } })
  const wxml = fs.readFileSync(path.join(ROOT, 'pages/playkit/components/playkit-predict/index.wxml'), 'utf8')
  assert.doesNotMatch(wxml, /pd__ring/)
  assert.match(wxml, /wx:if="\{\{item\.sel && committed && myOptionKey\}\}" class="pd__seal"/, '整屏的印只在服务端记下以后盖')
  assert.match(wxml, /: \(waitLabel \? '已记下你的预测 · ' \+ waitLabel : '已记下你的预测'\)\}\}/)   // 2026-12-08 proto/kitsA:没有可信时间时不留一个悬着的「 · 」   // 2026-12-07 kitsB:原型 api.ok('已记下你的预测 · ' + due)
})

test('N1:重进时服务端已记下本人选项 ⇒ 那一项高亮、已记下、不能再选', () => {
  const config = loadComponent('pages/playkit/components/playkit-predict/index.js')
  const { ctx } = ctxOf(config, { options: [{ key: 'A', label: '会' }, { key: 'B', label: '不会' }], myOptionKey: 'B', reducedMotion: false, show: true }, {})
  observe(config, ctx, 'closeAtHour', true)
  assert.equal(ctx.data.picked, 1)
  assert.equal(ctx.data.committed, true)
  assert.equal(ctx.data.cards[1].sel, true)
  ctx.onPick({ currentTarget: { dataset: { i: 0 } } })
  assert.equal(ctx.data.picked, 1, '押定后不能再换')
})

test('N2:服务端把猜数字这一局重开 ⇒ 解锁,「就这个数」能再交', () => {
  const config = loadComponent('pages/playkit/components/playkit-estimate/index.js')
  const { ctx, events } = ctxOf(config, { unit: '米' }, { _paint() {} })
  ctx._ticks = [1, 2, 3]; ctx._index = 1
  observe(config, ctx, 'submitted', true, 'MISS', 9, 5, '', '米')
  assert.equal(ctx.data.locked, true)
  observe(config, ctx, 'submitted', false, '', 0, 0, '', '米')
  assert.equal(ctx.data.result, null)
  assert.equal(ctx.data.locked, false)
  ctx.data.moved = true   // 真机 1219 R2:拖过滑条才让交(开局不再停在量程正中)
  ctx.onSubmit()
  assert.equal(events.length, 1)
  assert.deepEqual(events[0].detail, { guess: 2 })
})

test('N3:当前任务还没过(PROOF_PENDING)读作「打开任务」,不写待审核', () => {
  const gameplay = require(path.join(ROOT, 'pages/play/utils/theme-gameplay.js'))
  const view = { scope: 'PLAYER', activeQuest: 'node_73', allowedActions: [{ operation: 'QUEST_CANCEL', contentId: 'node_73' }],
    quests: [{ questKey: 'node_73', nodeId: 73, enabled: false, operation: 'QUEST_RESOLVE', disabledReason: 'PROOF_PENDING', trustedPass: false, remainingCount: 1, countScope: 'OWNER' }] }
  const row = gameplay.actionRows(view, [{ nodeId: 73, name: '01 D20' }])[0]
  assert.equal(row.actionText, '打开任务')
  assert.equal(row.disabledText, '')
  assert.equal(row.openable, true)
  const wxml = fs.readFileSync(path.join(ROOT, 'pages/play/theme-backpack.wxml'), 'utf8')
  assert.ok(!wxml.includes('打开原任务'), '不再并排一颗「打开原任务」')
  assert.match(wxml, /data-open="\{\{!item\.enabled && item\.openable\}\}"/)
})

test('N6:自玩通行证开了局(首次到站)没通关、没到期 ⇒ 进行中,不读已完成;有效期一个日期、不写 00:00', () => {
  const os = require(path.join(ROOT, 'utils/order-status.js'))
  const pass = { registrationStatus: 2, paymentStatus: 2, purchaseKind: 2, ownerType: 1, expiresAt: '2026-12-06 00:00:00',
    firstSuccessfulScanAt: '2026-11-05 12:40:00', refundInfo: { refundable: false, reason: '已开始，不可退款' }, cmsTopic: {} }
  const s = os.summarizeOrderState(pass, Date.parse('2026-11-05T05:00:00Z'))
  assert.equal(s.key, 'in_progress')
  assert.notEqual(s.firstScanCompleted, true)
  assert.equal(os.summarizeOrderState(Object.assign({}, pass, { topicCompleted: true })).key, 'completed')
  assert.equal(os.passUntilText('2026-12-06 00:00:00'), '可玩至 12 月 5 日')
  assert.equal(os.passUntilText('2026-12-06 18:30:00'), '可玩至 12 月 6 日')
  // 活动单首扫仍是已完成(原口径不变)
  assert.equal(os.summarizeOrderState({ registrationStatus: 2, paymentStatus: 2, ownerType: 2, firstSuccessfulScanAt: '2026-11-05 12:40:00', cmsActivity: {} }).key, 'completed')
  const src = fs.readFileSync(path.join(ROOT, 'subpackageMember/components/cy/scene-member-order-detail/index.js'), 'utf8')
  assert.match(src, /isSelfPlayPass\(value\) \? '开始游玩' : '首次扫码成功'/)
})

test('N3:状态主题任务站判没过(FAILED、不给原地重开)⇒ 取消任务 → 重新开始 → 重开本站玩法;每局只做一次', async () => {
  const runtime = require(path.join(ROOT, 'pages/play/utils/r5-player-runtime.js'))
  const sent = [], opened = []
  const page = { data: { themeBag: { actionRows: [{ kind: 'QUEST', key: 'node_77', nodeId: 77, cancelable: true, costOptions: [] }] } },
    setData(p) { Object.assign(this.data, p) }, refreshThemeBackpack() { return Promise.resolve(true) },
    _themeGameplayCommand(input) { sent.push(input.operation); return Promise.resolve(true) },
    _nodeById(id) { return { nodeId: id } }, startGame(node) { opened.push(node.nodeId) } }
  page.setData = function (p, cb) { Object.assign(this.data, p); if (cb) cb() }
  Object.assign(page, runtime.methods())
  const view = { sessionId: 11, nodeId: 77, status: 'FAILED', canRetry: false, config: { outcomeRulesVersion: 1 } }
  await page._restartFailedQuest(view)
  assert.deepEqual(sent, ['QUEST_CANCEL', 'QUEST_START'])
  assert.deepEqual(opened, [77])
  assert.equal(page._restartFailedQuest(view), false, '同一局不再重复')
  assert.equal(page._restartFailedQuest(Object.assign({}, view, { sessionId: 12, canRetry: true })), false, '能原地重开的不动')
  // 要选费用组的任务:不替玩家选,打开背包任务页
  page.data.themeBag.actionRows[0].costOptions = [{ label: '体力' }]
  page._restartFailedQuest(Object.assign({}, view, { sessionId: 13 }))
  assert.equal(page.data.themeBackpackOpen, true); assert.equal(page.data.themeBackpackTab, 'game')
})

test('N5:任务站(状态 / 检定主题)编辑器:连结果规则都结算不了的玩法说人话;能结算的不灰;参与方式不给直接参与;选中自动落结果规则', () => {
  const matrix = require(path.join(ROOT, 'pages/publish/utils/publish/gameplay-support-matrix.js'))
  const m = { types: [{ key: 'pricePair', section: 'pricePair', tools: {}, completionProof: false, r5CompletionProof: false },
    { key: 'photoCheck', section: 'photoCheck', tools: {}, completionProof: false, r5CompletionProof: true }], addons: [] }
  assert.equal(matrix.choice(m, 'pricePair', {}, { settled: true }), '这种主题里每一站都要能确认玩家完成，这种玩法确认不了，请换一种玩法')
  assert.equal(matrix.choice(m, 'photoCheck', { outcomeRules: { version: 1 } }, { settled: true }), '')
  const { view } = require(path.join(ROOT, 'pages/publish/temp/r5-editor.js'))
  const cfg = require(path.join(ROOT, 'pages/publish/utils/publish/advanced-game-config.js'))
  const v = view(cfg.defaultConfig(), 0, null, { settled: true })
  assert.match(v.participationOptions.find(r => r.key === 'direct').reason, /定位到达或扫码/)
  assert.equal(view(cfg.defaultConfig(), 0, null, {}).participationOptions.find(r => r.key === 'direct').reason, '')
  const src = fs.readFileSync(path.join(ROOT, 'pages/publish/temp/index.js'), 'utf8')
  assert.match(src, /supportMatrix\.settleOutcome\(this\._supportMatrix, this\._supportContext, advanced, game\.section\)/)
  // 41f622c2 把选中时的默认值并进同一次 patch(patch['formData.validationMethod'] = 5),仍要求任务站默认定位到达
  assert.match(src, /this\._supportContext\.settled && !\[4, 5\]\.includes\(Number\(this\.data\.formData\.validationMethod\)\) && !this\._r5ParticipationChanged\) patch\['formData\.validationMethod'\] = 5/)
})

test('N5:任务站选中服务端能结算的玩法自动落结果规则;非任务站、已有规则、结算不了的玩法不动', () => {
  const matrix = require(path.join(ROOT, 'pages/publish/utils/publish/gameplay-support-matrix.js'))
  const m = { types: [{ key: 'photoCheck', section: 'photoCheck', tools: {}, r5CompletionProof: true }, { key: 'pricePair', section: 'pricePair', tools: {}, r5CompletionProof: false }], addons: [] }
  const a = matrix.settleOutcome(m, { settled: true }, { photoCheck: { enabled: true } }, 'photoCheck')
  assert.equal(a.outcomeRules.version, 1)
  assert.equal(matrix.settleOutcome(m, {}, { photoCheck: { enabled: true } }, 'photoCheck').outcomeRules, undefined)
  assert.equal(matrix.settleOutcome(m, { settled: true }, { pricePair: { enabled: true } }, 'pricePair').outcomeRules, undefined)
  assert.equal(matrix.pickAs({}, { settled: true }).outcomeRules.version, 1)
  assert.equal(matrix.pickAs({}, {}).outcomeRules, undefined)
})
