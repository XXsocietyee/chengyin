// r17-L03(路线图 #3 / c6-C2):故事流渲染不变量 flow_dead_end。
// 章在未完成的站截断时,流末必须有下一步:这一站的站卡,或者能点、点了有去处的章末「轻点 · 去下一站」。
// 12-21 圣诞颂歌事故(西安 / 上海第 2 章)就是两样都没有:正文画到截断处,下面一片空。
require('../helpers/loaded-acts.js');
const assert = require('node:assert/strict')
const { test, beforeEach } = require('node:test')
const fs = require('node:fs')
const path = require('node:path')

const PLAY = '../../pages/play/index.js'
const { flowDeadEnd } = require('../../pages/play/utils/story-tap.js')
const pops = require('../../pages/play/utils/play-stage-pops.js')
const look = require('../../pages/play/utils/play-look.js')

let pageConfig
global.getApp = () => ({ globalData: {}, getUserID: () => 1, sendRequest: () => {} })
global.wx = {
  getSystemInfoSync: () => ({ windowWidth: 375, statusBarHeight: 20 }),
  getMenuButtonBoundingClientRect: () => ({ top: 20, height: 32 }),
  getStorageSync: () => null, setStorageSync: () => {}, removeStorageSync: () => {},
  showToast: () => {},
  getSetting: ({ success }) => success({ authSetting: {} }),
  createSelectorQuery: () => ({
    selectAll: () => ({ boundingClientRect: () => {} }),
    select: () => ({ boundingClientRect: () => {}, scrollOffset: () => {} }),
    exec: () => {},
  }),
  createInnerAudioContext: () => ({ play() {}, pause() {}, stop() {}, destroy() {},
    onPlay() {}, onPause() {}, onStop() {}, onEnded() {}, onError() {}, onWaiting() {}, onCanplay() {} }),
}
global.Page = config => { pageConfig = config }

function setAtPath(target, rawPath, value) {
  const parts = rawPath.replace(/\[(\d+)\]/g, '.$1').split('.')
  let cursor = target
  for (let i = 0; i < parts.length - 1; i += 1) {
    if (cursor[parts[i]] == null) cursor[parts[i]] = {}
    cursor = cursor[parts[i]]
  }
  cursor[parts[parts.length - 1]] = value
}

function makePage(opts) {
  const page = Object.assign({}, pageConfig)
  page.data = JSON.parse(JSON.stringify(pageConfig.data))
  page.data.chapter = { id: 12, blocks: chapterTwo() }
  page.data.nodes = treeNodes()
  page.data.nextNode = opts.nextNode === undefined ? null : opts.nextNode
  page.data.carol = !!opts.carol
  page.data.topicId = 99
  page._routeState = { sessionId: 'run-1' }
  page._sky = !!opts.sky
  page.setData = function (patch, callback) {
    Object.keys(patch).forEach(key => setAtPath(page.data, key, patch[key]))
    if (callback) callback()
  }
  page.measureChapter = () => {}
  return page
}

// 结构照圣诞颂歌第 2 章(过去之灵):第 1 棵树已完成,正文写到第 2 棵树(有坐标、不是故事玩法)处截断。正文用占位,不搬剧本。
const chapterTwo = () => [
  { type: 'text', content: '段一。\n段二。' },
  { type: 'node', nodeId: 21 },
  { type: 'text', content: '段三。' },
  { type: 'node', nodeId: 22 },
  { type: 'text', content: '截断之后的剧情,不该露。' },
]
const treeNodes = () => [
  { nodeId: 21, chapterId: 12, name: '第一棵树', done: true, lat: 34.2, lng: 108.9 },
  { nodeId: 22, chapterId: 12, name: '第二棵树', done: false, lat: 34.3, lng: 108.9 },
]

let logged
beforeEach(() => {
  pageConfig = null
  delete require.cache[require.resolve(PLAY)]
  require('../../utils/client-error.js').resetClientErrorReports()
  logged = []
  global.wx.getRealtimeLogManager = () => ({ addFilterMsg() {}, error: (tag, kind, msg) => logged.push([kind, msg]) })
  require(PLAY)
})

const last = page => page.data.chapterParas[page.data.chapterParas.length - 1]

const D = (o) => Object.assign({ isPreview: false, isMock: false, chapter: {}, nextNode: null, nodes: [{ nodeId: 22, done: false }] }, o)

