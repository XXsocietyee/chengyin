'use strict'

// 只替换微信宿主和传输。每次回包都从字符串重建，不能借用上一个页面的对象。
const test = require('node:test')
const assert = require('node:assert/strict')
const { kindOf } = require('../../pages/playrun/components/q-shell/contract')
const { validateTopicBingo } = require('../../pages/publish/utils/publish/advanced-game-config')
const read = path => require('node:fs').readFileSync(require.resolve('../../pages/' + path + '/index.wxml'), 'utf8')
const template = read('publish/temp')
const topicXml = read('publish/fabu')

// 从控件取事件和 data-*，循环项只传当前行，避免手填一套与模板不一致的 dataset。
function fire(vm, xml, selector, type = 'tap', detail = {}, scope = {}) {
  const tag = xml.match(/<[\w-]+\s(?:[^">]|"[^"]*")*>/g).find(t => t.includes(selector))
  assert.ok(tag, selector)
  const handler = tag.match(new RegExp('(?:bind|catch):?' + type + '="(\\w+)"'))?.[1]
  assert.equal(typeof vm[handler], 'function', selector + ' ' + type)
  const dataset = {}
  for (const [, key, value] of tag.matchAll(/data-([\w-]+)="([^"]*)"/g)) {
    const path = value.match(/^\{\{\s*([\w.]+)\s*\}\}$/)?.[1]
    dataset[key] = path ? path.split('.').reduce((o, k) => o?.[k], scope) : value
  }
  return vm[handler]({ currentTarget: { dataset }, detail })
}
const storage = new Map()
const requests = []
let definition, stack
const app = {
  globalData: {}, getUserID: () => 7, getAuthorization: () => '合成',
  sendRequest(request) { requests.push(request) },
  getRequestErrorMessage: error => error.message, tips: assert.fail,
}
global.getApp = () => app
global.getCurrentPages = () => stack
global.Page = global.Component = value => { definition = value }
global.Behavior = value => value
global.wx = {
  getStorageSync: k => storage.get(k),
  setStorageSync: (k, v) => storage.set(k, structuredClone(v)),
  removeStorageSync: k => storage.delete(k),
  getSystemInfoSync: () => ({ windowWidth: 375 }),
  nextTick: fn => fn(), showToast() {}, pageScrollTo() {}, setNavigationBarColor() {},
  navigateTo(options) {
    assert.equal(options.url, '/pages/play/index?preview=1')
    options.success({})
    options.complete()
  },
}

require('../../pages/publish/temp/index')
const temp = definition
require('../../pages/publish/fabu/index')
const fabu = definition
require('../../pages/play/index')
const play = definition
require('../../pages/play/components/advanced-game/index')
const game = definition
require('../../pages/publishkit/components/reward-selector/index')
const selector = definition
require('../../pages/playkit/components/playkit/index')
const dispatcher = definition
require('../../pages/playkit/components/playkit-qa/index')
const qaInput = definition
require('../../pages/publishkit/components/q-try/index')
const question = definition

test.beforeEach(() => {
  storage.clear()
  requests.length = 0
  stack = []
  app.chooseImage = assert.fail
})
test.afterEach(() => assert.deepEqual(requests.map(r => r.url), []))

const event = (dataset, value) => ({ currentTarget: { dataset }, detail: { value } })
function mount(t, spec) {
  const page = {
    ...spec, ...spec.methods, data: structuredClone(spec.data),
    setData(patch, done) {
      for (const [path, value] of Object.entries(patch)) {
        const keys = path.replace(/\[(\d+)\]/g, '.$1').split('.')
        const key = keys.pop()
        keys.reduce((obj, part) => obj[part] ??= {}, this.data)[key] = value
      }
      done?.call(this)
    },
  }
  t.after(() => { if (!page._disposed && !page._unloaded) page.onUnload?.() })
  return page
}

function request(endpoint) {
  const r = requests.shift()
  assert.equal(r?.url, '/api/template/' + endpoint)
  assert.equal(r.method, 'POST')
  return r
}

const category = { id: 7, categoryName: '合成类别' }
function pick(p, key) {
  fire(p, template, p.data.gameKey ? 'aria-label="更换玩法"' : 'aria-label="选择玩法"')
  const groups = p.data.r5Editor.gameGroups
  const pickKey = key === 'hangman' ? 'qaText' : key
  const idx = groups.findIndex(group => group.items.some(g => g.pickKey === pickKey))
  assert.ok(idx >= 0, key)
  fire(p, template, 'class="cg-gsheet-navi ', 'tap', {}, { idx })
  const g = groups[p.data.sheetGroup].items.find(item => item.pickKey === pickKey)
  fire(p, template, 'class="cg-r5-row cg-grow ', 'tap', {}, { g })
  fire(p, template, 'aria-label="完成选择玩法"')
  if (key === 'hangman') fire(p, template, 'accessibility-label="逐字猜词"', 'change', { value: true })
  assert.equal(p.data.gameKey, key)
}

function author(t, key, title) {
  const p = mount(t, temp)
  fire(p, template, 'bindinput="onTitleChange"', 'input', { value: title })
  fire(p, template, 'bindinput="onDescriptionChange"', 'input', { value: title + '描述' })
  p.updateCategorySelection([category.id], [category])
  fire(p, template, 'bindtap="addModule"', 'tap', {}, { item: { key: 'finish' } })
  if (key === 'scan') {
    const value = p.data.r5Editor.participationOptions.findIndex(o => o.key === key)
    fire(p, template, 'range="{{r5Editor.participationOptions}}"', 'change', { value })
    fire(p, template, 'accessibility-label="扫完回复"', 'change', { value: true })
  } else pick(p, key)
  fire(p, template, 'range="{{presentOptions}}"', 'change', { value: p.data.presentOptions.findIndex(o => o.key === 'fullscreen') })
  return p
}

// 保存后先按真实流程确认归属，退出，再用本人详情重新打开并投稿。
function roundTrip(t, p, id) {
  assert.deepEqual(p._collectValidationErrors(false), {})
  const key = p.data.gameKey
  const section = p.data.gameSection || 'scan'
  const input = structuredClone(p.data.advanced[section])
  fire(p, template, 'bindtap="saveDraft"')
  const write = request('draft')
  const saved = JSON.parse(write.data)
  const config = JSON.parse(saved.advancedConfigJson)
  assert.doesNotMatch(write.data, /"undefined"/)
  assert.equal(saved.status, 0)
  assert.equal(saved.title, p.data.formData.title)
  assert.equal(config[section].enabled, true)
  assert.equal(config.present, 'fullscreen')
  checkFields(config[section], input, section)
  const detail = JSON.stringify({ ...saved, id, canEdit: true, sysCategoryList: [category] })
  function read() {
    const r = request('author-myinfo')
    assert.equal(r.data.id, id)
    r.success({ code: 200, data: JSON.parse(detail) })
  }
  write.success({ code: 200, data: { id } })
  read()
  assert.equal(p.data.resultSheet.show, true)
  p.onUnload()

  const next = mount(t, temp)
  next._templateId = id
  next.data.isMyScope = true
  next.getData()
  read()
  assert.equal(next.data.loadError, '')
  assert.equal(next.data.gameKey, key)
  assert.equal(next.data.presentChoice, 'fullscreen')
  if (config.outcomeRules) {
    assert.deepEqual(next.data.advanced.outcomeRules, config.outcomeRules)
    for (const k of ['pass', 'fail']) {
      const rule = config.outcomeRules[k]
      if (!rule?.reply) continue
      const row = next.data.r5Editor.fbRows.find(r => r.key === k)
      assert.deepEqual(row.preview, { text: rule.reply, images: rule.images })
    }
  }
  if (saved.couponId) assert.equal(next.data.rwCoupon, true)
  if (saved.medalName) assert.equal(next.data.rwMedal, true)
  checkFields(next.data.advanced[section], input, section)
  assert.deepEqual(next._collectValidationErrors(false), {})
  if (key && key !== 'album') playSaved(t, next)
  next.publishGame()
  const publish = request('publish')
  const body = JSON.parse(publish.data)
  assert.doesNotMatch(publish.data, /"undefined"/)
  assert.equal(body.id, id)
  assert.equal(body.status, 1)
  assert.equal(body.copyFromTemplateId, id)
  // 两次写入只有请求元数据、记录标识和空的上传辅助字段不同。
  assert.deepEqual(content(body), content(saved))
  publish.success({ code: 200, data: { id } })
  assert.equal(next.data.resultSheet.show, true)
  next.onUnload()
  // 本人列表返回已审核状态，审核过程不在离线测试内。
  return { ...body, draftStatus: 1, status: 1 }
}

// 本人详情回填之后才试玩。七题从题壳的 act 走到试玩结果，其余检查整屏组件接收的配置和退出。
function playSaved(t, p) {
  fire(p, template, 'bindtap="tryCurrentGame"')
  const { pvKit: kit, advanced: a } = p.data
  assert.equal(p.data.pvStepKey, 'challenge')
  assert.equal(kit.present, 'fullscreen')
  if (!kit.fresh) {
    assert.match(template, /<cy-playkit class="[^"]*" wx:elif="[^"]*pvKit[^"]*" kit="{{pvKit}}"/)
    assert.ok(read('playkit/components/playkit').includes("kit.type === '" + kit.type + "'"), kit.type)
    fire(p, template, 'aria-label="退出试玩"')
  } else {
    const q = mount(t, question)
    q.data.kit = kit
    q.triggerEvent = (type, detail) => fire(p, template, '<cy-q-try ', type, detail)
    const xml = read('publishkit/components/q-try')
    const answer = {
      qa: () => ({ mode: 'pick', optionId: kit.options[1].id }),
      hangman: () => ({ input: a.hangman.answer }),
      match: () => ({ pairs: a.match.pairs }),
      classify: () => ({ placement: a.classify.answer }),
      sort: () => ({ order: a.sort.answerOrder }),
      branch: () => ({ optionId: kit.options[0].id }),
    }
    const action = kit.type === 'branch' ? 'choose' : 'submit'
    assert.equal(p.data.pvDone, false)
    fire(q, xml, '<q-shell ', 'act', { type: 'kitaction', payload: { type: kit.type, action, detail: answer[kit.type]() } })
    const result = p.data.pvKit
    assert.equal(result.ended || result.solved || result.passed, true, kit.type)
    assert.equal(p.data.pvDone, true)
    fire(q, xml, '<q-shell ', 'act', { type: 'close' })
  }
  assert.equal(p.data.previewVisible, false)
}

function content(row) {
  const fields = { ...row, advancedConfigJson: JSON.parse(row.advancedConfigJson) }
  for (const key of ['id', 'copyFromTemplateId', 'requestId', 'status']) delete fields[key]
  for (const key of ['interactionType', 'audioFileName', 'audioFormat']) {
    if (fields[key] === '') delete fields[key]
  }
  return fields
}

// 空的可选项会被序列化器移除。逐项核对作者填过的值，包括数组顺序和嵌套字段。
function checkFields(actual, expected, path) {
  if (expected === '' || expected == null || actual === expected) return
  if (typeof expected !== 'object') return assert.deepEqual(actual, expected, path)
  if (Array.isArray(expected)) {
    if (!expected.length) return
    assert.equal(actual?.length, expected.length, path)
  }
  for (const [k, v] of Object.entries(expected)) checkFields(actual?.[k], v, path + '.' + k)
}

function preview(t, row) {
  const editor = mount(t, fabu)
  const paragraphs = [row.title + '甲', row.title + '乙']
  const blocks = paragraphs.map((content, i) => ({ key: 'p' + i, type: 'text', content }))
  Object.assign(editor.data.formData, {
    productType: 1, name: '合成主题', look: { style: 'PAPER', palette: 'WHITE' },
    chapters: [{ id: 1, _localId: 'c1', name: '合成章', nodes: [], blocks }],
  })
  editor.openStoryEditor(event({ index: 0 }))
  // 扫码是地点的参与方式，不能当作无地点的故事玩法。
  const scan = row.validationMethod === 4
  editor.insertStoryNodeAt(event({ kind: scan ? 'place' : 'game', index: 2 }))
  if (scan) {
    const read = requests.shift()
    assert.equal(read.url, '/api/role/info')
    read.success({ code: 200, data: { permission: { maxNodesPerTheme: 9 } } })
    editor.setData({ 'nodesForm.latitude': '1', 'nodesForm.longitude': '1', 'nodesForm.address': '合成地点' })
  }
  if (scan) fire(editor, topicXml, 'accessibility-label="玩法"', 'change', { value: true })
  else fire(editor, topicXml, 'title="玩法模板"', 'press')
  assert.equal(editor.data.nodeSheetView, 'games')
  request('list').success({ code: 200, data: { rows: [], total: 0 } })
  request('my-list').success({ code: 200, data: { rows: [structuredClone(row)] } })
  assert.equal(editor.data.tempListState, 'ready')
  fire(editor, topicXml, 'data-source="mine"', 'tap', {}, { item: editor.data.tempList[0] })
  fire(editor, topicXml, 'bindtap="confirmTemp"')
  if (scan) editor.confirmNode()
  // 主题重开只保留绑定 ID，玩法内容必须从本人详情取回。
  const draft = JSON.stringify(editor._buildSubmitPayload({ draft: true }))
  editor.onUnload()
  const { chapters, ...topic } = JSON.parse(draft)
  const [{ nodes, ...chapter }] = chapters
  const cmsTopicNodeList = nodes.map(n => {
    assert.equal(n.templateId, row.id)
    delete n.templateInfo
    return { ...n, id: 99 }
  })
  const reopened = mount(t, fabu)
  assert.equal(reopened.applyEditingTopic({ topic, chapters: [{ ...chapter, cmsTopicNodeList }] }), true)
  if (nodes.length) {
    const detail = request('author-myinfo')
    assert.equal(Number(detail.data.id), row.id)
    detail.success({ code: 200, data: structuredClone(row) })
  }
  reopened.openStoryEditor(event({ index: 0 }))
  const player = mount(t, play)
  player.route = 'pages/play/index'
  player.setData({ isPreview: true, reducedMotion: true })
  stack = [reopened, player]
  fire(reopened, topicXml, 'bindtap="previewStoryChapter"')
  assert.equal(player.data.storyIntro.show, true)
  player.startStoryIntro()
  assert.equal(player.data.chapterGate.show, true)
  player.continueChapterGate()
  const paras = player.data.chapterParas
  assert.deepEqual(paras.filter(p => p.kind === 'text').map(p => p.text), paragraphs)
  if (paras[2]?.kind === 'dream') {
    player.openAlbum(event({ i: 2 }))
    assert.equal(player.data.album.show, true)
    return { type: 'album', ...player.data.album }
  }
  assert.equal(reopened.data.formData.chapters[0].nodes[0].templateId, row.id)
  const [node] = player.data.nodes
  assert.equal(node.hasGame, true)
  assert.equal(node.gameTitle, row.title)
  player.setData({ advancedPlay: { show: true, node } })
  const component = connect(t, player, node)
  component.setData({ preview: true })
  component.start()
  return player.data.playKit.kit
}

function fields(p, values) {
  for (const [path, value] of Object.entries(values)) {
    if (path === 'frameUrl') {
      app.chooseImage = done => done([value])
      p.uploadPhotoFrame()
      continue
    }
    const parts = path.split('.')
    const field = parts.pop()
    const section = [p.data.gameSection || 'scan', ...parts].join('.')
    const numeric = typeof value === 'number' ? '1' : '0'
    p.onAdvancedField(event({ section, field, numeric }, String(value)))
  }
}
function labels(p, list, values, field = 'label') {
  const path = p.data.gameSection + '.' + list
  values.forEach((v, index) => p.updateAdvancedRow(event({ path, index, field }, v)))
}
function choice(p, images) {
  labels(p, 'options', ['甲', '乙'])
  p.pickCorrectQaOption(event({ index: 1 }))
  labels(p, 'options', ['回话甲', '回话乙'], 'fb')
  images?.forEach((url, index) => {
    app.chooseImage = done => done([url])
    p.qzOptionImg(event({ index }))
  })
}
function branch(p) {
  p.updateBranchStep(event({ index: 0, field: 'body' }, '合成开头'))
  for (const [optionindex, label] of ['甲', '乙'].entries()) {
    p.addBranchStep()
    const index = optionindex + 1
    p.updateBranchStep(event({ index, field: 'body' }, '合成结尾' + label))
    const nextStepId = p.data.advanced.branch.steps[index].id
    for (const [field, v] of Object.entries({ label, nextStepId })) {
      p.updateBranchOption(event({ stepindex: 0, optionindex, field }, v))
    }
  }
}
function barter(p) {
  labels(p, 'items', ['甲物', '乙物'], 'name')
  labels(p, 'goals', ['乙物'])
  p.bxStartAdd()
  p.bxGoalItem(event({ index: 0 }, 1))
  for (const index of [0, 1]) {
    p.bxOfferPick(event({ index, side: 'give' }, index))
    p.bxOfferPick(event({ index, side: 'get' }, 1 - index))
  }
}
function deduction(p, values) {
  for (const [f, value] of Object.entries(values)) p.onDkText(event({ section: p.data.gameSection, f }, value))
}

// 题型、创作入口、表单输入、玩家应收到的公开字段。答案只在作者存读时核对。
const cases = [
  ['choice', 'qaPick', { title: '选择甲' }, { type: 'qa', mode: 'pick', title: '选择甲', options: [{ t: '甲' }, { t: '乙' }] }, p => choice(p)],
  ['image', 'qaPick', { title: '选图乙' }, { type: 'qa', title: '选图乙', options: [{ img: '/a.png' }, { img: '/b.png' }] },
    p => choice(p, ['/a.png', '/b.png'])],
  ['spell', 'hangman', { prompt: '补字丙' }, { type: 'hangman', title: '补字丙', inputMode: 'pool', slots: [{ kind: 'BLANK' }, { kind: 'BLANK' }] }, p => {
    p.qzHangmanAnswer(event({}, '甲乙'))
    p.qzHangmanPool(event({}, '丙 甲 丁 乙'))
    p.qzHangmanPoolBlur()
  }],
  ['order', 'sort', { prompt: '排序丁', word: '合成' }, { type: 'sort', prompt: '排序丁', hasWord: true, items: [{ label: '乙' }, { label: '丙' }, { label: '甲' }] },
    p => labels(p, 'items', ['甲', '乙', '丙'])],
  ['match', 'match', { prompt: '连线戊' }, { type: 'match', prompt: '连线戊', left: [{ label: '甲' }, { label: '乙' }], right: [{ label: '丁' }, { label: '丙' }] }, p => {
    labels(p, 'left', ['甲', '乙'])
    labels(p, 'right', ['丙', '丁'])
  }],
  ['sorting', 'classify', { prompt: '分类己' }, { type: 'classify', prompt: '分类己', bins: [{ label: '一' }, { label: '二' }], items: [{ label: '甲' }, { label: '乙' }] }, p => {
    labels(p, 'bins', ['一', '二'])
    labels(p, 'items', ['甲', '乙'])
  }],
  ['story', 'branch', {}, { type: 'branch', body: '合成开头', options: [{ t: '甲' }, { t: '乙' }] }, branch],

  ['C01', 'qaText', { title: '合成问答', answerText: '甲丙' }, { type: 'qa', mode: 'type', title: '合成问答' }],
  ['C02', 'hangman', { prompt: '合成键盘' }, { type: 'hangman', title: '合成键盘' }, p => {
    p.qzHangmanAnswer(event({}, '丙丁戊'))
    p.qzHangmanPool(event({}, ''))
    p.qzHangmanPoolBlur()
  }],
  ['C03', 'estimate', { title: '合成数', min: 3, max: 80, unit: '件', answer: 31, tolerance: 2 }, { type: 'estimate', title: '合成数', min: 3, max: 80, unit: '件' }],
  ['C04', 'hidden', { title: '合成图', hint: '提示丙', imageUrl: '/c.png', maxTries: 4 }, { type: 'hidden', hint: '提示丙', imageUrl: '/c.png', maxTries: 4, targets: [{ label: '甲' }, { label: '乙' }, { label: '丙' }] },
    p => labels(p, 'hotspots', ['甲', '乙', '丙'])],
  ['C05', 'mixer', { title: '合成轨', captionBefore: '前', captionAfter: '后', wrongReply: '再选' }, { type: 'mixer', captionBefore: '前', captionAfter: '后', tracks: [{ label: '甲轨' }, { label: '乙轨' }] }, p => {
    labels(p, 'tracks', ['甲轨', '乙轨'])
    p.mxAnswer(event({}, 1))
  }],
  ['C06', 'barter', { title: '合成交换' }, { type: 'barter', title: '合成交换', items: [{ name: '甲物' }, { name: '乙物' }], goals: [{ label: '乙物' }] }, barter],
  ['C07', 'testimony', {}, { type: 'testimony', speaker: { name: '合成角色' }, statements: [{ text: '甲句' }, { text: '乙句' }] },
    p => deduction(p, { speaker: '合成角色', statements: '甲句｜追问甲｜甲证\n乙句｜追问乙\n+丙句', evidence: '甲证\n乙证' })],
  ['C08', 'streetSeq', {}, { type: 'streetseq', prompt: '合成序列', mode: 'tap', pictogram: '/d.png', length: 3, icons: [{ label: '方' }, { label: '圆' }] },
    p => deduction(p, { prompt: '合成序列', variants: '/d.png 方 圆 方' })],

  ['D01', 'countdown', { kicker: '合成倒数', seconds: 45, doneText: '计时结束' }, { type: 'countdown', seconds: 45, doneText: '计时结束' }],
  ['D02', 'react', { kicker: '合成反应', rounds: 4, goalMs: 410 }, { type: 'reaction', rounds: 4, goalMs: 410 }],
  ['D03', 'stopwatch', { kicker: '合成停表', targetSeconds: 7, toleranceMs: 220, tries: 2 }, { type: 'stopwatch', targetSeconds: 7, toleranceMs: 220, tries: 2 }],
  ['D04', 'random', { deckName: '合成卡组' }, { type: 'random', deckName: '合成卡组', cards: [{ title: '合成卡', body: '合成内容' }] }, p => {
    labels(p, 'items', ['合成卡'])
    labels(p, 'items', ['合成内容'], 'content')
  }],
  ['D05', 'coin', { kicker: '合成硬币', 'heads.action': '正面动作', 'tails.action': '反面动作' }, { type: 'coinflip', headsAction: '正面动作', tailsAction: '反面动作' }],
  ['D06', 'dice', { kicker: '合成骰子' }, { type: 'diceroll', faces: ['一', '二', '三', '四', '五', '六'] },
    p => Array.from('一二三四五六').forEach((v, index) => p.onDiceFace(event({ index }, v)))],
  ['D07', 'predict', { question: '合成预测', hint: '合成提示', closeAtHour: 17 }, { type: 'predict', question: '合成预测', closeAtHour: 17, options: [{ label: '甲' }, { label: '乙' }] },
    p => labels(p, 'options', ['甲', '乙'])],
  ['D08', 'shake', { kicker: '合成弹球', goal: 26, seconds: 19 }, { type: 'ballshake', goal: 26, timed: true, seconds: 19 },
    p => p.onAdvancedSubToggle(event({ key: 'ballShake.timed' }, true))],
  ['D09', 'quiet', { kicker: '合成安静', sub: '合成副句', seconds: 11 }, { type: 'quiethold', sub: '合成副句', seconds: 11 }],
  // D10 在主题里单独保存。
  ['D11', 'dailySign', { signer: '落款甲' }, { type: 'dailysign', signer: '落款甲', lines: ['合成甲', '合成乙'] }, p => {
    p.addDailyPoem()
    p.updateDailyPoem(event({ index: 0 }, '合成甲\n合成乙'))
  }],
  ['D12', 'blindTaste', { title: '合成盲品', hint: '合成提示', steps: '合成步骤' }, { type: 'blindtaste', steps: '合成步骤', options: [{ label: '甲味' }, { label: '乙味' }] },
    p => labels(p, 'options', ['甲味', '乙味'])],
  ['D13', 'steps', { goal: 3200 }, { type: 'walk', goal: 3200 }],
  ['D14', 'compass', { kicker: '合成方向', bearing: 0, tolerance: 12, holdSeconds: 4, hint: '方向甲' }, { type: 'compass', bearing: 0, tolerance: 12, holdSeconds: 4, hint: '方向甲' }],
  ['D15', 'shout', { kicker: '合成声音', seconds: 7 }, { type: 'shout', seconds: 7 }],
  ['D16', 'check', { skill: '合成能力', successText: '检定甲', failText: '检定乙' }, { type: 'journeycheck', skill: '合成能力', successText: '检定甲', failText: '检定乙' }],
  ['D17', 'typeIn', { title: '合成输入', target: 'A12', seconds: 16 }, { type: 'typein', target: 'A12', seconds: 16 }],
  ['D18', 'scan', { reply: '扫码回复' }, { type: 'scan', kind: '文字', reply: '扫码回复' }],
  ['D19', 'profile', { title: '合成建档', lead: '资料甲' }, { type: 'profile', lead: '资料甲', questions: [{ label: '合成问题' }] },
    p => labels(p, 'questions', ['合成问题'])],
  ['D20', 'note', { title: '合成留言', prompt: '留言甲', maxLength: 32 }, { type: 'note', prompt: '留言甲', maxLength: 32 }],
  ['D21', 'photoCheck', { title: '合成拍照', frameUrl: '/g.png', frameOpacity: 52, requirement: '样例甲', shotNote: '拍照甲' }, { type: 'photocheck', frameUrl: '/g.png', frameOpacity: 52, shotNote: '拍照甲' }],
  ['D22', 'objectCard', { title: '合成物卡', frameUrl: '/h.png', frameOpacity: 36, requirement: '样例乙', cardTitle: '合成卡名' }, { type: 'photocheck', frameUrl: '/h.png', frameOpacity: 36, mode: 'CARD', cardTitle: '合成卡名' }],
  ['D23', 'album', {}, { type: 'album', images: [{ url: '/e.png', line: '配文甲' }, { url: '/f.png', line: '配文乙' }] }, p => {
    for (const [index, url] of ['/e.png', '/f.png'].entries()) {
      app.chooseImage = done => done([url])
      p.chooseAlbumImage(event({}))
      p.onAlbumLine(event({ index }, ['配文甲', '配文乙'][index]))
    }
  }],
]

for (const [i, [id, key, inputs, expected, edit]] of cases.entries()) {
  test('F20/F21/F206/F207 ' + id + ' ' + key, t => {
    const p = author(t, key, '合成' + id)
    if (key === 'scan') assert.equal(p.data.formData.validationMethod, 4)
    else assert.equal(p.data.gameKey, key)
    fields(p, inputs)
    edit?.(p)
    const row = roundTrip(t, p, 100 + i)
    const kit = preview(t, row)
    checkFields(kit, expected, id)
    if (inputs.kicker) assert.equal(kit.kicker, inputs.kicker)
    if (inputs.title) assert.equal(kit.title, inputs.title)
    if (id !== 'D23') assert.equal(kit.present, 'fullscreen')
    if (i < 7) {
      assert.equal(kindOf(kit, 'paper'), id)
      assert.equal(kindOf(kit, 'survival'), id === 'choice' ? 'choice-dot' : id)
    }
    if (id === 'spell') assert.deepEqual(kit.pool.slice().sort(), Array.from('甲乙丙丁').sort())
    if (id === 'C02') assert.equal(kit.inputMode, undefined)
    assert.doesNotMatch(JSON.stringify(kit), /"(answer|answerText|answerOrder|word|pairs|correct|hotspots|accept|wrongReply)":/)
  })
}

// 模拟服务端公开回包，只交付本次结果或格名，不把模板答案交给玩家。
function connect(t, player, node) {
  const component = mount(t, game)
  component.setData({ show: true, node })
  component.triggerEvent = (name, detail) => {
    if (name === 'session') player.onAdvancedSession({ detail })
  }
  return component
}
function session(t, player, node) {
  player.setData({ isPreview: true, reducedMotion: true, advancedPlay: { show: true, node } })
  const component = connect(t, player, node)
  return view => component.hydrate({
    nodeId: node.nodeId, sessionId: 11, status: 'RUNNING', ...structuredClone(view),
  })
}

test('F21/F207 D10 bingo 按主题存九格，退出再读，玩家得到按位置排列的格名', t => {
  const editor = mount(t, fabu)
  const expected = []
  for (const [index, pos] of [0, 1, 2, 5, 4, 3, 6, 7, 8].entries()) {
    const cell = { label: '合成格' + index, feedbackText: '合成反馈' + index, couponId: 200 + index }
    expected[pos] = cell
    editor.onBingoLabelInput(event({ index }, cell.label))
    editor.onBingoFeedbackInput(event({ index }, cell.feedbackText))
    editor.onBingoCouponChange({ ...event({ index }), detail: { couponId: cell.couponId } })
  }
  const draft = JSON.stringify(editor._buildSubmitPayload({ draft: true }))
  editor.onUnload()
  const next = mount(t, fabu)
  next.applyEditingTopic({ topic: JSON.parse(draft), chapters: [], tickets: [] })
  assert.deepEqual(next._bingoCellsByPosition(), expected)
  const { bingo } = JSON.parse(next._buildSubmitPayload().completeRuleJson)
  assert.deepEqual(bingo, { enabled: true, cells: expected })
  assert.equal(validateTopicBingo(bingo), '')
  const labels = bingo.cells.map(c => c.label)
  const player = mount(t, play)
  const receive = session(t, player, { nodeId: 10 })
  receive({ version: 1, playKit: { bingo: { labels, cellSpecs: labels.map(t => ({ t })) } } })
  const kit = player.data.playKit.kit
  assert.equal(kit.type, 'bingo')
  assert.deepEqual(kit.labels, expected.map(c => c.label))
  assert.deepEqual(kit.cellSpecs.map(c => c.t), kit.labels)
})

for (const id of [201, 202, 203, 204]) {
  test('F' + id + '/F205 文字问答投稿、退出、回读与玩家反馈', t => {
    const p = author(t, 'qaText', '合成反馈' + id)
    fields(p, { title: '合成问题' + id, answerText: '合成输入' + id })
    const key = id === 204 ? 'fail' : 'pass'
    const feedback = (selector, type, value) => fire(p, template, selector, type, { value },
      { fb: p.data.r5Editor.fbRows.find(r => r.key === key) })
    feedback('bindchange="toggleOutcomeFeedback"', 'change', true)
    feedback('aria-label="{{fb.label}}的文字"', 'input', '初稿')
    feedback('aria-expanded="{{open}}"', 'tap')
    const card = () => {
      assert.match(template, /<template is="feedbackPreview" data="\{\{fb, open: fbPreview === fb.key/)
      assert.match(template, /wx:if="\{\{open\}\}" class="cg-result"/)
      assert.match(template, /class="cg-result-text" scroll-y>\{\{fb.preview.text\}\}/)
      assert.match(template, /wx:for="\{\{fb.preview.images\}\}"[^<]*src="\{\{item\}\}"/)
      return p.data.r5Editor.fbRows.find(r => r.key === p.data.fbPreview).preview
    }
    assert.equal(card().text, '初稿')
    const reply = '回话' + id
    feedback('aria-label="{{fb.label}}的文字"', 'input', reply)
    assert.equal(card().text, reply)
    const images = [1, 2, 3].map(i => 'media-asset:' + (10 * id + i))
    app.chooseImage = (done, count) => {
      assert.equal(count, 3)
      done(images.slice())
    }
    feedback('aria-label="添加{{fb.label}}配图"', 'tap')
    app.chooseImage = assert.fail
    feedback('aria-label="添加{{fb.label}}配图"', 'tap')
    assert.deepEqual(card(), { text: reply, images })
    fire(p, template, 'bindtap="tryCurrentGame"')
    const kit = mount(t, dispatcher)
    kit.data.kit = p.data.pvKit
    kit.triggerEvent = (type, detail) => fire(p, template, '<cy-playkit class=', type, detail)
    const input = mount(t, qaInput)
    input.data.mode = kit.data.kit.mode
    input.triggerEvent = (type, detail) => fire(kit, read('playkit/components/playkit'), '<cy-playkit-qa ', type, detail)
    const xml = read('playkit/components/playkit-qa')
    fire(input, xml, 'placeholder="输入答案"', 'input', { value: key === 'pass' ? '合成输入' + id : '错' })
    assert.equal(p.data.pvVerdict.show, false)
    fire(input, xml, 'placeholder="输入答案"', 'confirm')
    assert.match(template, /<cy-play-verdict [^>]*show="{{ pvVerdict.show }}"[^>]*text="{{ pvVerdict.text }}" images="{{ pvVerdict.images }}"/)
    assert.deepEqual(p.data.pvVerdict, { show: true, kind: key === 'pass' ? 'win' : 'fail', text: reply, images })
    fire(p, template, 'aria-label="退出试玩"')
    if (id === 202) {
      p.onToggleCoupon(event({}, true))
      const picker = mount(t, selector)
      picker.triggerEvent = (name, detail) => {
        if (name === 'change') p.onRewardCouponChange({ detail })
      }
      picker.openSelector()
      const list = requests.shift()
      assert.equal(list.url, '/api/coupon/mypublishlist')
      list.success({ code: 200, data: [{ id: 8, name: '合成券', couponType: 1 }] })
      list.complete()
      picker.chooseCoupon(event({ item: picker.data.visibleCoupons[0] }))
      assert.equal(p.data.selectedCouponName, '合成券')
    }
    if (id === 203) {
      p.onToggleMedal(event({}, true))
      app.chooseImage = done => done(['media-asset:9'])
      p.uploadMedal()
      p.onMedalNameInput(event({}, '合成章'))
      p.onMedalStyle(event({}, 1))
    }
    const row = roundTrip(t, p, id)
    assert.equal(preview(t, row).title, '合成问题' + id)
    const { qa, outcomeRules } = JSON.parse(row.advancedConfigJson)
    assert.deepEqual(outcomeRules[key], { reply, images })
    const player = mount(t, play)
    const node = player.normNode({ nodeId: id, couponId: row.couponId, medalImg: row.medalImg,
      medalName: row.medalName, medalStyle: row.medalStyle }, 0, 1)
    assert.equal(node.couponId, id === 202 ? 8 : 0)
    if (id === 203) assert.deepEqual([node.medalImg, node.medalName, node.medalStyle], ['media-asset:9', '合成章', 'enamel'])
    const receive = session(t, player, node)
    const view = { config: { outcomeRulesVersion: outcomeRules.version }, playKit: { qa: { mode: qa.mode, title: qa.title } } }
    receive({ ...view, version: 1 })
    assert.equal(player.data.r5Verdict.show, false)
    receive({ ...view, version: 2, outcomeFeedback: { outcome: key.toUpperCase(), ...outcomeRules[key] } })
    const result = player.data.r5Verdict
    assert.deepEqual([result.show, result.kind, result.text, result.images], [true, id === 204 ? 'fail' : 'win', reply, images])
  })
}

test('F206 在已读过的模板库里自己建一个，保存并绑定，下一站再选回同一份草稿', t => {
  const editor = mount(t, fabu)
  const insert = () => {
    editor.insertStoryNodeAt(event({ kind: 'game', index: editor.data.formData.chapters[0].blocks.length }))
    fire(editor, topicXml, 'title="玩法模板"', 'press')
  }
  Object.assign(editor.data.formData, { productType: 1, name: '合成主题', chapters: [{
    id: 1, _localId: 'c1', name: '合成章', nodes: [], blocks: [{ key: 'p1', type: 'text', content: '甲' }],
  }] })
  editor.openStoryEditor(event({ index: 0 }))
  insert()
  request('list').success({ code: 200, data: { rows: [], total: 0 } })
  request('my-list').success({ code: 200, data: { rows: [], total: 0 } })
  let channel
  const navigate = t.mock.method(wx, 'navigateTo', options => {
    assert.match(options.url, /^\/pages\/publish\/temp\/index\?from=fabu/)
    channel = { emit: (name, detail) => options.events[name](structuredClone(detail)) }
    options.complete()
  })
  fire(editor, topicXml, 'aria-label="自己建一个"')
  navigate.mock.restore()
  const p = author(t, 'qaText', '合成玩法')
  p.data.from = 'fabu'
  p.getOpenerEventChannel = () => channel
  fields(p, { title: '合成问题', answerText: '乙' })
  fire(p, template, 'bindtap="publishGame"')
  const write = request('draft')
  const row = { ...JSON.parse(write.data), id: 601, draftStatus: 0, canEdit: true }
  assert.equal(row.status, 0)
  write.success({ code: 200, data: { id: row.id } })
  request('author-myinfo').success({ code: 200, data: structuredClone(row) })
  assert.equal(p.data.creationSuccess.show, true)
  p.onUnload()
  const nodes = () => editor.data.formData.chapters[0].nodes
  assert.equal(Number(nodes()[0].templateId), row.id)
  insert()
  request('my-list').success({ code: 200, data: { rows: [structuredClone(row)], total: 1 } })
  const [item] = editor.data.tempList
  assert.equal(item._draft, true)
  fire(editor, topicXml, 'data-source="mine"', 'tap', {}, { item })
  fire(editor, topicXml, 'bindtap="confirmTemp"')
  assert.deepEqual(nodes().map(n => Number(n.templateId)), [row.id, row.id])
  assert.equal(preview(t, row).title, '合成问题')
})

test('F207 试玩当前玩法跟随本次配置，传感器模拟标识不漏、不串到下一次', t => {
  const p = author(t, 'compass', '合成方向')
  fields(p, { bearing: 0, tolerance: 12, holdSeconds: 4, hint: '甲' })
  fire(p, template, 'bindtap="tryCurrentGame"')
  assert.equal(p.data.pvKit.type, 'compass')
  assert.equal(p.data.pvSimulated, true)
  assert.ok(p.data.pvSimTop > 0)
  assert.match(template, /class="cg-pv-sim cg-pv-sim--float" wx:if="[^"]*pvSimulated[^"]*" style="top:{{pvSimTop}}px"/)
  fire(p, template, 'aria-label="退出试玩"')
  pick(p, 'countdown')
  fields(p, { seconds: 45, doneText: '乙' })
  fire(p, template, 'bindtap="tryCurrentGame"')
  assert.equal(p.data.pvKit.type, 'countdown')
  assert.equal(p.data.pvSimulated, false)
})

test('F206 修改原模板，重选时读取新内容，取消编辑时复用原列表', t => {
  const editor = mount(t, fabu)
  const row = { id: 609, draftStatus: 0, status: 0, title: '甲', advancedConfigJson: '{}' }
  editor.data.nodesForm = { _localId: 'n1', name: '甲', templateId: row.id, templateInfo: row, showTemplate: true }
  const openList = () => fire(editor, topicXml, 'title="玩法模板"', 'press')
  openList()
  request('list').success({ code: 200, data: { rows: [], total: 0 } })
  request('my-list').success({ code: 200, data: { rows: [row], total: 1 } })
  let edit
  t.mock.method(wx, 'navigateTo', options => { edit = options; options.complete() })
  const change = () => {
    fire(editor, topicXml, 'bindtap="confirmTemp"')
    fire(editor, topicXml, 'aria-label="修改原模板"')
  }
  change()
  openList()
  assert.equal(requests.length, 0)
  change()
  const next = { ...row, title: '乙' }
  edit.events?.templateCreated(next)
  openList()
  request('my-list').success({ code: 200, data: { rows: [next], total: 1 } })
  assert.equal(editor.data.tempList[0].title, next.title)
})

const partial = name => require('node:fs').readFileSync(require.resolve('../../pages/publish/fabu/' + name + '.wxml'), 'utf8')
const voiceXml = partial('corridor-rows')
const castXml = partial('cast-sheet')

function newStory(t) {
  const p = mount(t, fabu)
  Object.assign(p.data.formData, { productType: 1, name: '合成主题', chapters: [] })
  fire(p, topicXml, 'aria-label="添加章节"')
  assert.equal(p.data.storyEditor.show, true)
  fire(p, topicXml, 'bindinput="onStoryChapterNameInput"', 'input', { value: '合成章' })
  return p
}

test('create2 从新章齿轮加六人，沿途语音改站后预览、完成和重开都不沿用旧站坐标', t => {
  const p = newStory(t)
  const gear = () => fire(p, topicXml, 'aria-label="章节设置"', 'tap', {}, p.data)
  // 模拟存过草稿拿到站号，第二站无图无坐标，第三站只回了一个坐标。
  const c = p.data.formData.chapters[0]
  c.id = 1
  c.nodes = [{ latitude: 1, longitude: 2 }, {}, { latitude: 3 }].map((props, i) =>
    ({ ...props, id: i+1, _localId: 'n'+i, name: '站'+i }))
  c.blocks = c.nodes.map((node,i) => ({ type: 'node', key: 'b'+i, nodeKey: node._localId }))
  gear()
  assert.equal(p.data.popChapter, true)
  fire(p, topicXml, 'accessibility-label="本章角色"', 'change', { value: true })
  for (let i = 0; i < 6; ++i) {
    fire(p, topicXml, 'bindtap="addChapterCast"')
    fire(p, castXml, 'class="cast-name"', 'input', { value: '角色'+i })
    fire(p, castXml, 'aria-label="完成编辑角色"')
    assert.equal(p.data.chapterCast.length, i+1, p.data.castEdit.errMsg)
  }
  assert.match(topicXml, /!chapterCast\[5\][^>]+bindtap="addChapterCast"/)
  fire(p, topicXml, 'bindtap="addChapterCast"')
  assert.equal(p.data.castEdit.show, false)
  assert.equal(p.data.chapterForm.castIds.length, 6)
  fire(p, topicXml, 'accessibility-label="本章沿途语音"', 'change', { value: true })
  const edit = (selector, type, value) => fire(p, voiceXml, selector, type, { value }, { item: p.data.corridorView.rows[0] })
  edit('aria-label="台词"', 'input', '合成台词')
  edit('bind:change="onCorridorSpeaker"', 'change', 6)
  let preview
  stack = [p, { route: 'pages/play/index', data: { isPreview: true }, applyPreviewData(d) { preview = d } }]
  for (const i of [1, 0, 2]) {
    edit('bind:change="onCorridorStation"', 'change', i)
    fire(p, topicXml, 'bindtap="previewStoryChapter"')
    const [beat] = preview.chapters[0].corridorBeats
    assert.equal(beat.nodeId, i+1)
    assert.equal(beat.castId, p.data.chapterForm.castIds[5])
    assert.deepEqual([beat.lat, beat.lng], i === 0 ? [1,2] : [undefined,undefined])
  }
  fire(p, topicXml, 'accessibility-label="完成章节设置"')
  const saved = JSON.parse(p.data.formData.journeyStory).corridorBeats[0]
  assert.equal(saved.nodeId, 3)
  assert.ok(!('lat' in saved) && !('lng' in saved))
  gear()
  const [row] = p.data.corridorView.rows
  assert.deepEqual([row.station, row.speaker, row.text], ['站2', '角色5', '合成台词'])
})

function stationStory(t) {
  const p = newStory(t)
  const c = p.data.formData.chapters[0]
  c.nodes = [0,1].map(i => ({ id: i+1, _localId: 'n'+i, name: '站'+i, templateId: 601, hookText: '引导'+i, nodeTime: 30+i }))
  const node = i => ({ type: 'node', key: 'b'+i, nodeKey: 'n'+i })
  const line = i => ({ type: 'text', style: 'ol', key: 'p'+i, content: '段'+i })
  c.blocks = [node(0), line(0), line(1), node(1)]
  return p
}

test('create2 修改同一模板后旧详情迟到，不得把新题面和预览改回原样', t => {
  const p = stationStory(t)
  fire(p, topicXml, 'bindtap="editStoryNode"', 'tap', {}, { block: p.data.formData.chapters[0].blocks[0] })
  const old = request('author-myinfo')
  let editor
  t.mock.method(wx, 'navigateTo', options => { editor = options; options.complete() })
  fire(p, topicXml, 'aria-label="修改原模板"')
  const row = { id: 601, title: '修改后', advancedConfigJson: '{}' }
  editor.events.templateCreated(row)
  p.onShow()
  request('author-myinfo').success({ code: 200, data: row })
  old.success({ code: 200, data: { ...row, title: '修改前' } })
  assert.equal(p.data.nodesForm.templateInfo.title, row.title)
  fire(p, topicXml, 'aria-label="完成节点编辑"')
  fire(p, topicXml, 'bindtap="previewStoryChapter"')
  let preview
  editor.success({ eventChannel: { emit(name,data) { preview = data } } })
  assert.deepEqual(preview.nodes.map(n => n.gameTitle), [row.title,row.title])
})

test('create2 长按换序、删站再撤销，恢复设置和正文序号', t => {
  const p = stationStory(t)
  const chapter = () => p.data.formData.chapters[0]
  const block = chapter().blocks[0]
  const sd = require('../../pages/publish/utils/wxs/story-drag.wxs')
  assert.match(topicXml, /bindlongpress="onStoryDragArm".*sd.start.*sd.move.*sd.end/)
  const state = {}
  const blocks = chapter().blocks.map(() => ({ setStyle() {} }))
  const owner = {
    getState: () => state, selectComponent: () => ({ getDataset: () => ({ geo: p.data.storyDrag.geo }) }),
    selectAllComponents: () => blocks, callMethod: (name,arg) => p[name](arg),
  }
  wx.createSelectorQuery = () => ({
    selectAll() { return this }, select() { return this }, boundingClientRect() { return this }, scrollOffset() { return this },
    exec(fn) { fn([blocks.map((b,i) => ({ top: 100+i*80, height: 80 })), { top: 0, bottom: 640 }, { scrollTop: 0 }]) },
  })
  t.after(() => { delete wx.createSelectorQuery })
  const touch = clientY => ({ touches: [{clientY}] })
  sd.start(touch(140), owner)
  fire(p, topicXml, 'bindlongpress="onStoryDragArm"', 'longpress', { y: 140 }, { block, blockIndex: 0 })
  sd.move(touch(250), owner)
  sd.end({}, owner)
  assert.deepEqual(chapter().blocks.map(b => b.key), ['p0','b0','p1','b1'])
  assert.deepEqual(p.data.storyListNo, [1,0,1,0])
  assert.equal(p.data.storyEditor.selectedBlockKey, block.key)
  fire(p, topicXml, 'catchtap="removeStoryNode"', 'tap', {}, { block })
  assert.equal(p.data.pendingUndo.show, true)
  assert.deepEqual(chapter().nodes.map(n=>n.id), [2])
  fire(p, topicXml, 'bindtap="undoPendingRemoval"')
  assert.deepEqual(chapter().nodes.map(n => [n.id,n.templateId,n.hookText,n.nodeTime]), [[1,601,'引导0',30],[2,601,'引导1',31]])
  assert.deepEqual(chapter().blocks.map(b => b.key), ['p0','b0','p1','b1'])
  assert.match(topicXml, /{{storyListNo\[blockIndex\]}}/)
  assert.deepEqual(p.data.storyListNo, [1,0,1,0])
})

test('create2 新主题从故事流完成后云端保存失败，退出再进恢复未确认的两段正文', t => {
  wx.showLoading = wx.hideLoading = () => {}
  t.after(() => { delete wx.showLoading; delete wx.hideLoading })
  const p = mount(t, fabu)
  p._bootstrapNewLocalDraft({ newDraft: 1 })
  Object.assign(p.data.formData, { productType: 1, chapters: [], imgUrl: 'media-asset:31' })
  fire(p, topicXml, 'bindinput="onNameChange"', 'input', { value: '合成主题' })
  fire(p, topicXml, 'aria-label="添加章节"')
  fire(p, topicXml, 'bindinput="onStoryChapterNameInput"', 'input', { value: '合成章' })
  fire(p, topicXml, 'catchtap="onStoryAdd"', 'tap', {}, { item: p.data.storyTools.find(item => item.kind === 'text') })
  const [block] = p.data.formData.chapters[0].blocks
  fire(p, topicXml, 'bindinput="onStoryTextInput"', 'input', { value: '甲段\n乙段', cursor: 5 }, { block, blockIndex: 0 })
  fire(p, topicXml, 'accessibility-label="完成故事流编辑"')
  assert.equal(p.data.storyEditor.show, false)
  assert.deepEqual(p.data.formData.chapters[0].blocks.map(b => b.content), ['甲段', '乙段'])
  fire(p, topicXml, 'bindtap="saveServerDraft"')
  const write = requests.shift()
  assert.equal(write?.url, '/api/topic/v2/create')
  const posted = JSON.parse(write.data)
  assert.equal(posted.saveDraft, 1)
  write.fail({ errMsg: 'request:fail timeout' })
  const uuid = p.data.draftUuid
  p.onUnload()
  const next = mount(t, fabu)
  assert.equal(next._bootstrapNewLocalDraft({ draftUuid: uuid }), true)
  assert.equal(next.data.formData.name, '合成主题')
  const [chapter] = next.data.formData.chapters
  assert.equal(chapter.name, '合成章')
  assert.deepEqual(chapter.blocks.map(b => b.content), ['甲段', '乙段'])
  fire(next, topicXml, 'bindtap="saveServerDraft"')
  const retry = requests.shift()
  assert.equal(retry.url, write.url)
  assert.deepEqual(JSON.parse(retry.data), posted)
  retry.fail({ errMsg: 'request:fail timeout' })
  next.onUnload()
})

test('create2 F206 从本人模板改题后丢回包，重试同一笔并重新打开核对', t => {
  const p = author(t, 'qaText', '合成模板')
  fields(p, { title: '甲题', answerText: '甲' })
  const original = roundTrip(t, p, 700)
  const reopen = row => {
    const editor = mount(t, temp)
    editor._templateId = row.id
    editor.data.isMyScope = true
    editor.getData()
    request('author-myinfo').success({ code: 200, data: { ...structuredClone(row), canEdit: true, sysCategoryList: [category] } })
    return editor
  }
  const edit = reopen(original)
  for (const [key, value] of Object.entries({ title: '乙题', answerText: '乙' })) {
    fire(edit, template, 'value="{{advanced.qa.' + key + '}}"', 'input', { value })
  }
  fire(edit, template, 'bindtap="saveDraft"')
  const write = request('draft')
  const changed = JSON.parse(write.data)
  assert.equal(changed.id, original.id)
  write.fail({ errMsg: 'request:fail timeout' })
  assert.ok(edit.data.submitError)
  assert.equal(edit.data.submitting, false)
  assert.equal(edit.data.advanced.qa.answerText, '乙')
  fire(edit, template, 'bind:action="retrySubmit"', 'action')
  const receipt = requests.shift()
  assert.equal(receipt.url, '/api/author-write/receipt')
  assert.deepEqual(receipt.data, { operation: 'TEMPLATE_DRAFT', requestId: changed.requestId })
  receipt.success({ code: 200, data: { ...receipt.data, state: 'UNKNOWN' } })
  const retry = request('draft')
  assert.deepEqual(JSON.parse(retry.data), changed)
  retry.success({ code: 200, data: { id: changed.id } })
  assert.equal(edit.data.submitError, '')
  edit.onUnload()
  const next = reopen(changed)
  assert.equal(next.data.advanced.qa.answerText, '乙')
  fire(next, template, 'bindtap="tryCurrentGame"')
  assert.equal(next.data.pvKit.title, '乙题')
  assert.equal(JSON.parse(original.advancedConfigJson).qa.answerText, '甲')
})

const trial = require('../../pages/publish/temp/preview-verdict')
const playXml = read('play')
const stage = require('node:fs').readFileSync(require.resolve('../../pages/play/play-stage.wxml'), 'utf8')
const playkitXml = read('playkit/components/playkit')

// 用存回的合成配置生成两次独立作答。检查真正发出的动作、参数；判定回包由传输夹具提供。
function attempts(c) {
  const both = fn => [false, true].map(fn)
  if (c.qa?.mode === 'PICK') return both(ok => ({ optionId: c.qa.options.find(o => o.correct === ok).id }))
  if (c.qa) return [{ input: '错' }, { input: c.qa.answerText }]
  if (c.hangman) return [{ input: Array.from(c.hangman.answer).reverse().join('') }, { input: c.hangman.answer }]
  if (c.sort) return both(ok => ({ order: ok ? c.sort.answerOrder : c.sort.answerOrder.slice().reverse() }))
  if (c.match) return both(ok => ({ pairs: c.match.pairs.map(([left, right], i, a) => [left, ok ? right : a[1 - i][1]]) }))
  if (c.classify) return both(ok => ({ placement: Object.fromEntries(c.classify.items.map(({ id }, i) =>
    [id, ok ? c.classify.answer[id] : c.classify.bins[1 - i].id])) }))
  if (c.branch) return c.branch.steps[0].options.map(o => ({ optionId: o.id }))
  if (c.estimate) return [{ guess: c.estimate.min }, { guess: c.estimate.answer }]
  if (c.hiddenObject) {
    const { x, y } = c.hiddenObject.hotspots[0]
    return [{ x: 0, y: 0 }, { x: x * 100, y: y * 100 }]
  }
  if (c.mixer) return both(ok => {
    const trackId = c.mixer.tracks.find(r => (r.id === c.mixer.answer) === ok).id
    return { trackId, unmuted: [trackId] }
  })
  if (c.barter) return both(ok => ({ order: [c.barter.offers[ok ? 0 : 1].id] }))
  if (c.testimony) return both(ok => ({ statementId: c.testimony.accept[0].statement, evidenceId: c.testimony.evidence[ok ? 0 : 1].id }))
  const seq = c.streetSeq.variants[0].answer
  return [{ seq: seq.map(() => seq[0]) }, { seq }]
}

// 单独从存档取公开字段。估数的题干在作者存档叫 title，玩家回包叫 question。
// 选项顺序使用本组合成局的排列，正式开局由服务端决定。
function opening(segment, c) {
  const visible = ({ id, label, img, alt }) => ({ id, label, img, alt })
  switch (segment) {
    case 'qa': return { title: c.title, mode: c.mode, options: c.options.map(visible) }
    case 'hangman': return { title: c.prompt, slots: Array.from(c.answer, () => ({ kind: 'BLANK' })), inputMode: c.inputMode, pool: c.pool }
    case 'branch': {
      const { id, body, options } = c.steps[0]
      return { currentStep: { id, body, options: options.map(visible) } }
    }
    case 'sort': return { prompt: c.prompt, hasWord: !!c.word, items: [c.items[1], c.items[2], c.items[0]] }
    case 'match': return { prompt: c.prompt, left: c.left, right: c.right.slice().reverse() }
    case 'classify': return { prompt: c.prompt, bins: c.bins, items: c.items }
    case 'estimate': return { question: c.title, unit: c.unit, min: c.min, max: c.max }
    case 'hiddenObject': return { title: c.title, hint: c.hint, imageUrl: c.imageUrl, targets: c.hotspots.map(visible), total: c.hotspots.length, maxTries: c.maxTries }
    case 'mixer': return { title: c.title, tracks: c.tracks, captionBefore: c.captionBefore, captionAfter: c.captionAfter }
    case 'barter': return { title: c.title, items: c.items, offers: c.offers, goals: c.goals.map(visible), start: c.start }
    case 'testimony': return { speaker: c.speaker, evidence: c.evidence, statements: c.statements.filter(s => !s.hidden).map(({ id, text }) => ({ id, text })) }
    case 'streetSeq': return { prompt: c.prompt, mode: c.mode, icons: c.icons, length: c.variants[0].answer.length, pictogram: c.variants[0].pictogram }
    default: assert.fail(segment)
  }
}

const games = ['choice', 'image', 'spell', 'order', 'match', 'sorting', 'story', 'C01', 'C02', 'C03', 'C04', 'C05', 'C06', 'C07', 'C08']
for (const [i, id] of games.entries()) {
  test('create2 F205/F206/F207 存读后玩家提交两种选择 ' + id, async t => {
    const [, key, inputs, expected, edit] = cases.find(c => c[0] === id)
    const p = author(t, key, '合成' + id)
    fields(p, inputs)
    edit?.(p)
    if (key === 'qaText') {
      for (const key of ['pass', 'fail']) {
        const update = (selector, type, value) => fire(p, template, selector, type, { value },
          { fb: p.data.r5Editor.fbRows.find(r => r.key === key) })
        update('bindchange="toggleOutcomeFeedback"', 'change', true)
        update('aria-label="{{fb.label}}的文字"', 'input', '初稿')
        update('aria-expanded="{{open}}"', 'tap')
        update('aria-label="{{fb.label}}的文字"', 'input', '合成' + key)
        const card = () => p.data.r5Editor.fbRows.find(r => r.key === p.data.fbPreview).preview
        assert.deepEqual(card(), { text: '合成' + key, images: [] })
        app.chooseImage = done => done([key === 'pass' ? 'media-asset:51' : 'media-asset:52'])
        update('aria-label="添加{{fb.label}}配图"', 'tap')
        assert.equal(card().images.length, 1)
      }
    }
    const row = roundTrip(t, p, 800 + i)
    const kit = preview(t, row)
    checkFields(kit, expected, id)
    const cfg = JSON.parse(row.advancedConfigJson)
    const answers = attempts(Object.fromEntries(Object.entries(cfg).filter(([, s]) => s?.enabled)))
    assert.notDeepEqual(answers[0], answers[1])
    for (const [n, detail] of answers.entries()) {
      const player = mount(t, play)
      const node = player.normNode({ nodeId: 1, templateId: row.id }, 0, 1)
      const g = mount(t, game)
      const choice = kit.type === 'branch'
      const segment = ({ hidden: 'hiddenObject', streetseq: 'streetSeq' })[kit.type] || kit.type
      const publicKit = opening(segment, cfg[segment])
      const state = { playKit: { [segment]: publicKit }, sessionId: 41 + n, nodeId: node.nodeId, version: 1, status: 'RUNNING', config: choice ? {} : { outcomeRulesVersion: 1 } }
      player.setData({ isPreview: false, reducedMotion: true, advancedPlay: { show: true, node } })
      player.selectComponent = sel => sel === '#advancedGame' ? g : null
      g.setData({ show: true, node, state })
      g.triggerEvent = (type, data) => fire(player, playXml, 'id="advancedGame"', type, data)
      const dispatch = mount(t, dispatcher)
      g.hydrate(structuredClone(state))
      checkFields(player.data.playKit.kit, expected, id)
      dispatch.triggerEvent = (type, data) => choice
        ? fire(player, stage, 'bind:kitaction="onPlayKitAction"', type, data)
        : fire(player, playXml, 'id="playKit"', type, data)
      function submit(detail) {
        dispatch.data.kit = player.data.playKit.kit
        fire(dispatch, playkitXml, '<cy-playkit-' + kit.type + ' ', choice ? 'choose' : 'submit', detail)
        assert.equal(requests.length, 1, g.data.error)
        const r = requests.shift()
        assert.equal(r.url, '/api/play/advanced/action')
        const cmd = JSON.parse(r.data)
        assert.equal(cmd.sessionId, state.sessionId)
        const special = { streetseq: 'STREET_SEQ', hidden: 'HIDDEN_OBJECT' }
        assert.equal(cmd.action, choice ? 'CHOOSE' : 'SUBMIT_' + (special[kit.type] || kit.type.toUpperCase()))
        assert.deepEqual(cmd.payload, kit.type === 'estimate' ? { value: detail.guess }
          : kit.type === 'hidden' ? { x: detail.x / 100, y: detail.y / 100 } : detail)
        assert.equal(player.data.r5Verdict.show, false)
        return r
      }
      const data = structuredClone(state)
      let r
      if (kit.type === 'hidden') {
        const map = data.playKit.hiddenObject
        const spots = cfg.hiddenObject.hotspots
        const taps = n ? spots.map(s => ({ x: s.x * 100, y: s.y * 100 })) : Array(map.maxTries).fill(detail)
        map.foundIds = []
        for (const [index, tap] of taps.entries()) {
          const hit = trial.hiddenHit(cfg, player.data.playKit.kit, tap)
          assert.equal(hit, n ? spots[index].id : '')
          r = submit(tap)
          if (hit) map.foundIds.push(hit)
          else map.missCount = index + 1
          if (index === taps.length - 1) break
          data.version++
          r.success({ code: 200, data: structuredClone(data) })
          await new Promise(resolve => setImmediate(resolve))
          const current = player.data.playKit.kit
          assert.equal(n ? current.targets.filter(t => t.found).length : current.used, index + 1)
        }
        map.exhausted = !n
      } else {
        r = submit(detail)
      }
      const outcome = n ? 'PASS' : 'FAIL'
      const answer = kit.type === 'qa' ? { ...detail, mode: kit.mode } : detail
      const kind = n ? 'win' : 'fail'
      if (['qa', 'hangman', 'sort', 'match', 'classify'].includes(kit.type)) {
        assert.equal(trial.judge(cfg, kit, 'submit', answer), kind)
      }
      const feedback = trial.feedback(cfg, kind, answer, kit.type)
      const reply = feedback.text || '合成反馈' + n
      if (key === 'qaText') assert.equal(reply, '合成' + outcome.toLowerCase())
      data.version++
      data.outcomeFeedback = { outcome, reply, images: feedback.images }
      if (choice) {
        const step = cfg.branch.steps.find(s => s.id === cfg.branch.steps[0].options[n].nextStepId)
        data.playKit = { branch: { currentStep: { id: step.id, body: step.body, terminal: true } } }
        delete data.outcomeFeedback
      }
      r.success({ code: 200, data })
      await new Promise(resolve => setImmediate(resolve))
      assert.equal(g.data.state.version, data.version)
      if (choice) {
        assert.equal(player.data.playKit.kit.body, '合成结尾' + ['甲', '乙'][n])
        continue
      }
      const result = player.data.r5Verdict
      assert.deepEqual([result.show, result.text, result.kind], [true, reply, kind])
      if (key === 'qaText') assert.deepEqual(result.images, feedback.images)
    }
  })
}

test('create2 排除的旧主题仍能从故事节点回读模板，不加入新请求队列', t => {
  const p = stationStory(t)
  p.data.editingTopicId = 9920001
  fire(p, topicXml, 'accessibility-label="完成故事流编辑"')
  fire(p, topicXml, 'catchtap="openStoryEditor"', 'tap', {}, { chapterIndex: 0 })
  assert.equal(p.data.storyCarol, true)
  fire(p, topicXml, 'bindtap="editStoryNode"', 'tap', {}, { block: p.data.formData.chapters[0].blocks[0] })
  request('author-myinfo').success({ code: 200, data: { id: 601, title: '合成标题', advancedConfigJson: '{}' } })
  assert.equal(p.data.nodesForm.templateInfo.title, '合成标题')
  assert.equal(p._templateReads, undefined)
})

test('review2 两章分别设置封面、角色、沿途语音与完成要求，重开后按相反顺序进入玩家预览', t => {
  const p = mount(t, fabu)
  p._bootstrapNewLocalDraft({ newDraft: 1 })
  Object.assign(p.data.formData, { productType: 1, chapters: [] })
  const tap = (vm, tag, scope = vm.data) => fire(vm, topicXml, tag, 'tap', {}, scope)
  const edit = (vm, i) => tap(vm, 'class="slopes-chapter-hd"', { chapterIndex: i })
  const gear = vm => tap(vm, 'aria-label="章节设置"')
  const confirm = vm => tap(vm, 'accessibility-label="完成章节设置"')
  const finish = vm => tap(vm, 'accessibility-label="完成故事流编辑"')
  fire(p, topicXml, 'bindinput="onNameChange"', 'input', { value: '合成主题' })
  for (const i of [0, 1]) {
    tap(p, 'aria-label="添加章节"')
    fire(p, topicXml, 'bindinput="onStoryChapterNameInput"', 'input', { value: '章' + i })
    app.chooseImage = done => done(['media-asset:' + (41 + i)])
    tap(p, 'bindtap="pickStoryCover"')
    assert.equal(p.data.storyCover, 'media-asset:' + (41 + i))
    const c = p.data.formData.chapters[i]
    c.nodes = [1, 2, 3].map(j => ({ _localId: 'n'+i+j, name: '站'+i+j, validationMethod: 1 }))
    c.blocks = c.nodes.map(node => ({ type: 'node', key: 'b'+node._localId, nodeKey: node._localId }))
    finish(p)
  }
  // 语音只能挂已保存的站。按详情回包形状给两章各返回三个站号。
  function reopen(saved, first) {
    const { chapters, ...topic } = JSON.parse(JSON.stringify(saved))
    const vm = mount(t, fabu)
    const list = chapters.map(({ nodes, ...c }, i) => {
      if (first) nodes = nodes.map((n, j) => ({ ...n, id: i * 10 + j + 1, latitude: i + 1, longitude: j + 1 }))
      return { ...c, id: i + 1, cmsTopicNodeList: nodes }
    })
    assert.equal(vm.applyEditingTopic({ topic, journeyStory: topic.journeyStory, themeRuntimeConfig: topic.themeRuntimeConfig, chapters: list }), true)
    return vm
  }
  const editor = reopen(p._buildSubmitPayload({ draft: true }), true)
  wx.chooseMessageFile = o => o.success({ tempFiles: [{ path: 'voice.mp3', size: 16 }] })
  t.after(() => { delete wx.chooseMessageFile; delete app.getUploadClient })
  for (const i of [0, 1]) {
    edit(editor, i)
    assert.equal(editor.data.storyEditor.chapterIndex, i)
    gear(editor)
    const change = (label, value) => fire(editor, topicXml, 'accessibility-label="' + label + '"', 'change', { value })
    change('本章角色', true)
    tap(editor, 'bindtap="addChapterCast"')
    fire(editor, castXml, 'class="cast-name"', 'input', { value: '人物' + i })
    fire(editor, castXml, 'aria-label="完成编辑角色"')
    change('本章沿途语音', true)
    const item = editor.data.corridorView.rows.find(r => r.mine)
    assert.ok(item)
    fire(editor, voiceXml, 'aria-label="台词"', 'input', { value: '语音' + i }, { item })
    fire(editor, voiceXml, 'bind:change="onCorridorSpeaker"', 'change', { value: i + 1 }, { item })
    app.getUploadClient = () => ({
      uploadOne(file, options) {
        assert.equal(file, 'voice.mp3')
        options.onDone({ ok: true, data: { assetId: 61 + i } })
      }
    })
    fire(editor, voiceXml, 'aria-label="上传录音"', 'tap', {}, { item })
    change('全部完成', false)
    fire(editor, topicXml, 'bindinput="onChapterQuantity"', 'input', { value: String(i + 1) })
    confirm(editor)
    assert.equal(editor.data.popChapter, false)
    finish(editor)
  }
  const saved = editor._buildSubmitPayload({ draft: true })
  const next = reopen(saved, false)
  for (const i of [1, 0]) {
    edit(next, i)
    gear(next)
    const row = next.data.corridorView.rows.find(r => r.mine)
    assert.deepEqual([row?.speaker, row?.text], ['人物' + i, '语音' + i])
    assert.equal(row.hasAudio, true)
    assert.equal(next.data.storyCover, 'media-asset:' + (41 + i))
    assert.equal(next.data.runtimeChapterRules.completionType, 'ANY_N')
    assert.equal(Number(next.data.runtimeChapterRules.quantity), i + 1)
    const player = mount(t, play)
    player.route = 'pages/play/index'
    player.setData({ reducedMotion: true })
    if (i) {
      player.setData({ isPreview: true })
      stack = [next, player]
      tap(next, 'bindtap="previewStoryChapter"')
    } else {
      // 页面没进栈，先收到章节，再由页面订阅微信缓存的消息。
      const channel = new Map()
      stack = [next]
      t.mock.method(wx, 'navigateTo', opts => {
        opts.success({ eventChannel: { emit: (key, data) => channel.set(key, structuredClone(data)) } })
        opts.complete()
      })
      tap(next, 'bindtap="previewStoryChapter"')
      assert.ok(channel.has('storyChapter'))
      stack.push(player)
      player.getOpenerEventChannel = () => ({
        once(key, receive) { if (channel.has(key)) receive(channel.get(key)) }
      })
      player.onLoad({ preview: '1' })
    }
    assert.equal(player.data.chapter.name, '章' + i)
    assert.equal(player.data.chapterCards[0].cover, saved.chapters[i].imgArr)
    const [beat] = player.data.chapter.corridorBeats
    assert.equal(beat.text, row.text)
    assert.equal(beat.audioUrl, 'media-asset:' + (61 + i))
    assert.equal(beat.castId, next._corridor[row.i].castId)
    assert.ok(player.data.cast.cards.some(card => card.id === beat.castId), '预览缺本章角色')
    assert.equal(beat.nodeId, saved.chapters[i].nodes[0].id)
    assert.equal(player.data.chapter.corridorBeats.length, 1)
    player.setData({ themeBgmOn: false })
    player._onWalkingLocation({ latitude: i + 1, longitude: 1, accuracy: 1 })
    const cue = player.data.corridorCue
    assert.deepEqual([cue.show, cue.speaker, cue.text], [true, row.speaker, row.text])
    confirm(next)
    finish(next)
  }
})

test('review2 预览未收到章节就关闭，撤掉本次导航的接收函数', t => {
  const player = mount(t, play)
  const pending = new Map()
  player.getOpenerEventChannel = () => ({
    once(key, fn) { pending.set(key, fn) },
    off(key, fn) { if (pending.get(key) === fn) pending.delete(key) }
  })
  player.onLoad({ preview: '1' })
  assert.ok(pending.has('storyChapter'))
  player.onUnload()
  player._disposed = true
  assert.equal(pending.size, 0)
})

test('沿途语音在预览、草稿、发布和重开时区分明确的真假与旧数据缺省', t => {
  const p = newStory(t)
  const chapter = p.data.formData.chapters[0]
  chapter.id = 1
  chapter.nodes = [{ id: 1, _localId: 'n1', name: '站', latitude: 1, longitude: 2 }]
  chapter.blocks = [{ type: 'node', key: 'b1', nodeKey: 'n1' }]
  const flags = [{ aiVoice: true, once: false }, { aiVoice: false, once: true }, {}]
  const beats = flags.map((pair, i) => ({
    ...pair, id: 'b' + i, nodeId: 1, text: String(i), audioUrl: 'media-asset:' + (i + 1)
  }))
  p.data.formData.journeyStory = JSON.stringify({ schemaVersion: 1, corridorBeats: beats })
  const gear = () => fire(p, topicXml, 'aria-label="章节设置"', 'tap', {}, p.data)
  const check = rows => assert.deepEqual(rows.map(b => Object.fromEntries(
    Object.entries(b).filter(([key]) => key === 'aiVoice' || key === 'once')
  )), flags)
  gear()
  let preview
  stack = [p, { route: 'pages/play/index', data: { isPreview: true }, applyPreviewData(d) { preview = d } }]
  fire(p, topicXml, 'bindtap="previewStoryChapter"')
  check(preview.chapters[0].corridorBeats)
  fire(p, topicXml, 'accessibility-label="完成章节设置"')
  for (const draft of [true, false]) {
    const payload = p._buildSubmitPayload({ draft })
    check(JSON.parse(payload.journeyStory).corridorBeats)
    p.data.formData.journeyStory = payload.journeyStory
  }
  gear()
  assert.deepEqual(p.data.corridorView.rows.map(row => row.ai), [true, false, false])
  check(p._corridor)
})

require('../helpers/creator-roundtrip-k6')({
  play, playkitXml, mount, fire, fabu, app, topicXml, partial, requests, castXml, voiceXml, cases,
  author, fields, roundTrip, games, opening, checkFields, game, playXml, kindOf,
})
