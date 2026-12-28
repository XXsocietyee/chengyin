'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
let definition, preview, request, upload
const app = {
  globalData: {}, getAuthorization() {}, getUserID() {}, getRequestErrorMessage: err => err.message,
  getUploadClient: () => ({ uploadOne(_, opts) { upload = opts } }),
  sendRequest(opts) { request = opts }
}
global.getApp = () => app
global.Page = value => { definition = value }
global.wx = {
  getStorageSync() {}, setStorageSync() {}, showToast() {}, getSystemInfoSync: () => ({ windowWidth: 375 }),
  nextTick: fn => fn(), chooseMessageFile: opts => opts.success({ tempFiles: [{}] }),
  navigateTo(opts) { opts.success({}); opts.complete() }
}
const event = (dataset, value) => ({ currentTarget: { dataset }, detail: { value } })
function mount(definition) {
  const page = {
    ...definition, data: structuredClone(definition.data),
    setData(patch, done) {
      for (const [path, value] of Object.entries(patch)) {
        const parts = path.replace(/\[(\d+)\]/g, '.$1').split('.')
        const key = parts.pop()
        let obj = this.data
        for (const part of parts) obj = obj[part] ??= {}
        obj[key] = value
      }
      if (done) done.call(this)
    },
    updateAllStatistics() {}, refreshPrimaryActionState() {}
  }
  return page
}
function editor(t, diceOn = false) {
  const page = mount(fabu)
  page.data.diceOn = diceOn
  Object.assign(page.data.formData, {
    productType: 1, chapters: [{ id: 1, _localId: 'c1', name: '1', nodes: [],
      blocks: [{ key: 'p1', type: 'text', content: '1' }] }],
    look: { style: 'PAPER', palette: 'WHITE' }
  })
  global.getCurrentPages = () => [page, {
    route: 'pages/play/index', data: { isPreview: true }, applyPreviewData(data) { preview = data }
  }]
  page.openStoryEditor(event({ index: 0 }))
  page.openChapterSettingsFromStory(event({ index: 0 }))
  t.after(() => { clearTimeout(page._storyUndoTimer); clearTimeout(page._pendingUndoTimer) })
  return page
}
require('../../pages/publish/fabu/index.js')
const fabu = definition
require('../../pages/publish/temp/index.js')
const temp = definition
require('../../subpackageA/pages/video-bounty/index.js')
const submission = definition
const cast = require('../../pages/publish/utils/publish/story-cast.js')
const dice = require('../../pages/publish/fabu/theme-dice-run.js')

for (const on of [false, true]) {
  test('F03/F17/F20 章节背包新增物品后直接放进正文，预览使用同一标识，掷骰 ' + on, t => {
    const p = editor(t, on)
    p.openChapterBackpack()
    p.addRuntimeContent(event({ kind: 'ITEM' }))
    p.onRuntimeItem(event({ index: 0, field: 'name' }, '1'))
    const item = p._storyPickupItems()[0]
    p.closeRuntimeEditor()
    p.openChapterEggs()
    p.addRuntimeEgg()
    for (const [field, value] of Object.entries({ name: '1', content: '2', trigger: 1, threshold: '3' })) {
      p.onRuntimeEgg(event({ index: 0, field }, value))
    }
    p.addRuntimeEggReward(event({ index: 0 }))
    p.onRuntimeEggReward(event({ index: 0, reward: 0, field: 'itemId' }, 0))
    p.closeRuntimeEditor()
    p.confirmChapter()
    p.onStoryAdd(event({ kind: 'more' }))
    assert.deepEqual(p.data.storyMoreItems.map(row => row.kind), ['grid9', 'album', 'divider'])
    assert.deepEqual(p.data.storyPickupItems, [item])
    assert.equal(p.data.storyPickupNames[item.id], item.name)
    p.onStoryPickupChange(event({}, 0))
    p.previewStoryChapter()
    const block = preview.chapters[0].blocks.find(b => b.type === 'storyPickup')
    assert.deepEqual(block.item, item)
    p.openChapterSettingsFromStory(event({ index: 0 }))
    p.openChapterEggs()
    const [egg] = p.data.runtimeEggs
    assert.deepEqual([egg.trigger, egg.threshold, egg.rewards[0].itemId], ['STEPS', 3, item.id])
    p.closeRuntimeEditor()
    p.openChapterBackpack()
    p.onRuntimeItem(event({ index: 0, field: 'name' }, '2'))
    p.closeRuntimeEditor()
    assert.equal(p.data.storyPickupNames[item.id], '2')
  })
}

