'use strict'
/* STORY-FLOW 1211(业主 12-11):一条连续的故事 —— 已解锁的前几章铺在当前章上面,完成的站只是一张「已完成」卡,
 * 一次性动效(章节门 / 章首入场 / 章末溶解 / 换章转场 / 段落显形)本局本人只播一次,重进落在当前章读到的地方。
 * 行为测:真调 pages/play 的 openChapterFull / onPickChapter / _resumeStory,断言铺出来的数据。 */
const assert = require('node:assert/strict')
const { test, beforeEach } = require('node:test')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
const PLAY = path.join(ROOT, 'pages/play/index.js')
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')

const store = new Map()
global.getApp = () => ({ globalData: {}, getUserID: () => 1, sendRequest: () => {} })
global.wx = {
  getSystemInfoSync: () => ({ windowWidth: 375, windowHeight: 812, statusBarHeight: 20 }),
  getMenuButtonBoundingClientRect: () => ({ top: 20, height: 32 }),
  getStorageSync: (k) => (store.has(k) ? JSON.parse(store.get(k)) : ''),
  setStorageSync: (k, v) => { store.set(k, JSON.stringify(v)) },
  removeStorageSync: (k) => { store.delete(k) },
  getStorageInfoSync: () => ({ keys: Array.from(store.keys()) }),
  showToast: () => {},
  getSetting: ({ success }) => success({ authSetting: {} }),
  createSelectorQuery: () => ({ selectAll: () => ({ boundingClientRect: () => {} }), select: () => ({ boundingClientRect: () => {}, scrollOffset: () => {} }), exec: () => {} }),
  createInnerAudioContext: () => ({ play() {}, pause() {}, stop() {}, onPlay() {}, onPause() {}, onStop() {}, onEnded() {}, onError() {}, onWaiting() {}, onCanplay() {}, destroy() {} }),
}
let pageConfig
global.Page = (config) => { pageConfig = config }

const SCOPE = { memberId: '7', activityId: '', topicId: '42', routeSessionId: '9001' }
const CARDS = [
  { id: 1, meta: '第 1 章', title: '雾港', blocks: [
    { type: 'cap', cap: 'end', content: '第一章结语' }, { type: 'text', content: '第一章开头' },
    { type: 'node', nodeId: 11 }, { type: 'text', content: '第一章收尾' }] },
  { id: 2, meta: '第 2 章', title: '灯塔', blocks: [{ type: 'text', content: '第二章开头' }, { type: 'node', nodeId: '21' }] },
  { id: 3, meta: '第 3 章', title: '三棱锥', blocks: [{ type: 'text', content: '第三章开头' }, { type: 'node', nodeId: 31 }, { type: 'text', content: '第三章还没解锁' }] },
  { id: 4, meta: '第 4 章', title: '终章', blocks: [{ type: 'text', content: '第四章不该出现' }, { type: 'node', nodeId: 41 }] },
]
const NODES = () => [
  { nodeId: 11, chapterId: 1, done: true, name: '码头', reveal: '海鸥', story: '码头手记' },
  { nodeId: 21, chapterId: 2, done: true, name: '灯塔', skipped: true },
  { nodeId: 31, chapterId: 3, done: false, name: '锥' },
  { nodeId: 41, chapterId: 4, done: false, name: '尾' },
]

function setAtPath(target, rawPath, value) {
  const parts = rawPath.replace(/\[(\d+)\]/g, '.$1').split('.')
  let cur = target
  for (let i = 0; i < parts.length - 1; i += 1) { if (cur[parts[i]] == null) cur[parts[i]] = {}; cur = cur[parts[i]] }
  cur[parts[parts.length - 1]] = value
}

function makePage(opts) {
  const o = opts || {}
  const page = Object.assign({}, pageConfig)
  page.data = JSON.parse(JSON.stringify(pageConfig.data))
  page.data.lookOn = o.lookOn !== false
  page.data.topicId = 42
  page.data.chapterCards = JSON.parse(JSON.stringify(CARDS))
  page.data.nodes = o.nodes || NODES()
  page.data.chapter = Object.assign({ id: 3, name: '三棱锥', blocks: CARDS[2].blocks }, o.chapter)
  page.setData = function (patch, cb) { Object.keys(patch).forEach((k) => setAtPath(page.data, k, patch[k])); if (cb) cb() }
  page.measureChapter = () => {}
  page._runSessionScope = () => SCOPE
  page._isPlayAccountCurrent = () => true
  page._sessionKey = () => 's'
  page._startStoryDust = () => {}
  page._startThemeBgm = () => {}
  page.toasts = []
  page.diegetic = (m) => page.toasts.push(m)
  page.sheets = 0
  page.openSheet = () => { page.sheets += 1 }
  return page
}