test('纯函数:修复前的流(截断后只剩正文、没有 nextNode)判死胡同;补上站卡后不再判', () => {
  const before = [{ kind: 'text', text: '段三。' }]
  assert.equal(flowDeadEnd(before, 22, D()), true)
  assert.equal(flowDeadEnd(before.concat({ kind: 'game', nodeId: 22 }), 22, D()), false)
})

test('纯函数:章末行要「画得出来 + 点了有去处」才算下一步', () => {
  const paras = [{ kind: 'text', text: 'x' }]
  assert.equal(flowDeadEnd(paras, 22, D({ nextNode: { nodeId: 22 } })), false, '章末「轻点 · 去下一站」')
  assert.equal(flowDeadEnd(paras, 22, D({ nextNode: { nodeId: 22 }, nodes: [{ nodeId: 22, done: true }] })), true, '下一站已完成:点了 continueChapterStory 直接 return')
  assert.equal(flowDeadEnd(paras, 22, D({ nextNode: { nodeId: 22 }, chapter: { ending: true } })), true, '结局章不画 .nxd')
  assert.equal(flowDeadEnd([{ kind: 'game', done: true }], 22, D()), true, '已完成的卡不算下一步')
  assert.equal(flowDeadEnd(paras, null, D()), false, '没截断(本章走完)不归这条管')
  assert.equal(flowDeadEnd(paras, 22, D({ isPreview: true })), false, '试玩不管')
})

// Round-2 (2):nextNode 是上次 loadData 的快照;continueChapterStory 以 nodes 里同 id 的那一项为准
test('纯函数:nextNode 快照旧了 —— 以 nodes 里的完成状态为准;nodes 里没有这一站 = 点了被挡', () => {
  const paras = [{ kind: 'text', text: 'x' }]
  assert.equal(flowDeadEnd(paras, 22, D({ nextNode: { nodeId: 22, done: false }, nodes: [{ nodeId: 22, done: true }] })), true, '快照说没完成、nodes 已完成:点了直接 return')
  assert.equal(flowDeadEnd(paras, 22, D({ nextNode: { nodeId: 22, done: true }, nodes: [{ nodeId: 22, done: false }] })), false, '快照说完成、nodes 还没完成:点了能开到站半屏')
  assert.equal(flowDeadEnd(paras, 22, D({ nextNode: { nodeId: 23 }, nodes: [{ nodeId: 22 }] })), true, 'nextNode 不在 nodes 里:storyNextBlocked')
  assert.equal(flowDeadEnd(paras, 22, D({ nextNode: { nodeId: '22' }, nodes: [{ nodeId: 22 }] })), false, 'id 字符串 / 数字一样认')
})

test('纯函数:本机演示(isMock)同试玩,不归这条管', () => {
  assert.equal(flowDeadEnd([{ kind: 'text', text: 'x' }], 22, D({ isMock: true })), false)
})