test('F14/F15 新角色和每章介绍回填，沿途语音在同一页可选新角色', t => {
  const p = editor(t)
  p.onChapterCastSwitch(event({}, true))
  p.addChapterCast()
  p.onCastMemberInput(event({ field: 'name' }, '1'))
  p.onCastMemberInput(event({ field: 'identity' }, '2'))
  const gender = p.data.castGenders[1]
  p.onCastProfilePick(event({ field: 'gender', value: gender }))
  p.onCastClueInput(event({ i: 0, tab: 0 }, '3'))
  p.selectCastIntro(event({ tab: 1 }))
  p.onCastClueInput(event({ i: 1, tab: 1 }, '4'))
  p.saveCastMember()
  const raw = cast.serializeCastConfig(p.data.formData.castConfig, [1])
  const [m] = cast.parseCastConfig(raw).cast
  assert.deepEqual([m.gender, m.identity], [gender, '2'])
  assert.deepEqual(m.clues.map(c => [c.chapterId, c.text, c.intro]), [[null, '3', true], [1, '4', true]])
  assert.equal(p.data.corridorView.speakerNames[1], m.name)
  assert.equal(p._corridorSpeakers[1].id, m.id)
})

function voice(t) {
  const p = editor(t)
  p.data.formData.chapters[0].nodes = [{ id: 1 }]
  p._openChapterVoice(0)
  p.onChapterVoiceSwitch(event({}, true))
  assert.equal(p.confirmChapter(), false)
  p.onCorridorInput(event({ i: 0, field: 'text' }, '1'))
  return p
}

test('F16 录音上传中不能完成，回执到了再存和重开仍有录音', t => {
  const p = voice(t)
  p.uploadCorridorAudio(event({ i: 0 }))
  assert.equal(p.confirmChapter(), false)
  upload.onDone({ ok: true, data: { assetId: 1 } })
  p.confirmChapter()
  p.openChapterSettingsFromStory(event({ index: 0 }))
  assert.equal(p._corridor[0].audioUrl, 'media-asset:1')
  assert.equal(p.data.corridorView.rows[0].hasAudio, true)
})

test('F16 改词后不接收迟到的旧配音，也不误清另一条的上传', t => {
  const p = voice(t)
  p.data.editingTopicId = 1
  p._corridor[0].castId = '1'
  p.genCorridorVoice(event({ i: 0 }))
  const sent = request
  assert.equal(p._chapterVoiceReady(), false)
  p.onCorridorInput(event({ i: 0, field: 'text' }, '2'))
  assert.equal(p._chapterVoiceReady(), true)
  p.addCorridorBeat()
  p.onCorridorInput(event({ i: 1, field: 'text' }, '3'))
  p.uploadCorridorAudio(event({ i: 1 }))
  sent.success({ code: 200, data: { url: 'media-asset:1' } })
  assert.equal(p._corridor[0].audioUrl, undefined)
  assert.equal(p._chapterVoiceReady(), false)
  upload.onDone({ ok: false })
  assert.equal(p._chapterVoiceReady(), true)
})

test('F18/F19 掷输五行保存回填，超出不覆盖，保留物品和结尾台词', t => {
  const p = editor(t, true)
  const run = { enabled: true, sayEnd: '1', loseGive: { mid: { id: 'i1', name: '1' } } }
  p.onDiceRunChange(event({}, run))
  const value = [1, 2, 3, 4, 5].join('\n')
  p.onChapterLostInput(event({}, value + '\n6'))
  assert.equal(p.confirmChapter(), false)
  p.onChapterLostInput(event({}, value))
  p.confirmChapter()
  const saved = dice.runOf(dice.rulesForSave(p.data.formData))
  assert.deepEqual(saved, { ...run, lostLines: value.split('\n') })
  p.openChapterSettingsFromStory(event({ index: 0 }))
  assert.equal(p.data.chapterLostLines, value)
})