beforeEach(() => {
  store.clear()
  pageConfig = null
  for (const k of Object.keys(require.cache)) if (k.indexOf(path.join(ROOT, 'pages/play')) === 0) delete require.cache[k]
  require(PLAY)
})

const cont = () => require(path.join(ROOT, 'pages/play/utils/story-continuous.js'))
const texts = (items) => items.filter((p) => p.kind === 'text').map((p) => p.text)

test('一条连续的故事:第 3 章时,第 1、2 章按章序整章铺在上面;锁着 / 之后的章与未解锁的段不铺', () => {
  const page = makePage()
  page.openChapterFull()
  const prior = page.data.chapterPrior
  assert.deepEqual(prior.map((c) => [c.id, c.k, c.t]), [['1', '第 1 章', '雾港'], ['2', '第 2 章', '灯塔']])
  assert.deepEqual(prior[0].items.map((p) => p.kind), ['text', 'stopdone', 'text', 'text', 'text'])
  assert.deepEqual(texts(prior[0].items), ['第一章开头', '码头手记', '第一章收尾', '第一章结语'], '结语排在最后')
  const cur = texts(page.data.chapterParas)
  assert.ok(cur.includes('第三章开头'))
  for (const t of ['第一章开头', '第二章开头', '第三章还没解锁', '第四章不该出现']) assert.ok(!cur.includes(t), t + ' 不在当前章的 chapterParas 里')
  assert.ok(!JSON.stringify(prior).includes('第四章'), '当前章之后的章不铺')
})

test('完成的站:前几章就地一张「第 N 站 · 已完成」卡,结果取服务端完成后才下发的那句;点了只出提示,不开半屏', () => {
  const page = makePage()
  page.openChapterFull()
  const [c1, c2] = page.data.chapterPrior
  const done = c1.items.find((p) => p.kind === 'stopdone')
  assert.equal(done.k, '第 1 站 · 已完成')
  assert.equal(done.result, '海鸥')
  assert.equal(c2.items.find((p) => p.kind === 'stopdone').result, '已跳过')
  page.onDoneStopTap({ currentTarget: { dataset: { nodeid: '11' } } })
  assert.deepEqual(page.toasts, ['码头 · 海鸥'])
  assert.equal(page.sheets, 0)
  assert.equal(page.data.kitStart && page.data.kitStart.show, false, '玩法开始卡不再弹')
})

test('没有外观的老主题也出完成卡(业主 12-11 通用规则),手记接在卡后', () => {
  const page = makePage({ lookOn: false })
  page.openChapterFull()
  assert.deepEqual(page.data.chapterPrior[0].items.map((p) => p.kind), ['text', 'stopdone', 'text', 'text', 'text'])
  assert.deepEqual(texts(page.data.chapterPrior[0].items), ['第一章开头', '码头手记', '第一章收尾', '第一章结语'])
})

