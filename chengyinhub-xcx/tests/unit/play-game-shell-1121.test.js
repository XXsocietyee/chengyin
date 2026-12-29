// 玩法外壳(2026-11-21 业主:「游戏要顺滑,主题要一致自然」):整屏玩法的抬头 / 引子、玩完才出的「继续故事」、
// 结果屏的故事口吻与淡出回到故事流。纯函数在 pages/play/utils/game-shell.js,组件行为用假 Component 跑真实定义。
require('../helpers/loaded-acts.js');
const test = require('node:test')
const { playWxml } = require('../lib/play-wxml.js')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const shell = require('../../pages/play/utils/game-shell.js')
const kitCard = require('../../pages/play/utils/story-kit-card.js')

const ROOT = path.join(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')

/** 加载一个组件的真实定义(不进 wx 运行时):捕获 Component({...}) 的参数 */
function loadComponent(rel, extraGlobals) {
  const file = path.join(ROOT, rel)
  delete require.cache[require.resolve(file)]
  let def = null
  const saved = { Component: global.Component, Behavior: global.Behavior, wx: global.wx, getApp: global.getApp }
  global.Component = (d) => { def = d }
  global.Behavior = (d) => d
  global.wx = Object.assign({ getSystemInfoSync: () => ({ statusBarHeight: 20 }) }, extraGlobals && extraGlobals.wx)
  global.getApp = () => ({ globalData: {} })
  try { require(file) } finally {
    global.Component = saved.Component
    global.Behavior = saved.Behavior
    global.wx = saved.wx
    global.getApp = saved.getApp
  }
  return def
}

/** 组件实例的最小桩:data + setData + triggerEvent,方法从定义上绑过来 */
function instance(def, data, extra) {
  const inst = Object.assign({ events: [] }, extra)
  inst.data = Object.assign({}, def.data, data)
  inst.setData = (patch) => { Object.assign(inst.data, patch) }
  inst.triggerEvent = (name, detail) => { inst.events.push({ name, detail }) }
  Object.keys(def.methods || {}).forEach((k) => { inst[k] = def.methods[k].bind(inst) })
  return inst
}

// 第 8 章一站、第 9 章两站 + 一个延伸站 + 一个故事玩法(没坐标,绑在外滩):站序按整条路线的地点数,跨章连续
const NODES = [
  { nodeId: 1, chapterId: 8, name: '1 · 老门', lat: 31, lng: 121 },
  { nodeId: 2, chapterId: 9, name: '外滩', hookText: '风从江面上吹过来。后面的话不进引子', lat: 31, lng: 121 },
  { nodeId: 3, chapterId: 9, num: 101, name: '延伸站', lat: 31, lng: 121 },
  { nodeId: 4, chapterId: 9, name: '别章', lat: 31, lng: 121 },
  { nodeId: 5, chapterId: 9, name: '江边的信', placeNodeId: 2 },
]

test('抬头:第N站是整条路线的站序(与地点卡角标「第 N 站」同号,跨章不重数),章名小字另起;站名不进抬头', () => {
  assert.equal(shell.stationIndex(NODES[1], NODES), 2, '第 9 章第 1 站在整条路线里是第 2 站,不是章内的第 1 站')
  assert.equal(shell.stationIndex(NODES[3], NODES), 4, '延伸站在地图上也占号(与 buildChapter placeNum 同口径)')
  assert.equal(shell.stationIndex(NODES[2], NODES), 0, '延伸站自己不写站序')
  assert.equal(shell.stationIndex(NODES[4], NODES), 2, '故事玩法借它绑定的地点的号')
  assert.equal(shell.stationIndex(Object.assign({}, NODES[3], { placeNum: 7 }), NODES), 7, 'buildChapter 记过的 placeNum 优先')
  assert.deepEqual(shell.stationHead(NODES[1], { id: 9, name: '雾起' }, NODES), { station: '第2站', chapter: '雾起' })
  assert.deepEqual(shell.stationHead(NODES[0], { id: 8, name: '开场' }, NODES), { station: '第1站', chapter: '开场' })
  assert.equal(shell.stationHead(NODES[2], { id: 9 }, NODES).station, '延伸站')
  assert.equal(shell.stationHead({ nodeId: 99, name: '路过' }, {}, NODES).station, '路过')
  // 章名只写这一站所在的章;终章 / 别的章不写;没章名退章序
  assert.equal(shell.stationHead(NODES[1], { id: 8, name: '别的章' }, NODES).chapter, '')
  assert.equal(shell.stationHead(NODES[1], { id: 9, name: '尾声', ending: true }, NODES).chapter, '')
  assert.equal(shell.stationHead(NODES[1], { id: 9, idxLabel: '第一章' }, NODES).chapter, '第一章')
  assert.deepEqual(shell.stationHead(null, {}, NODES), { station: '', chapter: '' })
})

test('标题只写一次:去掉路线名前缀 / 第N关 / 站号;地点行与标题是同一个站就不写', () => {
  const node = { nodeId: 40, name: '4 · 这一拍怎样留下（量子晨 · 旧水塔外围）', gameTitle: '今晚轮到我们上场 · 第4关 这一拍怎样留下' }
  assert.equal(shell.stationTitle(node), '这一拍怎样留下')
  assert.equal(shell.stationTitle({ name: '4 · 这一拍怎样留下' }), '这一拍怎样留下')
  assert.equal(shell.sameStation(node.name, '这一拍怎样留下'), true)
  assert.equal(shell.sameStation('邮政大楼', '谁在钟楼留下了钥匙'), false)
})

test('引子:钩子 → 引语 → 描述(占位句不算)→ 故事首句 → 玩法 lead;一句一行,与题面同句不重复', () => {
  assert.equal(shell.storyLead(NODES[1], {}), '风从江面上吹过来。')
  assert.equal(shell.storyLead({ description: shell.NODE_DESC_FALLBACK, story: '门半开着。\n里面有人。' }, {}), '门半开着。')
  assert.equal(shell.storyLead({ description: '  灯\n还亮着 ' }, {}), '灯 还亮着')
  assert.equal(shell.storyLead({}, { lead: '先看看墙上的字' }), '先看看墙上的字')
  assert.equal(shell.storyLead({ hookText: '谁在敲门？' }, { title: '谁在敲门' }), '', '与题面同句不重复写在上面')
  assert.equal(shell.storyLead({}, {}), '')
  const long = '一'.repeat(60)
  const cut = shell.storyLead({ hookText: long }, {})
  assert.equal(Array.from(cut).length, shell.LEAD_MAX)
  assert.ok(cut.endsWith('…'))
})

test('shellHead:什么都没有给 null(台面原样);有就带读屏整句', () => {
  assert.equal(shell.shellHead({ nodeId: 5 }, {}, [], {}), null)
  const head = shell.shellHead(NODES[1], { id: 9, name: '雾起' }, NODES, { type: 'qa', title: '几点了' })
  assert.deepEqual(head, { station: '第2站', chapter: '雾起', lead: '风从江面上吹过来。', label: '第2站，雾起，风从江面上吹过来。' })
})

test('「继续故事」只在玩完后出现;问答 / 猜词说「继续」;结果屏回故事流说「继续故事」', () => {
  assert.equal(shell.verdictCta(true), '继续故事')
  assert.equal(shell.verdictCta(false), '继续')
})

test('页面挂钩:会话视图刷新时 playKit 带上抬头;内嵌 / 没 kit 时 head 为 null', () => {
  const api = kitCard.methods()
  const page = { data: { advancedPlay: { show: true, node: NODES[1] }, chapter: { id: 9, name: '雾起' }, nodes: NODES } }
  const state = api._withShellHead.call(page, { show: true, kit: { type: 'estimate', title: '多少级台阶' }, readyForBase: false })
  assert.equal(state.head.station, '第2站')
  assert.equal(state.show, true, '原有字段原样保留')
  assert.equal(api._withShellHead.call(page, { show: false, kit: null }).head, null)
  assert.match(read('pages/play/index.js'), /playKit: direct\.take\(this, view, this\._withShellHead\(kitCard\.playKitState\(/)
  assert.match(playWxml(), /<cy-playkit id="playKit"[^>]*shell-head="\{\{playKit\.head \|\| null\}\}"/)
})

test('回到故事流:淡入走 this.animate 的交叉淡切(200ms ≤ 240ms);减弱动态 / 不在故事流不动', () => {
  const api = kitCard.methods()
  const calls = []
  const page = { data: { chapterFull: true, reducedMotion: false }, animate: (...a) => calls.push(a), clearAnimation() {} }
  api._storyCrossFade.call(page)
  assert.equal(calls.length, 1)
  assert.equal(calls[0][0], '.chfull')
  assert.deepEqual(calls[0][1], [{ opacity: 0 }, { opacity: 1 }])
  assert.ok(calls[0][2] > 0 && calls[0][2] <= 240, '时长走动效 token,≤240ms')
  api._storyCrossFade.call(Object.assign({}, page, { data: { chapterFull: true, reducedMotion: true } }))
  api._storyCrossFade.call(Object.assign({}, page, { data: { chapterFull: false, reducedMotion: false } }))
  assert.equal(calls.length, 1, '减弱动态 = 直接出现;不在故事流不动')
})

test('整屏收回故事流:淡入 + 没玩完时对准这一站那一段;玩完接着走故事', () => {
  const api = kitCard.methods()
  const mk = (ready) => {
    const page = { calls: [], _kitStartFull: '7', data: { chapterFull: true, reducedMotion: true, advancedPlay: { show: true },
      playKit: { show: true, card: false, readyForBase: ready, kit: { type: 'qa', present: 'inline', nodeId: 7 } },
      chapterParas: [{ kind: 'text' }, { kind: 'kit', nodeId: 7 }], chapterGameAnchor: '' } }
    page.setData = (patch, cb) => { Object.keys(patch).forEach((k) => { page.data[k] = patch[k] }); if (cb) cb() }
    page.continueStoryGame = () => page.calls.push('continue')
    Object.keys(api).forEach((k) => { if (!page[k]) page[k] = api[k].bind(page) })
    return page
  }
  const notReady = mk(false)
  assert.equal(notReady._collapseKitCard(), true)
  assert.equal(notReady.data.chapterGameAnchor, 'chapter-kit-7')
  assert.deepEqual(notReady.calls, [])
  const ready = mk(true)
  assert.equal(ready._collapseKitCard(), true)
  assert.deepEqual(ready.calls, ['continue'])
})

test('整屏台面:抬头沿宿主找 cy-playkit 的 shellHead,与 show 同一拍写进 data(第一帧就画出来,不跳)', () => {
  const def = loadComponent('pages/playkit/components/play-stage/index.js')
  const head = { station: '第2站', chapter: '雾起', lead: '风从江面上吹过来。', label: 'x' }
  const wrapper = { data: { shellHead: head } }
  const kit = { data: { head: '把物品放进框里' }, selectOwnerComponent: () => wrapper }   // 拍物成卡自己的 head 是字符串,不认
  const stage = instance(def, { reducedMotion: true }, { selectOwnerComponent: () => kit })
  assert.equal(def.methods._shellHeadOf(stage), head)
  def.observers.show.call(stage, true)
  assert.equal(stage.data.head, head)
  def.observers.show.call(stage, false)
  assert.equal(stage.data.head, null)
  // 编辑页试玩 / 故事流内嵌:宿主不带 → 台面原样
  const bare = instance(def, {}, { selectOwnerComponent: () => ({ data: {}, selectOwnerComponent: () => ({ data: {} }) }) })
  assert.equal(def.methods._shellHeadOf(bare), null)
  assert.equal(def.methods._shellHeadOf(instance(def, {}, {})), null, '基础库没有 selectOwnerComponent 也不炸')
  const wxml = read('pages/playkit/components/play-stage/index.wxml')
  // 2026-12-08 kitsB: 原型 fullShell 整屏四个玩法的顶栏写玩法名(fullTitle),这时不再叠站名抬头
  assert.match(wxml, /<view class="st__head" wx:if="\{\{head && !fullTitle\}\}" style="top:\{\{topPad \+ 12\}\}px"/, '与返回钮同一行,不挪内容起点')
  assert.match(wxml, /<view class="st__tex" aria-hidden="true"><\/view>/)
  const wxss = read('pages/playkit/components/play-stage/index.wxss')
  assert.match(wxss, /\.st__head \{[^}]*display: var\(--pk-back-display, flex\);/, '内嵌在故事流里与返回钮一起收起')
  assert.match(wxss, /\.st__tex \{[^}]*background: var\(--lk-tex, none\);/, '纸纹 / 暗角读外观变量,没有外观 = 原样')
  assert.match(wxss, /\.st__head-l \{[^}]*font-family: var\(--cy-story-font, 'CyStoryHand'/, '引子用故事流同一个字')
})

test('外观纹理只有一份:故事流 .look-tex 与整屏台面都读 --lk-tex', () => {
  const wxss = read('pages/play/index.wxss')
  assert.match(wxss, /\.look--paper \{ --lk-tex: radial-gradient\(/)
  assert.match(wxss, /\.look--paper \.look-tex \{ background: var\(--lk-tex\); mix-blend-mode: var\(--lk-tex-blend\); \}/)
  assert.match(wxss, /\.look--survival \.look-tex \{ background: var\(--lk-tex\); \}/)
  assert.match(wxss, /\.story-font--song \{ --cy-story-font:/)
  assert.doesNotMatch(wxss, /\.look--survival\.look-climate--sand \.look-tex \{ background:/, '气候只换变量,不再单独写一份 .look-tex 背景')
})

test('故事流里的「继续故事」:玩的时候不可见不可点(不是灰掉的死按钮),玩完淡入;只用过渡', () => {
  const wxml = playWxml()
  assert.doesNotMatch(wxml, /wx:elif="\{\{playKit\.readyForBase && advancedPlay\.show\}\}"/)
  // 2026-11-24 业主:不留「继续故事」钮 —— 玩完点玩法区任意处回故事(onKitAreaTap → continueStoryGame)
  assert.doesNotMatch(wxml, /chfull__continue/)
  assert.match(wxml, /item\.kind === 'kit'\}\}" class="chfull__kit kit-tapsurface" catchtap="onKitAreaTap"/)
  const wxss = read('pages/play/index.wxss')
  assert.doesNotMatch(wxss, /chfull__continue/)
})

test('高级玩法面板:底栏不再是灰掉的「先完成上面的玩法」,玩完才升起继续钮;故事流里说「继续故事」', () => {
  const wxml = read('pages/play/components/advanced-game/index.wxml')
  assert.doesNotMatch(wxml, /先完成上面的玩法/)
  assert.match(wxml, /class="ag__footer \{\{state\.readyForBase \? 'is-ready' : ''\}\}/)
  assert.match(wxml, /\{\{continueLabel \|\| '继续基础任务'\}\}/)
  const wxss = read('pages/play/components/advanced-game/index.wxss')
  assert.match(wxss, /\.ag__footer:not\(\.is-ready\) \{ transform: translateY\(100%\); opacity: 0; pointer-events: none; \}/)
  const def = loadComponent('pages/play/components/advanced-game/index.js')
  assert.equal(def.properties.continueLabel.value, '')
  assert.equal(def.properties.reducedMotion.value, false)
  assert.match(playWxml(), /<cy-advanced-game id="advancedGame"[^>]*reduced-motion="\{\{reducedMotion\}\}"/)
  assert.match(playWxml(), /<cy-advanced-game id="advancedGame"[^>]*continue-label="\{\{chapterFull \? '继续故事' : ''\}\}"/)
})

test('结果屏:作者反馈一句(原型 .gres__t)、「X会记住这件事」留着,点一下先淡出(≤240ms)再回故事;减弱动态直接收', async () => {
  const def = loadComponent('pages/play/components/play-verdict/index.js')
  assert.equal(def.properties.remember.value, '')
  assert.equal(def.properties.ctaLabel.value, '')
  const v = instance(def, { show: true, reducedMotion: false })
  v.onClose()
  v.onClose()   // 连点只抛一次
  assert.equal(v.data.leaving, true)
  assert.deepEqual(v.events, [])
  await new Promise((r) => setTimeout(r, 260))
  assert.deepEqual(v.events.map((e) => e.name), ['close'])
  const still = instance(def, { show: true, reducedMotion: true })
  still.onClose()
  assert.deepEqual(still.events.map((e) => e.name), ['close'])
  const wxml = read('pages/play/components/play-verdict/index.wxml')
  assert.match(wxml, /<view class="pv__remember" wx:if="\{\{remember\}\}">\{\{remember\}\}<\/view>/)
  // 2026-12-08 改:判对画原型的「继续」主钮(.pv__go,aria-hidden),点的仍是整屏;收尾说法仍并进判定屏自己的读屏标签
  assert.match(wxml, /closable \? '，轻点' \+ \(ctaLabel \|\| '继续'\) : ''/)
  assert.match(wxml, /<view class="pv__go" wx:if="\{\{kind === 'win'\}\}" aria-hidden="true"/)
  const wxss = read('pages/play/components/play-verdict/index.wxss')
  // 2026-12-08 改:原型 .gres__t 是界面字(500 14.5px/1.6),结果那句不再用故事手写字
  assert.match(read('pages/play/components/play-verdict/index.wxss'), /\.pv__text \{[^}]*font-weight: 500;\s*line-height: 1\.6;/)
  assert.match(wxss, /\.pv--closable \.pv__fill \{ background: var\(--pk-embed-bg, var\(--cy-color-bg-page\)\); \}/, '跟外观,没外观回落原暗底')
  assert.match(wxss, /\.pv \{ transition: opacity var\(--cy-motion-fade-swap\)/)
  const page = playWxml()
  assert.match(page, /<cy-play-verdict class="pk-lookhost \{\{lookClass\}\}"[^>]*remember="\{\{r5Verdict\.remember\}\}" cta-label="\{\{r5Verdict\.cta\}\}"/)
})

test('作者结果反馈带上角色信任那一句与「继续故事」', () => {
  const r5 = require('../../pages/play/utils/r5-player-runtime.js')
  const api = r5.methods()
  const page = { data: { chapterFull: true }, _castRemember: (ids) => (ids && ids.length ? '阿梅会记住这件事' : '') }
  assert.deepEqual(api._r5VerdictVoice.call(page, { trustChanged: ['c1'] }), { remember: '阿梅会记住这件事', cta: '继续故事' })
  assert.deepEqual(api._r5VerdictVoice.call({ data: { chapterFull: false } }, {}), { remember: '', cta: '继续' })
  assert.deepEqual(r5.data.r5Verdict, { show: false, kind: 'win', text: '', images: [], remember: '', cta: '' })
})

test('玩法开始弹窗:抬头 = 路线全程站序 + 章名小字;站名只在大标题写一次;说明与整屏台面的引子同一份', () => {
  const pops = require('../../pages/play/utils/play-stage-pops.js')
  const api = pops.methods()
  const page = { data: { nodes: NODES, chapter: { id: 9, name: '雾起' }, chapterParas: [{ kind: 'game', nodeId: 2 }], playKit: {} },
    _isStoryGame: () => true }
  page.setData = (patch) => Object.assign(page.data, patch)
  api.openKitStart.call(page, { currentTarget: { dataset: { origin: 'story', nodeid: 2 } } })
  assert.equal(page.data.kitStart.station, '第2站')
  assert.equal(page.data.kitStart.chapter, '雾起')
  assert.equal(page.data.kitStart.title, '外滩')
  assert.equal(page.data.kitStart.lede, '风从江面上吹过来。')
  const stage = read('pages/play/play-stage.wxml')
  assert.match(stage, /<text class="ks__t lk-title">\{\{kitStart\.station \|\| '玩法'\}\}<\/text><text class="ks__c lk-dim" wx:if="\{\{kitStart\.chapter\}\}">\{\{kitStart\.chapter\}\}<\/text>/)
})

test('玩法开始弹窗(实走 9914701 第 4 站):站卡角标第 4 站 ⇒ 抬头「第4站」+ 章名;标题只写一次;不再重复一行站名', () => {
  const pops = require('../../pages/play/utils/play-stage-pops.js')
  const api = pops.methods()
  const nodes = [
    { nodeId: 1, chapterId: 1, name: '1 · 开场', lat: 31, lng: 121, placeNum: 1 },
    { nodeId: 2, chapterId: 1, name: '2 · 第二站', lat: 31, lng: 121, placeNum: 2 },
    { nodeId: 3, chapterId: 2, name: '3 · 那算了', lat: 31, lng: 121, placeNum: 3 },
    { nodeId: 4, chapterId: 2, name: '4 · 这一拍怎样留下（量子晨 · 旧水塔外围）', gameTitle: '今晚轮到我们上场 · 第4关 这一拍怎样留下',
      lat: 31, lng: 121, placeNum: 4, photo: 'https://x/chapter2.jpg', hookText: '鼓点停了一下。' },
  ]
  // 2026-11-23:地点卡入口不再弹开始卡,这张卡只剩故事流入口(有「嵌入 / 全屏」可选)—— 同一站从故事流入口打开
  const page = { data: { nodes, chapter: { id: 2, name: '那算了' }, chapterParas: [{ kind: 'game', nodeId: 4 }], playKit: {} }, _isStoryGame: () => true }
  page.setData = (patch) => Object.keys(patch).forEach((k) => {   // 认「kitStart.coverIn」这种路径键,与小程序 setData 同
    const keys = k.split('.'); let o = page.data
    keys.slice(0, -1).forEach((x) => { o = o[x] })
    o[keys[keys.length - 1]] = patch[k]
  })
  api.openKitStart.call(page, { currentTarget: { dataset: { origin: 'story', nodeid: 4 } } })
  const ks = page.data.kitStart
  assert.equal(ks.station, '第4站', '与站卡角标同号,不是章内第 2 站')
  assert.equal(ks.chapter, '那算了')
  assert.equal(ks.title, '这一拍怎样留下', '不带路线名、不带第N关')
  assert.equal(ks.place, '', '地点行就是这一站本身:不再写第三遍')
  const shown = [ks.station, ks.chapter, ks.title, ks.lede, ks.place].join('|')
  assert.equal(shown.split('这一拍怎样留下').length - 1, 1, '站名只出现一次')
  assert.equal(ks.cover, 'https://x/chapter2.jpg', '站点自己没图:走兜底链给的章节图,不放放大镜插图')
  assert.equal(ks.coverIn, false)
  api.onKitCoverLoad.call(page); assert.equal(page.data.kitStart.coverIn, true, '图到了再淡入')
  api.onKitCoverError.call(page); assert.equal(page.data.kitStart.cover, '', '图挂了回插图,不留破图')
})

test('玩法开始弹窗封面:站点图 → 章节图 → 路线封面(页面 _stationPhotos);故事玩法借绑定地点;一张都没有才回插图', () => {
  const pops = require('../../pages/play/utils/play-stage-pops.js')
  assert.equal(pops.kitStartCover(null, { imgUrl: 'a.jpg,b.jpg' }, null), 'a.jpg')
  assert.equal(pops.kitStartCover(null, { imgUrl: '' }, { photo: 'place.jpg' }), 'place.jpg')
  const page = { _stationPhotos: () => ({ photo: 'route-cover.jpg' }) }
  assert.equal(pops.kitStartCover(page, { imgUrl: '' }, null), 'route-cover.jpg')
  assert.equal(pops.kitStartCover({ _stationPhotos: () => ({ photo: '' }) }, { imgUrl: '' }, null), '')
  const stage = read('pages/play/play-stage.wxml')
  assert.match(stage, /<view wx:if="\{\{kitStart\.cover\}\}" class="ks__cov"><image class="ks__cov-img [^"]*" src="\{\{img\.one\(kitStart\.cover\)\}\}" mode="aspectFill" bindload="onKitCoverLoad" binderror="onKitCoverError" \/><\/view>/)
  assert.match(stage, /<view wx:else class="ks__cov ks__cov--illus">/)
  const wxss = read('pages/play/play-stage.wxss')
  assert.match(wxss, /\.ks__cov-img \{[^}]*opacity: 0;[^}]*transition: opacity var\(--cy-motion-fade-swap\)/)
  assert.match(wxss, /\.ks__cov-img\.is-still \{ opacity: 1; transition: none; \}/)
})

test('真机 z37 Skyline:show 同值又设一遍(交答案后页面整体回写 playKit)不重放入场;由关到开才放', () => {
  const def = loadComponent('pages/playkit/components/play-stage/index.js')
  const stage = instance(def, {}, { selectOwnerComponent: () => ({ data: {}, selectOwnerComponent: () => ({ data: {} }) }) })
  const timers = []
  const ot = global.setTimeout, oc = global.clearTimeout
  global.setTimeout = (fn) => { timers.push(fn); return timers.length }
  global.clearTimeout = () => {}
  try {
    def.observers.show.call(stage, true)
    assert.equal(stage.data.peGo, 0, '开:入场起点')
    timers.splice(0).forEach((fn) => fn())
    assert.equal(stage.data.peGo, 1)
    assert.equal(stage.data.fullIn, false)
    def.observers.show.call(stage, true)
    assert.equal(stage.data.peGo, 1, '同值重设:零件不回到 opacity 0')
    assert.equal(stage.data.fullIn, false, '同值重设:整屏版式类不切')
    assert.equal(timers.length, 0, '不重排入场定时器')
    def.observers.show.call(stage, false)
    def.observers.show.call(stage, true)
    assert.equal(stage.data.peGo, 0, '关了再开:照常入场')
  } finally { global.setTimeout = ot; global.clearTimeout = oc }
})

test('真机 z40 抢稿:站没有站号 / 坐标时,抬头「第N站」取作者写在站名前的序号;站号 / 坐标 / 地点站照旧优先', () => {
  const g = require(path.join(ROOT, 'pages/play/utils/game-shell.js'))
  const nodes = [{ nodeId: 3, name: '3 · 99 号与“开天窗”' }, { nodeId: 5, name: '5 · x', placeNum: 7 }, { nodeId: 8, name: '8 · y', placeNodeId: 5 }, { nodeId: 9, name: '无序号' }]
  assert.equal(g.stationHead(nodes[0], {}, nodes).station, '第3站')
  assert.equal(g.stationHead(nodes[1], {}, nodes).station, '第7站', 'placeNum 优先')
  assert.equal(g.stationHead(nodes[2], {}, nodes).station, '第7站', '挂在地点站上:取地点站的号')
  assert.equal(g.stationHead(nodes[3], {}, nodes).station, '无序号', '没序号:照旧写站名')
})

test('真机 z42 Q91b / z39 Q85a:Skyline 整屏版式(skyFull → st--skyfull + scroll-view 体)开着就一直挂,不跟 2.8s 入场标志 fullIn;减弱动态也挂;关掉才撤;内嵌 / WebView 不挂', () => {
  const def = loadComponent('pages/playkit/components/play-stage/index.js')
  const host = { selectOwnerComponent: () => ({ data: {}, selectOwnerComponent: () => ({ data: {} }) }) }
  const timers = []; const ot = global.setTimeout, oc = global.clearTimeout
  global.setTimeout = (fn) => { timers.push(fn); return timers.length }; global.clearTimeout = () => {}
  try {
    const sky = instance(def, {}, Object.assign({ renderer: 'skyline' }, host))
    def.observers.show.call(sky, true)
    assert.equal(sky.data.skyFull, true)
    timers.splice(0).forEach((fn) => fn())   // 入场走完(fullIn 清掉)
    assert.equal(sky.data.fullIn, false)
    assert.equal(sky.data.skyFull, true, '入场后仍是整屏可滚版式')
    def.observers.show.call(sky, false)
    assert.equal(sky.data.skyFull, false, '关掉才撤')
    const rm = instance(def, { reducedMotion: true }, Object.assign({ renderer: 'skyline' }, host))
    def.observers.show.call(rm, true)
    assert.equal(rm.data.skyFull, true, '减弱动态也挂')
    const web = instance(def, {}, Object.assign({ renderer: 'webview' }, host))
    def.observers.show.call(web, true)
    assert.equal(web.data.skyFull, false, 'WebView 不挂')
  } finally { global.setTimeout = ot; global.clearTimeout = oc }
  const wxml = read('pages/playkit/components/play-stage/index.wxml')
  assert.match(wxml, /\{\{skyFull \? 'st--skyfull' : ''\}\}/)
  assert.match(wxml, /<scroll-view wx:if="\{\{skyFull\}\}" class="st__body" scroll-y type="list">/)
  assert.doesNotMatch(wxml, /_sky && fullIn/)
})

test('真机 z43 Q95b:Skyline 整屏稳态主钮进正常流(不再 fixed:scroll-view 里 Skyline 不画);WebView / 内嵌缺省不变', () => {
  const st = read('pages/playkit/components/play-stage/index.wxss')
  const rule = /\.st\.st--sky\.st--skyfull \{([^}]*)\}/.exec(st)[1]
  assert.match(rule, /--pk-btn-pos: relative;/)
  assert.doesNotMatch(rule, /--pk-btn-pos: fixed/)
  assert.match(rule, /--pk-btn-mx: var\(--cy-page-x\);/)
  assert.match(rule, /--pk-col-minh: calc\(100vh - 196rpx - env\(safe-area-inset-bottom\)\);/)
  const ps = read('pages/playkit/style/play-surface.wxss')
  assert.match(ps, /margin: var\(--pk-btn-mt, 0\) var\(--pk-btn-mx, 0\) var\(--pk-btn-mb, 0\);/, '缺省只有上边距,与原 margin-top 同值')
  assert.match(ps, /position: var\(--pk-btn-pos, absolute\);/, '整屏缺省(WebView)仍贴底')
})

test('真机 z44 Q97a:Skyline 整屏滚动时抬头区垫台面底色(st__band,高 = --pk-top,体之上、抬头之下);只在 Skyline 门下', () => {
  const wxml = read('pages/playkit/components/play-stage/index.wxml')
  assert.match(wxml, /<view wx:if="\{\{skyFull\}\}" class="st__band"[^>]*aria-hidden="true">(<view wx:if="\{\{worldBg\}\}" class="st__world">.*?<\/view><\/view>)?<\/view>\n[\s\S]*?<scroll-view wx:if="\{\{skyFull[^"]*\}\}" class="st__body/)
  const css = read('pages/playkit/components/play-stage/index.wxss')
  assert.match(css, /\.st--sky \.st__band \{ position: absolute; left: 0; right: 0; top: 0; height: var\(--pk-top, 120rpx\); z-index: 11; pointer-events: none; background: var\(--pk-stage-bg, var\(--bg\)\);/)
  assert.match(css, /\.st--sky\.st--fulllook \.st__band \{ background: var\(--pk-stage-bg, var\(--lk-bg, var\(--bg\)\)\); \}/)
  assert.match(css, /\.st__head \{[^}]*z-index: 12;/, '抬头在垫底之上')
})