test('逻辑在 utils/story-tap.js:pages/play/index.js 只留一行调用(守 pages/play 体积)', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../pages/play/index.js'), 'utf8')
  assert.ok(!/_reportFlowDeadEnd|reportClientError|[^_]flowDeadEnd\(/.test(src), 'index.js 不再自己判 / 上报')   // integ/r17:r17-L22 的埋点 this._flowDeadEnd(…) 不算
  assert.equal((src.match(/guardFlowDeadEnd\(/g) || []).length, 1)
})

for (const sky of [false, true]) {
  const r = sky ? 'Skyline' : 'WebView'
  test(`${r}:非颂歌路线截断在有坐标的未完成站、又没有 nextNode → 流末补这一站站卡,记一条实时日志 flow_dead_end`, () => {
    const page = makePage({ sky })
    page.openChapterFull()
    assert.equal(last(page).kind, 'game')
    assert.equal(String(last(page).nodeId), '22')
    assert.ok(!page.data.chapterParas.some(p => p.text === '截断之后的剧情,不该露。'), '截断仍然生效')
    assert.deepEqual(logged, [['flow_dead_end', [(99).toString(36), (12).toString(36), (22).toString(36), 'text'].join(' ')]])
    page.openChapterFull()
    assert.equal(logged.length, 1, '同一局同一章只报一次')
    assert.equal(flowDeadEnd(page.data.chapterParas, 22, page.data), false, '渲染结果满足不变量')
    // 兜底站卡点了必须有反应:有坐标的站 startStoryGame 直接 return,所以走地图同一张到站半屏
    const opened = []
    page.openSheet = (n) => opened.push(n.nodeId)
    page.startStoryGame = () => opened.push('story')
    pops.methods().openKitStart.call(page, { currentTarget: { dataset: { nodeid: 22, origin: 'story' } } })
    assert.deepEqual(opened, [22])
  })

  test(`${r}:有未完成的 nextNode 时章末「轻点 · 去下一站」就是下一步,不补卡不上报`, () => {
    const page = makePage({ sky, nextNode: { nodeId: 22, name: '第二棵树' } })
    page.openChapterFull()
    assert.equal(last(page).kind, 'text')
    assert.equal(logged.length, 0)
  })

  test(`${r}:nextNode 快照仍说「没完成」但 nodes 里这一站已完成 → 仍判死胡同,补卡并上报`, () => {
    const page = makePage({ sky, nextNode: { nodeId: 21, name: '第一棵树', done: false } })
    page.openChapterFull()
    assert.equal(last(page).kind, 'game')
    assert.equal(String(last(page).nodeId), '22')
    assert.equal(logged.length, 1)
  })

  test(`${r}:本机演示(isMock)不补卡、不上报`, () => {
    const page = makePage({ sky })
    page.data.isMock = true
    page.openChapterFull()
    assert.equal(logged.length, 0)
    assert.ok(!page.data.chapterParas.some(p => p.sheet === 1))
  })

  test(`${r}:圣诞颂歌(555a1157 的修复)截断处本来就有站卡,不变量不触发`, () => {
    const page = makePage({ sky, carol: true })
    page.openChapterFull()
    assert.ok(page.data.chapterParas.some(p => p.kind === 'game' && String(p.nodeId) === '22'))
    assert.equal(logged.length, 0)
  })
}

test('两个渲染器共用同一条章末行和站卡:wxml 里没有按 sky 分叉', () => {
  const wxml = fs.readFileSync(path.join(__dirname, '../../pages/play/index.wxml'), 'utf8')
  const cue = wxml.match(/<view wx:if="\{\{([^"]*)\}\}" class="nxd" style="position:relative/)
  assert.ok(cue, '章末行还在')
  assert.ok(!/sky/.test(cue[1]), '章末行显示条件不读 sky')
  assert.match(wxml, /<view wx:elif="\{\{item\.kind === 'game'\}\}" class="chfull__game-cue"[^>]*catchtap="openKitStart"/)
})

// 路线图 #3 ④:Skyline 上颂歌最后一棵树站卡点开后「空的玩法页、没有返回」。r16-z25 已修(bcd42356 点卡走到站半屏;76163136 入口卡在流里时故事返回照常在),这里补行为钉。
test('颂歌树站卡(含最后一棵)点卡 = 到站半屏,不进 startStoryGame 的空玩法', () => {
  const opened = []
  const page = { data: { carol: true, nodes: treeNodes(), chapterParas: [{ kind: 'game', nodeId: 22 }], playKit: {} },
    openSheet: (n) => opened.push(n.nodeId), startStoryGame: () => opened.push('story') }
  pops.methods().openKitStart.call(page, { currentTarget: { dataset: { nodeid: 22, origin: 'story' } } })
  assert.deepEqual(opened, [22])
})

test('拍照审核入口卡在故事流里(playKit.show + card)时:故事返回画出来,点它收回入口卡回故事、不弹离开确认', () => {
  const back = fs.readFileSync(path.join(__dirname, '../../pages/play/index.wxml'), 'utf8').split('\n').find((l) => l.includes('class="rd-back cyb'))
  const cond = back.match(/wx:if="\{\{([^"]*)\}\}"/)[1]
  const show = (d) => Function('d', 'with (d) { return (' + cond + ') }')(Object.assign({ order: '', dice: {}, chapterFull: true, lookOn: true, isPreview: false, storyMap: false, chapterGate: {}, advancedPlay: {}, album: {}, heroBox: {}, screen: '' }, d))
  assert.equal(!!show({ playKit: { show: true, card: true, pop: false } }), true, '入口卡状态有返回')
  assert.equal(!!show({ playKit: { show: true, card: false, pop: false } }), false, '整屏玩法用玩法自己的返回(同一时刻一枚)')
  const calls = []
  const page = { data: { chapterFull: true, carol: true, playKit: { show: true, card: true }, leavePop: {} },
    closePlayKit: () => calls.push('close'), setData: (p) => calls.push(p), _queueCarol: () => { calls.push('queue'); return true } }
  look.methods().openLeaveConfirm.call(page)
  assert.deepEqual(calls, ['close'])
})