test('玩家自己的答案:提交那一刻本机记下(选项文字 / 打字原文 / 照片),完成卡写「你的答案」+「答案」;按账号 + 局隔离', () => {
  const page = makePage()
  page.data.advancedPlay = { node: { nodeId: 11 } }
  page._noteKitMine({ type: 'qa', options: [{ id: 'a', t: '鸽子' }, { id: 'b', t: '海鸥' }] }, 'submit', { optionId: 'a' })
  page._noteMine(21, page._legacyMine({ vm: 3, opts: [{ k: 'A', v: '灯塔' }] }, 'A'))
  page.openChapterFull()
  const c1 = page.data.chapterPrior[0].items.find((p) => p.kind === 'stopdone')
  assert.deepEqual([c1.mine, c1.ans], ['鸽子', '海鸥'])
  const c2 = page.data.chapterPrior[1].items.find((p) => p.kind === 'stopdone')
  assert.equal(c2.result, '已跳过', '跳过的站不写答案')
  page._noteKitMine({ type: 'qa', options: [] }, 'submit', { optionId: 'zz' })
  page._noteKitMine({ type: 'qa' }, 'start', { input: '不算' })
  assert.deepEqual(cont().mineMap(SCOPE)['11'], { t: '鸽子' }, '找不到的选项 / 非提交动作不覆盖')
  page._noteKitMine({ type: 'qa' }, 'submit', { input: '  海鸥 ' })
  page.openChapterFull()
  const same = page.data.chapterPrior[0].items.find((p) => p.kind === 'stopdone')
  assert.deepEqual([same.mine, same.same, same.result], ['', true, '海鸥'], '答对了只写一行答案')
  page._noteMine(11, { img: 'https://cdn/shot.jpg' })
  assert.deepEqual(cont().mineMap(SCOPE)['11'], { t: '', img: 'https://cdn/shot.jpg' })
  assert.deepEqual(cont().mineMap(Object.assign({}, SCOPE, { memberId: '8' })), {}, '别的玩家看不到')
  const other = makePage()
  other.data.isPreview = true
  other._noteMine(31, { t: '试玩不记' })
  assert.equal(cont().mineMap(SCOPE)['31'], undefined)
  assert.equal(cont().kitMine({ options: [{ key: 'p', label: '晴' }] }, 'submit', { key: 'p' }).t, '晴')
  assert.equal(cont().kitMine({ options: [{ id: 1, t: '甲' }, { id: 2, t: '乙' }] }, 'submit', { optionIds: [1, 2] }).t, '甲、乙')
  assert.equal(cont().kitMine({}, 'submit', { guess: 42 }).t, '42')
})