for (const key of ['pass', 'fail']) {
  test('F201/F204/F205 结果卡即时更新，迟到的配图不能写到别的玩法 ' + key, () => {
    const p = mount(temp)
    p.data.advanced.qa.enabled = true
    p.data.advanced.qa.mode = 'PICK'
    p.data.advanced.outcomeRules = { version: 1, pass: {}, fail: {} }
    p.data.gameKey = 'qaPick'
    p.data.gameSection = 'qa'
    p._refreshR5Editor()
    const fields = { path: 'outcomeRules.' + key, key }
    p.toggleOutcomeFeedback(event(fields, true))
    p.previewOutcome(event(fields))
    p.inputOutcomeReply(event(fields, '1'))
    let done
    app.chooseImage = fn => { done = fn }
    p.uploadOutcomeImage(event(fields))
    const images = [1, 2, 3].map(n => 'media-asset:' + n)
    done(images)
    const row = () => p.data.r5Editor.fbRows.find(r => r.key === key)
    assert.equal(row().preview.text, '1')
    assert.deepEqual(row().preview.images, images)
    p.removeOutcomeImage(event({ ...fields, index: 0 }))
    assert.deepEqual(row().preview.images, images.slice(1))
    p.uploadOutcomeImage(event(fields))
    p.data.gameKey = 'sort'
    p.data.advanced.outcomeRules = { version: 1, pass: {}, fail: {} }
    done(images)
    assert.equal(p.data.advanced.outcomeRules[key].images, undefined)
  })
}

test('投稿提交后继续填下一条，前一条的成功回执不清空新输入', async () => {
  const p = mount(submission)
  p.load = () => {}
  p.onLoad({ campaignKey: '1', topicId: '1' })
  p.onPlatform({ detail: { key: p.data.platforms[0].key } })
  p.onUrl(event({}, '1'))
  p.onGroup(event({}, '2'))
  p.submit()
  const first = request
  p.submit()
  assert.equal(request, first)
  assert.equal(JSON.parse(first.data).originGroupKey, '2')
  p.onUrl(event({}, '3'))
  first.success({ code: 200 })
  await Promise.resolve()
  assert.equal(p.data.form.sourceUrl, '3')
  p.submit()
  request.success({ code: 200 })
  await Promise.resolve()
  assert.equal(p.data.form.sourceUrl, '')
})

test('F202/F203 选择已发券，上传勋章并切换样式，模板回填再存不丢', () => {
  const p = mount(temp)
  p.onRewardCouponChange({ detail: { couponId: 1, couponName: '1' } })
  p.onToggleMedal(event({}, true))
  app.chooseImage = done => done(['media-asset:1'])
  p.uploadMedal()
  p.onMedalNameInput(event({}, '2'))
  p.onMedalStyle(event({}, 1))
  const saved = p.prepareFormData()
  const fields = row => [row.couponId, row.medalName, row.medalImg, row.medalStyle]
  assert.deepEqual(fields(saved), [1, '2', 'media-asset:1', 'enamel'])
  const next = mount(temp)
  next.fillFormWithTemplateData(saved)
  assert.ok(next.data.rwCoupon && next.data.rwMedal)
  assert.deepEqual(fields(next.prepareFormData()), fields(saved))
})

const config = require('../../pages/publish/utils/publish/advanced-game-config.js')
const games = {
  steps: 'walk', react: 'reaction', shake: 'ballshake', quiet: 'quiethold',
  compass: 'compass', shout: 'shout', countdown: 'countdown', stopwatch: 'stopwatch'
}
for (const [key, type] of Object.entries(games)) {
  test('F207 选择玩法、填写、保存、回填、生成预览 ' + key, () => {
    const p = mount(temp)
    p.pickGame(event({ key }))
    if (key === 'compass') p.onAdvancedField(event({ section: key, field: 'bearing', numeric: '1' }, '0'))
    if (key === 'countdown') p.onAdvancedField(event({ section: key, field: 'doneText' }, '1'))
    for (const mode of ['inline', 'fullscreen']) {
      p.onPickPresent(event({}, p.data.presentOptions.findIndex(o => o.key === mode)))
      const saved = p.prepareFormData()
      const next = mount(temp)
      next.fillFormWithTemplateData(saved)
      assert.equal(next.data.gameKey, key)
      assert.equal(next.data.advanced.present, mode)
      assert.equal(config.validate(next.data.advanced), '')
      assert.equal(next._pvBuild(next.data.advanced, {}).type, type)
    }
  })
}