test('四个提交入口都接了「记下玩家答案」的单行钩子', () => {
  const js = read('pages/play/index.js')
  assert.match(js, /const attempt = \{ type: 'answer', nodeId: g\.nodeId, answer, viewContext \}; this\._noteMine\(g\.nodeId, this\._legacyMine\(g, answer\)\);/)
  assert.match(js, /const attempt = \{ type: 'photo', nodeId, pic, viewContext \}; this\._noteMine\(nodeId, \{ img: pic \}\);/)
  assert.match(js, /const payload = serverPayload\(kit\.type, action, detail\); this\._noteKitMine\(kit, action, detail\);/)
  assert.match(js, /if \(option\.onUploaded\) option\.onUploaded\(url\); this\._noteMine\(/)
})

test('前几章没完成 / 只读回看 / 试玩 / 结局章:不铺前几章', () => {
  const nodes = NODES(); nodes[1].done = false
  const a = makePage({ nodes }); a.openChapterFull()
  assert.deepEqual(a.data.chapterPrior.map((c) => c.id), ['1'], '第 2 章没走完就不算已解锁读完')
  const b = makePage({ chapter: { ending: true } }); assert.deepEqual(b._priorChapters(false), [])
  const c = makePage(); c.data.isPreview = true; assert.deepEqual(c._priorChapters(false), [])
  assert.deepEqual(makePage()._priorChapters(true), [])
})

test('开页落在当前章:没有存档时对准第 3 章章名,不停在第 1 章;有存档按存档那一段', () => {
  const page = makePage()
  page.openChapterFull()
  assert.equal(page.data.chapterGameAnchor, 'chapter-cur')
  store.clear()
  const nodes = NODES()
  const again = makePage({ nodes, chapter: { blocks: [{ type: 'text', content: '甲' }, { type: 'text', content: '乙' }, { type: 'text', content: '丙' }] } })
  require(path.join(ROOT, 'pages/play/utils/story-resume.js')).patch(SCOPE, { trails: {}, pos: { chapterId: '3', i: 2, nodeId: '' } })
  again.openChapterFull()
  assert.equal(again.data.chapterGameAnchor, 'chapter-block-2')
})

test('切换章节:已铺在流里的章直接滚过去,不关故事流、不换 data.chapter', () => {
  const page = makePage()
  page.openChapterFull()
  let closed = 0
  page.closeChapterFull = () => { closed += 1 }
  page.data.chapterPick = { show: true }
  assert.equal(page.onPickChapter({ currentTarget: { dataset: { idx: 0 } } }), true)
  assert.equal(page.data.chapterGameAnchor, 'chapter-prior-1')
  assert.equal(page.data.chapterPick.show, false)
  assert.equal(page.onPickChapter({ currentTarget: { dataset: { idx: 2 } } }), true)
  assert.equal(page.data.chapterGameAnchor, 'chapter-cur', '12-28 业主:从列表回看过前面的章,再点正在走的这章就带回来')
  page.setData({ chapterGameAnchor: '' })
  assert.equal(page.onPickChapter({ currentTarget: { dataset: { idx: 2 } } }), true)
  assert.equal(page.data.chapterGameAnchor, '', '1.06 业主:本来就在这一章,只关弹窗,不跳回章首')
  assert.equal(closed, 0)
  assert.equal(page.data.chapter.id, 3)
  assert.equal(page.data.chapterFull, true)
})

test('段落显形只第一次:读到过的段重进直接落定,没读到的照常显形', () => {
  const blocks = [{ type: 'text', content: '甲' }, { type: 'text', content: '乙' }, { type: 'text', content: '丙' }]
  const first = makePage({ lookOn: false, chapter: { blocks } })
  first.openChapterFull()
  assert.deepEqual(first.data.chapterParas.map((p) => p.in), [false, false, false])
  first._saveReadingPos(first.data.chapterParas[1])
  const again = makePage({ lookOn: false, chapter: { blocks } })
  again.openChapterFull()
  assert.deepEqual(again.data.chapterParas.map((p) => p.in), [true, true, false])
})

test('一次性记号:按账号 + 主题 + 局号隔离;服务端证明已过的直接记下;试玩每次都播', () => {
  const page = makePage()
  assert.equal(page._fxFirst('gate:3'), true)
  assert.equal(page._fxFirst('gate:3'), false)
  assert.equal(page._fxFirst('enter:2', true), false, '服务端进度证明已过')
  assert.equal(cont().seen(SCOPE, 'enter:2'), true)
  assert.equal(cont().seen(Object.assign({}, SCOPE, { routeSessionId: '9002' }), 'gate:3'), false, '新一局重新算')
  assert.equal(cont().seen(Object.assign({}, SCOPE, { memberId: '8' }), 'gate:3'), false, '别的玩家不共用')
  page.data.isPreview = true
  assert.equal(page._fxFirst('gate:3'), true)
  assert.equal(cont().chapterStarted(NODES(), 1), true)
  assert.equal(cont().chapterStarted(NODES(), 3), false)
})

test('章节门(三棱锥 / 翻页 / 雾 / 纸):本章已有完成的站 = 服务端证明门已过,换设备重进也不再弹', () => {
  const nodes = NODES(); nodes[2].done = true
  const page = makePage({ nodes })
  page.showChapterGate()
  assert.equal(page.data.chapterGate.show, false)
  const fresh = makePage()
  fresh._gateStatusBar = () => {}
  fresh.showChapterGate()
  assert.equal(fresh.data.chapterGate.show, true, '第一次到这一章照常出门')
})

test('章首入场只播一次:第二次打开这一章(重进 / onShow 重铺)直接落定', () => {
  let runs = 0
  const page = makePage()
  page.data.chapterFull = true
  page._runChapterEntrance = () => { runs += 1 }
  page._scheduleChapterEntrance(false, false)
  assert.equal(runs, 1)
  const again = makePage()
  again.data.chapterFull = true
  again._runChapterEntrance = () => { runs += 1 }
  again._scheduleChapterEntrance(false, false)
  assert.equal(runs, 1)
  assert.equal(again.data.chEnter, '')
})

test('章末溶解与随后的换章转场只第一次放;之后直接换章,不盖转场', () => {
  const cd = require(path.join(ROOT, 'pages/play/utils/chapter-dissolve.js'))
  const look = require(path.join(ROOT, 'pages/play/utils/play-look.js'))
  const page = makePage({ chapter: { id: 2 } })
  const plays = []
  page.data.chapterFull = true
  page.selectComponent = (id) => (id === '#chDissolve' ? { play: (p) => plays.push(p), lift() {} } : { run: () => plays.push('look') })
  page.createSelectorQuery = () => { const q = { select: () => q, selectAll: () => q, boundingClientRect: () => q, exec: (cb) => cb([{ top: 0, bottom: 800 }, []]) }; return q }
  const realSet = global.setTimeout
  global.setTimeout = () => 0
  try { cd.run(page, () => {}) } finally { global.setTimeout = realSet }
  assert.equal(plays.length, 1, '第一次:溶解')
  page._chDissolve = null
  let swapped = 0
  let quietLook = null
  page._withLookTransition = look.methods ? (typeof look.methods === 'function' ? look.methods() : look.methods)._withLookTransition : page._withLookTransition
  cd.run(page, () => { swapped += 1; page._withLookTransition(() => { quietLook = true }) })
  assert.equal(swapped, 1, '看过:直接换章')
  assert.equal(quietLook, true)
  assert.equal(plays.length, 1, '不再溶解,也不再盖外观转场')
  assert.equal(page._lookQuiet, false)
})

test('前几章始终实渲染(1211 DevTools:收成占位后跳回第 1 章整屏空白),不再有占位高', () => {
  const page = makePage()
  page.openChapterFull()
  assert.ok(page.data.chapterPrior.every((c) => !('h' in c) && c.items.length > 0))
  assert.equal(typeof page._parkPrior, 'undefined')
  assert.doesNotMatch(read('pages/play/index.wxml'), /c\.h \?/, '没有占位分支')
  assert.doesNotMatch(read('pages/play/index.js'), /_parkPrior|_measurePrior/)
})

test('重进落点:目标段落落在顶栏 / 罗盘之下(contentTop + 48,至少 170px),不压在 HUD 下;量不到退回 scroll-into-view', () => {
  const { landTop } = cont()
  assert.equal(landTop({ top: 0, scrollTop: 5000 }, { top: 300 }, 88), 5300 - 170)
  assert.equal(landTop({ top: 0, scrollTop: 5000 }, { top: 300 }, 150), 5300 - 198)
  assert.equal(landTop({ top: 0, scrollTop: 0 }, { top: 20 }, 88), 0)
  const page = makePage()
  page.data.chrome = { contentTop: 150 }
  let to = null
  page.createSelectorQuery = () => { const q = { select: () => q, fields: () => q, boundingClientRect: () => q, exec: (cb) => cb([{ top: 0, scrollTop: 4000, node: { scrollTo: (o) => { to = o } } }, { top: 600 }]) }; return q }
  page._landAt('chapter-block-2')
  assert.deepEqual(to, { top: 4000 + 600 - 198, animated: false })
  const blind = makePage()
  blind.createSelectorQuery = () => { const q = { select: () => q, fields: () => q, boundingClientRect: () => q, exec: (cb) => cb([null, null]) }; return q }
  blind._landAt('chapter-block-2')
  assert.equal(blind.data.chapterGameAnchor, 'chapter-block-2')
  assert.match(read('pages/play/index.js'), /this\._landAt\(anchor\);   \/\/ STORY-FLOW 1211/)
})

test('WXML:前几章不带 .chfull__para / .st-line / .chh(下标对齐与入场测量只认当前章);当前章有落点;包体不超', () => {
  const wxml = read('pages/play/index.wxml')
  const at = wxml.indexOf('<view class="chprior ch-li" list-item')   // Skyline WP-A:前几章按「章名行 / 每项一行 / 章尾空档」铺成 scroll-view type="list" 的直接子节点
  const end = wxml.indexOf('<view class="chprior__cur ch-li"')
  assert.ok(at > 0 && end > at)
  const block = wxml.slice(at, end)
  assert.doesNotMatch(block, /chfull__para|st-line|class="chh"/)
  assert.match(block, /catchtap="onDoneStopTap"/)
  assert.match(block, /lazy-load="true"/)
  assert.match(wxml, /id="chapter-cur"/)
  assert.ok(wxml.indexOf('<view class="chfull__pad"></view><block wx:for="{{chapterPrior}}"') > 0, '.chfull__pad 仍是第一个子节点')
  const wxss = read('pages/play/flow.wxss')
  assert.match(wxss, /\.chfull\.ch-cin \.chprior\{ opacity:0; \}/, '章首入场时前几章不露')
})

test('每完成一站重铺当前章:前几章没变就不重传(收起状态保留),变了才下发', () => {
  const page = makePage()
  page.openChapterFull()
  page.data.chapterPrior[0].h = 1234
  assert.equal(page._syncPrior(false), false, '不变不重传')
  assert.equal(page.data.chapterPrior[0].h, 1234, '收起状态保留')
  page.data.nodes = page.data.nodes.map((n) => (n.nodeId === 11 ? Object.assign({}, n, { reveal: '白鹭' }) : n))
  assert.equal(page._syncPrior(false), true)
  const patch = page.data
  assert.equal(patch.chapterPrior[0].items.find((p) => p.kind === 'stopdone').result, '白鹭')
})
