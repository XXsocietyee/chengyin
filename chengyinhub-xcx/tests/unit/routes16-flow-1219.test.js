'use strict'
// routes16(2026-12-19 十六条城市路线走查 + 红米 Note 13 Pro+ 真机)flow 车道:跑团流程与画面
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.resolve(__dirname, '../..')
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')

test('K8 章末一行「轻点 · 去下一站 X / 下一章」:不是按钮组件,复用 .nxd 行,点它与点屏同一出口', () => {
  const w = read('pages/play/index.wxml')
  const row = w.match(/<view wx:if="\{\{!\(\(dice\.end \|\| dice\.plain\) && allDone\) && !chapter\.ending && !isPreview && chapterParas\.length <= paraLimit && plim\.end\(chapterParas\)\}\}" class="nxd"[^>]*catchtap="onStoryDone"[^>]*>([\s\S]*?)<\/view><\/view>/)
  assert.ok(row, '章末提示行')
  assert.match(row[1], /轻点 · \{\{nextNode\.name \? '去下一站 ' \+ nextNode\.name : '下一章'\}\}/)
  assert.doesNotMatch(row[0], /cy-btn/)
})

test('K12 结局「继续」每个外观都是白药丸;本局档案眉标提亮;纸本 / 末世岔路卡取本外观弹层底', () => {
  const css = read('pages/play/play-stage.wxss')
  assert.match(css, /\.pv-ending--run \.pv-ending__go \{ background: #FFFFFF; color: #072B15; \}/)
  assert.doesNotMatch(css, /pv-ending__go \{ background: var\(--lk-ink/)
  assert.match(css, /\.look--paper \.lk-popwrap--branch \.bp__b, \.look--survival \.lk-popwrap--branch \.bp__b \{ --gk-pop-card: var\(--gk-card\); /)   // 1219 R6 BUG-13:取玩法卡底,与玩法墨色成对
  assert.match(read('pages/play/index.wxss'), /\.life-arc__h\{ display:block; font-size:26rpx; letter-spacing:6rpx; color:rgba\(255,255,255,\.8\); \}/)
})

test('N3 重新定位 / 开局重取:「正在定位」+ 高精度最多等 8 秒,成功失败都先收起', () => {
  const js = read('pages/play/index.js')
  assert.match(js, /cyLoading\.show\('正在定位'\);[^\n]*\n\s*wx\.getLocation\(\{ type: 'gcj02', isHighAccuracy: true, highAccuracyExpireTime: 8000,/)
  const once = read('pages/play/utils/play-location-once.js')
  assert.match(once, /cyLoading\.show\('正在定位'\);[\s\S]{0,200}highAccuracyExpireTime: 8000,\n\s*success: \(loc\) => \{\n\s*cyLoading\.hide\(\);/)
  assert.match(once, /fail: \(\) => \{ cyLoading\.hide\(\);/)
})

test('N4 游玩页断网条:订阅 app.networkStatus,onUnload 退订,顶栏下挂既有 cy-offline-banner', () => {
  const js = read('pages/play/index.js')
  assert.match(js, /this\._offNet = getApp\(\)\.networkStatus && getApp\(\)\.networkStatus\.subscribe\(/)
  assert.match(js, /if \(this\._offNet\) \{ this\._offNet\(\); this\._offNet = null; \}/)
  assert.match(read('pages/play/play-topbar.wxml'), /<view wx:if="\{\{netOff\}\}"[^>]*pointer-events:none"><cy-offline-banner /)
  assert.equal(JSON.parse(read('pages/play/index.json')).usingComponents['cy-offline-banner'], '/components/cy/offline-banner/index')
})

test('真机 2:桌面完成不报距离;「距离」格只在有读数时出,滚动值为空时用原值', () => {
  const pops = require('../../pages/play/utils/play-stage-pops.js')
  const api = pops.methods()
  const node = { lat: 31, lng: 121, distText: '150.3 公里', businessTime: '09:00-18:00' }
  const desk = Object.assign({ _deskStart: () => true, _distText: () => '150.3 公里' }, api)
  const f = desk._sheetFacts(node)
  assert.equal(f.distText, '')
  assert.equal(f.walkText, '')
  assert.equal(f.hoursText, '09–18')
  const w = read('pages/play/index.wxml')
  assert.match(w, /<view wx:if="\{\{sheet\.node\.distText\}\}"><text class="sheet-dist__n lk-num">\{\{sheetShown && sheetShown\.dist \? sheetShown\.dist : sheet\.node\.distText\}\}<\/text><text class="sheet-dist__k">距离<\/text>/)
})

test('K16b 类型告警:shellHead 给 null、proto-pop 标题给空串', () => {
  const w = read('pages/play/index.wxml')
  assert.match(w, /shell-head="\{\{playKit\.head \|\| null\}\}"/)
  assert.match(w, /kicker="出发前" title="\{\{briefGreet\.name \|\| ''\}\}"/)
})

// ---- 真机二轮(红米 Note 13 Pro+,0d8d22b4)----

test('F-R2-1 桌面完成整局不报距离:开局后(已有完成站,开局方式不再可选)仍认本局 DESK;服务端记的 DESK 同样', () => {
  const rsm = require('../../pages/play/utils/run-start-mode.js')
  const page = Object.assign({ data: { mode: 1, nodes: [{ done: true }] }, _sessionKey: () => 's1', _startLocationNeeded: () => false }, rsm.methods())
  page._startChoice = { sessionKey: 's1', startMode: 'DESK' }
  assert.equal(page._startModesAvailable(), false)
  assert.equal(page._deskStart(), true, '后面的站也按桌面完成')
  assert.deepEqual(page._startModeParams(), {}, '开局参数只在开局那一下带')
  page._startChoice = { sessionKey: 'old', startMode: 'DESK' }
  assert.equal(page._deskStart(), false, '换局作废')
  page._noteRunStart({ runStartMode: 'desk' })
  assert.equal(page._deskStart(), true, '重进页面读 /nodes 的 runStartMode')
  page._noteRunStart({})
  page._startChoice = { sessionKey: 's1', startMode: 'ALT', altStationId: '9' }
  assert.equal(page._deskStart(), false)
})

test('F-R2-2 / F-R2-3 正文证据图收在栏内不裁不倾斜;章末「轻点」行压在图上面', () => {
  const w = read('pages/play/index.wxml')
  const heroes = w.match(/<view wx:elif="\{\{item\.kind === 'image' && lookOn\}\}" class="hero hero--fit"[^>]*><image class="chfull__cover hero__img"[^>]*mode="widthFix"/g) || []
  assert.equal(heroes.length, 2, '当前章与前几章两处')
  assert.match(w, /item\.kind === 'cover'[^>]*><image class="chfull__cover hero__img"[^>]*mode="\{\{lookOn \? 'aspectFill'/, '章首封面照旧')
  const css = read('pages/play/index.wxss')
  assert.match(css, /\.chfull\.is-proto \.hero\.hero--fit \{ margin: 12rpx 0 65rpx; \} \.chfull\.is-proto \.hero--fit \.hero__img \{ height: auto; transform: none; -webkit-mask-image: none; mask-image: none; \}/)
  assert.match(read('pages/play/utils/wxs/story-lines.wxs'), /if \(hs\[j\]\.hasClass && hs\[j\]\.hasClass\('hero--fit'\)\) continue;/)
  assert.match(w, /class="nxd" style="position:relative;z-index:2;margin:var\(--cy-space-8\) var\(--cy-space-6\) 0" catchtap="onStoryDone"/)
})

test('F-R2-4 猜数字只在整屏时改顶栏;内嵌时罗盘 / 圆钮不跳进胶囊行', () => {
  const w = read('pages/play/index.wxml')
  const FS = 'advancedPlay.show && playKit.kit && playKit.show && !playKit.card'
  assert.ok(w.includes("{{" + FS + " && playKit.kit.type === 'estimate' ? 'is-kitq' : ''}}"))
  assert.ok(w.includes("style=\"{{" + FS + " && playKit.kit.type === 'estimate' ? 'padding-top:' + chrome.kitTop"))
  assert.ok(w.includes("<view class=\"fx-story__kitq\" wx:if=\"{{" + FS + " && playKit.kit.type === 'estimate' && playKit.kit.title}}\">"))
  assert.doesNotMatch(w, /\{\{advancedPlay\.show && playKit\.kit\.type === 'estimate'/)
})

test('F-R2-5 开场飞越没片子给 {},不给 null', () => {
  const fly = read('pages/play/utils/play-fly.js')
  assert.match(fly, /video: \(L\.video && FV\.clip\(this\._flyVideoBase, this\.data\.topicId, look\)\) \|\| \{\},/)
  assert.doesNotMatch(fly, /video: L\.video \? [^\n]*: null/)
})

test('F-R2-6 开场页简介剥掉开头的【…】营销标签,其余保留', () => {
  const js = read('pages/play/index.js')
  const hits = js.match(/topicDesc: String\(d\.topicDesc \|\| ''\)\.replace\(\/\^\\s\*【\[\^】\]\*】\\s\*\/, ''\),/g) || []
  assert.equal(hits.length, 2)
  const strip = (s) => String(s || '').replace(/^\s*【[^】]*】\s*/, '')
  assert.equal(strip('【★★ 电影剧情 · 含吴山登山步道 · 单人独立可通关】 一幅画,三代人。'), '一幅画,三代人。')
  assert.equal(strip('一幅画【不剥】'), '一幅画【不剥】')
  assert.equal(strip(null), '')
})

// ---- 三轮(1.06z20)----

test('F-R3-1 P0 + z49 Q107c + r17 #6:拒了定位、没码可扫 → 先问「按桌面完成?」(开始 / 再想想);有站点码 → 「换个方式开局」表,开启定位排第一', () => {
  const stub = (rel, exports) => { const p = require.resolve(path.join(ROOT, rel)); const saved = require.cache[p]; require.cache[p] = { id: p, filename: p, loaded: true, exports }; return () => { if (saved) require.cache[p] = saved; else delete require.cache[p] } }
  const toasts = []
  const modals = []
  const undo = [stub('utils/toast.js', (t) => toasts.push(t)), stub('utils/modal.js', { show(o) { modals.push(o) } })]
  const modPath = path.join(ROOT, 'pages/play/utils/run-start-mode.js')
  delete require.cache[modPath]
  const rsm = require(modPath)
  const locOnce = { isStaleFix: () => false }
  // 真的 onArriveTap 源码(index.js),只换掉它用到的模块变量
  const src = read('pages/play/index.js')
  const body = src.slice(src.indexOf('  onArriveTap() {'), src.indexOf('\n  onScanArrive() {'))
  const onArriveTap = new Function('locOnce', 'return ({' + body.replace(/,\s*$/, '') + '}).onArriveTap')(locOnce)
  try {
    const sent = []
    let located = 0, offered = 0, enabled = 0, pending = null
    const make = (codes) => Object.assign({
      data: Object.assign({ mode: 1, isPreview: false, isMock: false, gpsOk: false, nodes: [{ nodeId: 1, done: false, lat: 30, lng: 120 }] }, rsm.data),
      setData(p) { Object.assign(this.data, p) },
      _sessionKey: () => 'k1',
      _playLocationDeclined: true,
      _hasStationCodes: () => codes,
      _startLocationNeeded() { return !this.data.nodes.some((n) => n.done) },
      _arriveTarget() { return this.data.nodes[0] },
      _isStoryGame: () => false,
      _startTooFar: () => '150.3 公里',
      _startRefusal() { offered++ },
      _locateThen() { located++ },
      _setPendingStart(fn) { pending = fn },
      onEnableLocation() { enabled++ },
      arrive(id) { sent.push({ id, params: this._startModeParams() }) },
      onArriveTap,
    }, rsm.methods())

    // z25(review-1221 P1-10 / z49 Q107c):没码可扫 → 先问(奖励变少),不悄悄改成桌面完成
    const page = make(false)
    page.onArriveTap()
    assert.equal(sent.length, 0, '没点「开始」不到达'); assert.equal(located, 0, '不再落进「开启定位」死循环')
    assert.equal(modals.length, 1); assert.match(modals[0].content, /只得探索值与徽章/, '告诉玩家奖励口径'); assert.equal(modals[0].confirmText, '开始')
    page.onArriveTap(); assert.equal(modals.length, 1, '问着的时候再点不重复弹')
    modals[0].success({ confirm: true })
    assert.deepEqual(sent, [{ id: 1, params: { startMode: 'DESK' } }], '到达带 startMode=DESK(服务端 DESK 开局不要定位)')
    assert.equal(located, 0); assert.equal(offered, 0, '不按「离起点太远」拦')
    assert.equal(page._deskStart(), true, '之后整局按桌面完成(不报距离)')
    page.onArriveTap(); assert.equal(modals.length, 1, '选过「开始」:到达不再问第二次')
    assert.equal(toasts.length, 0)
    const think = make(false); think.onArriveTap(); modals[1].success({ confirm: false })
    assert.equal(sent.length, 2, '「再想想」不到达'); assert.equal(think._deskStart(), false)

    // r17 #6:有站点码的路线不问桌面完成 → 走 _locateThen(问过没开 → _locationDeclinedToast → 换个方式开局)
    const scan = make(true)
    scan.onArriveTap()
    assert.equal(located, 1); assert.equal(sent.length, 2); assert.equal(scan._deskStart(), false)
    assert.equal(scan._offerStartModes(), true)
    assert.deepEqual(scan.data.startModeSheetItems, ['我已在现场 · 开启定位', '桌面完成 · 只得探索值与徽章'])
    scan.onStartModeSelect({ detail: { index: 0 } })
    assert.equal(enabled, 1, '选「开启定位」= 走开启定位(系统拒过就去设置)')
    assert.equal(typeof pending, 'function', '拿到定位后接着到达')
    // 玩家明确选桌面完成(确认后)才按桌面完成开局
    const nm = modals.length
    scan._offerStartModes()
    scan.onStartModeSelect({ detail: { index: 1 } })
    assert.equal(modals.length, nm + 1)
    scan._startTooFar = () => ''
    modals[nm].success({ confirm: true })
    assert.deepEqual(sent[2], { id: 1, params: { startMode: 'DESK' } })
    assert.equal(scan._deskStart(), true)

    const asked = make(false)   // 还没拒(没问过 / 开着定位等):不改
    asked._playLocationDeclined = false
    asked.onArriveTap()
    assert.equal(asked._deskStart(), false)
    assert.equal(asked._offerStartModes(), true)
    assert.deepEqual(asked.data.startModeSheetItems, ['桌面完成'], '没拒过定位不出「开启定位」')
    assert.equal(asked._offerStartModes(null, true), true)
    assert.deepEqual(asked.data.startModeSheetItems, ['导航去起点', '桌面完成'], '开局拦截弹窗的「换个方式」:导航排第一')
  } finally { undo.forEach((u) => u()); delete require.cache[modPath] }
})

test('F-R3-2 首页「我的票夹」冷启动第一下就有反馈:先出加载(带遮罩),成功 / 失败都收;开屏淡出时先卸视频层(原生层不认 pointer-events)', () => {
  const js = read('pages/index/index.js')
  assert.match(js, /goTickets\(\) \{ if \(this\._goT\) return; this\._goT = 1; cyLoading\.show\(\); const end = \(\) => \{ this\._goT = 0; cyLoading\.hide\(\); \}; wx\.navigateTo\(\{ url: '\/subpackageMember\/signup\/index', success: end, fail: \(\) => \{ end\(\); cyToast\('网络不好，再点一次'\); \} \}\); \}/)
  assert.match(js, /else this\.setData\(\{ splashOut: true, splashVideo: false \}\);/)
})

test('F-R3-3 旅程手记:没有可读全文的「第 N 站 · 已抵达」行不给箭头、不接点按;有全文的照旧打开', () => {
  const js = read('pages/play/index.js')
  assert.match(js, /seg\.shut = !!seg\.locked \|\| !paras\.join\(''\)\.trim\(\); return seg;/)
  const w = read('pages/play/index.wxml')
  assert.match(w, /bindtap="\{\{item\.shut \? 'noop' : 'openStory'\}\}"/)
  assert.match(w, /aria-role="\{\{item\.shut \? 'text' : 'button'\}\}" aria-label="\{\{item\.shut \? item\.label :/)
  assert.match(w, /hover-class="\{\{item\.shut \? 'none' : 'cy-pressed'\}\}"/)
  assert.match(w, /<view class="darr jkv__go" wx:if="\{\{!item\.shut\}\}"><\/view>/)
})

// ---- 四轮(安卓返回键:站点卡 / 题里直接退回票夹)----

test('F-R4 站点卡、弹层玩法、老任务页都有返回守卫:站点卡按返回 = 关卡,玩法里按返回 = 关回故事;整页「回到主题列表？」照旧给它们让位', () => {
  const w = read('pages/play/index.wxml')
  const guards = [...w.matchAll(/<cy-back-guard show="\{\{([^}]*)\}\}" bind:back="(\w+)" \/>/g)].map((m) => ({ cond: m[1], back: m[2] }))
  const by = (back) => guards.find((g) => g.back === back)
  assert.ok(by('closeSheet'), '站点卡')
  assert.equal(by('closeSheet').cond, 'sheet.show', '站点卡先挂;从卡上开的玩法守卫后挂、在最上层,收了玩法再落回卡')
  assert.equal(by('onAdvancedClose').cond, "advancedPlay.show && !advancedPlay.inline && !playKit.show && screen !== 'gamePlay'")
  assert.equal(by('closeGame').cond, "screen === 'gamePlay'")
  // 整页守卫让位的每一种「别的层开着」,现在都有人接:站点卡 / 弹层玩法 / 老任务页 / 整屏玩法
  const leave = by('openLeaveConfirm').cond
  ;['!sheet.show', '!(advancedPlay.show && !advancedPlay.inline)', "screen !== 'gamePlay'", '!playKit.show'].forEach((c) => assert.ok(leave.includes(c), c))
  assert.equal(by('onGameStageBack').cond, "playKit.show || (journeyCheck.show && journeyCheck.present !== 'inline')")
  const js = read('pages/play/index.js')
  ;['closeSheet', 'onAdvancedClose', 'closeGame'].forEach((m) => assert.match(js, new RegExp('\\n  ' + m + '\\(')))
})

test('F-R4 构建号:app.js onLaunch 装完更新管理器后打印一行固定字面量(console 门禁只许固定标签)', () => {
  assert.match(read('app.js'), /onLaunch\(e\) \{\n    installUpdateManager\(this, wx\);\n    console\.info\('\[build\] 1\.06z[0-9]+'\);/)
})

// ---- 五轮 ----

test('F-R5a 整页守卫不再给章节封面 / 章节门、路线飞越卡、结算页让位;大图 / 相册按返回 = 关这一层', () => {
  const w = read('pages/play/index.wxml')
  const guards = [...w.matchAll(/<cy-back-guard show="\{\{([^}]*)\}\}" bind:back="(\w+)" \/>/g)].map((m) => ({ cond: m[1], back: m[2] }))
  const by = (back) => guards.find((g) => g.back === back)
  assert.equal(by('closeHeroPic').cond, 'heroBox.show')
  assert.equal(by('closeAlbum').cond, 'album.show')
  const leave = by('openLeaveConfirm').cond
  ;['chapterGate', 'routeFly', 'showFinish'].forEach((c) => assert.ok(!leave.replace('!(showFinish && finale.show)', '').includes(c), c))   // BUG-21:纪念卡有自己的守卫
  assert.match(w, /<proto-pop class="\{\{lookClass\}\}" wx:if="\{\{leavePop\.show \|\| leavePop\.keep\}\}" style="position:relative;z-index:135"/, '确认框 z135 压在章节门 130 / 飞越 133 / 结算 119 之上')
})

test('F-R5b 恢复滚动后点中目标过期:点的位置上没有图 → 不开大图,按章末那一行走', () => {
  const look = require('../../pages/play/utils/play-look.js')
  const api = look.methods()
  let rects = []
  global.wx = { createSelectorQuery: () => ({ selectAll: () => ({ boundingClientRect: () => ({ exec: (cb) => cb([rects]) }) }) }) }
  try {
    let done = 0
    const page = Object.assign({ data: { lookOn: true, heroBox: { show: false } }, setData(p) { Object.assign(this.data, p) }, onStoryDone() { done++ } }, api)
    const tap = (y) => page.openHeroPic({ target: { dataset: { hero: 'h.jpg' } }, detail: { y } })
    rects = [{ top: 100, bottom: 400 }]
    assert.equal(tap(700), true)
    assert.equal(done, 1, '点的是图下面那一行')
    assert.equal(page.data.heroBox.show, false)
    assert.equal(tap(200), true)
    assert.equal(page.data.heroBox.show, true, '真点在图上照常开大图')
  } finally { delete global.wx }
})

test('F-R5c 纪念卡「一次答对」:玩法站一次过关记进本局存档(重进还在)∪ 服务端满分站;判错重来 / 用过提示的不算', () => {
  const store = {}
  global.wx = { getStorageSync: (k) => store[k], setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)) }, removeStorageSync: (k) => { delete store[k] } }
  try {
    const fly = require('../../pages/play/utils/play-fly.js')
    let kit = {}
    const page = Object.assign({}, fly.methods(), { _kit: () => kit, _runSessionScope: () => ({ memberId: '1', topicId: '9', routeSessionId: '77' }),
      data: { nodes: [{ nodeId: 1 }, { nodeId: 2 }, { nodeId: 3 }, { nodeId: 4, puzzleScore: 100 }, { nodeId: 5, puzzleScore: 70 }] } })
    kit = { attempts: 1 }; page._noteFirstTry({ nodeId: 1 })
    kit = {}; page._noteFirstTry({ nodeId: 2 })                       // 分支 / 没有次数的玩法:一次就过
    kit = { attempts: 2 }; page._noteFirstTry({ nodeId: 3 })          // 判错重来
    kit = { attempts: 1, failureSeq: 1 }; page._noteFirstTry({ nodeId: 5 })
    page._noteFirstTry({ nodeId: 1 })
    assert.equal(page._firstTryCount(), 3, '1、2 一次过关 + 4 满分')
    const again = Object.assign({}, fly.methods(), { _runSessionScope: page._runSessionScope, data: page.data })
    assert.equal(again._firstTryCount(), 3, '重进还在')
  } finally { delete global.wx }
  const js = read('pages/play/index.js')
  assert.match(js, /this\._noteFirstTry\(node\); const context = \{ owner: this\._boundPlayOwner\(\)/)
})

test('BUG-9 故事流里的玩法展开在玩时「边走边听」胶囊收起,不压「确认顺序」;还只是一张入口卡时照旧留着(1.06 安卓)', () => {
  const w = read('pages/play/index.wxml')
  const pill = w.match(/<cy-walk-player [^>]*wx:if="\{\{([^}]*)\}\}"/)
  assert.ok(pill)
  assert.ok(pill[1].includes('!(playKit.kit && !playKit.card)'))
  assert.ok(pill[1].includes('!(advancedPlay.show && !playKit.kit && !advancedPlay.inline)'))
})

test('F-R5d 换章:先单放「第 N 章完成」,点了才起章间骑行(路线卡)→ 章门;同一章只放一次', async () => {
  // 飞越组件在 playkit 分包:按小程序的 require 载入(带 require.async),等它到了再换章
  const file = path.join(ROOT, 'pages/play/utils/play-fly.js'), req = (p) => require(path.resolve(path.dirname(file), p)), mod = { exports: {} }
  req.async = (p) => Promise.resolve().then(() => req(p))
  new Function('module', 'exports', 'require', fs.readFileSync(file, 'utf8'))(mod, mod.exports, req)   // eslint-disable-line no-new-func
  await new Promise((r) => setImmediate(r))
  const fly = mod.exports
  const api = fly.methods()
  const order = []
  const page = Object.assign({}, api, {
    data: { chapter: { id: 3 }, chapterCards: [{ id: 2, title: '箭头的主人' }, { id: 3, title: '三' }], nodes: [{ nodeId: 1, chapterId: 2, done: true }, { nodeId: 2, chapterId: 3, done: false }], reducedMotion: false, routeFly: { show: false }, storyIntro: { show: false } },
    setData(p, cb) { Object.assign(this.data, p); if (cb) cb() },
    _runSessionScope: () => ({ routeSessionId: '' }), _gateElapsed: () => '08:37', _gateStatusBar() {},
    _chapterOrd: () => 2, _legOrd: 1, _doneAtOpen: [],   // z27:这次进页后才走完上一章
    _layoutNow: () => ({}), _legStart() { order.push('leg'); return true },
    _revealChapterAfterLeg() { order.push('gate') },
  })
  assert.equal(page._beginChapterLeg(), true)
  assert.deepEqual(order, [], '先放完成屏,骑行还没起')
  assert.equal(page.data.chapterGate.endOnly, true)
  assert.equal(page.data.chapterGate.endInfo.kicker, '第 1 章完成')
  page._chapterEndThen()
  assert.deepEqual(order, ['leg'])
  assert.equal(page._chapterEndFirst(() => {}), false, '同一章不再放')
  const w = read('pages/play/index.wxml')
  assert.match(w, /end-only="\{\{!!chapterGate\.endOnly\}\}"/)
  const cf = read('pages/playkit/components/chapter-flip/index.js')
  assert.match(cf, /if \(this\._stage === 'end' && this\.data\.endOnly\) \{ this\._continue\(\); return; \}/)
  assert.match(read('pages/playkit/components/chapter-flip/index.wxml'), />轻点 · 去下一站 \{\{endCard\.next\}\}</, '完成屏写明点一下去哪')
  assert.match(read('pages/play/index.js'), /if \(this\.data\.chapterGate\.endOnly\) return this\.setData\(\{ chapterGate: \{ show: false \} \}, this\._chapterEndThen\);/)
})

test('Q91c 本局第一张「第 N 章完成」不被当成老存档跳过:进页时已走完的站在路线首次下发时记,不在第一次换章时才取', () => {
  const fly = require('../../pages/play/utils/play-fly.js')
  const api = fly.methods()
  const nodes = [{ nodeId: 1, chapterId: 2, done: false }, { nodeId: 2, chapterId: 3, done: false }]
  const page = Object.assign({}, api, {
    data: { chapter: { id: 2 }, chapterCards: [{ id: 2, title: '箭头的主人' }, { id: 3, title: '三' }], nodes, reducedMotion: false },
    setData(p, cb) { Object.assign(this.data, p); if (cb) cb() },
    _runSessionScope: () => ({ routeSessionId: '' }), _gateElapsed: () => '08:37', _gateStatusBar() {}, _gateLook: () => null,
  })
  page._bootDone(nodes)   // 进页:第一章还没走完
  page.data.nodes = [{ nodeId: 1, chapterId: 2, done: true }, { nodeId: 2, chapterId: 3, done: false }]   // 本局走完第一章
  page.data.chapter = { id: 3 }
  assert.equal(page._chapterEndFirst(() => {}), true, '本局走完的上一章照放完成屏')
  assert.equal(page.data.chapterGate.endOnly, true)
  const old = Object.assign({}, api, { data: { chapter: { id: 3 }, chapterCards: page.data.chapterCards, nodes: page.data.nodes }, setData: page.setData, _runSessionScope: page._runSessionScope, _gateElapsed: page._gateElapsed, _gateStatusBar() {}, _gateLook: () => null })
  old._bootDone(old.data.nodes)   // 进页时上一章已走完(老存档)
  assert.equal(old._chapterEndFirst(() => {}), false, '老存档不补放')
  const js = read('pages/play/index.js')
  assert.equal((js.match(/that\._bootDone\(nodes\); that\._fillStationPhotos\(/g) || []).length, 2, '两条路线下发路径都在首次下发时记')
})

test('z46 业主 iPhone 圣诞颂歌结局章点到底不收尾:Skyline scrollHeight 是估值,同一章近末尾再点位置没动也算到底', () => {
  const js = read('pages/play/index.js')
  assert.match(js, /const key = \(this\.data\.chapter \|\| \{\}\)\.id \+ ':' \+ Math\.round\(box\.scrollTop\), now = Date\.now\(\);/)
  assert.match(js, /const stuck = key === this\._tapKey && now - this\._tapAt > 300 && box\.scrollTop \+ 2 \* box\.height >= box\.scrollHeight;/, '同一章、隔 300ms、离估计末尾一屏内')
  assert.match(js, /const atBottom = stuck \|\| box\.scrollTop \+ box\.height >= box\.scrollHeight - 48;\n\s*if \(atBottom && endReady\) \{ this\.continueChapterStory\(\); return; \}/)
})

test('业主 12-21 西安 / 上海圣诞颂歌:章在未完成的树站截断时,故事流末尾留那一站的站卡(有坐标也留,不自动铺开)', () => {
  const js = read('pages/play/index.js')
  assert.match(js, /\} else if \(n && this\._isStoryGame\(n\)\) \{\n\s*const entry = Object\.assign\(storyGameEntry\(n, curMood\), \{ auto: true \}\);\n\s*items\.push\(entry\);\n\s*\} else if \(n && this\.data\.carol && !readOnly\) items\.push\(storyGameEntry\(n, curMood\)\);/)
  assert.match(read('pages/play/index.wxml'), /<view wx:elif="\{\{item\.kind === 'game'\}\}" class="chfull__game-cue"[^>]*catchtap="openKitStart"/, '站卡点一下走到站流程')
})

test('12-21 热修:点圣诞树站卡 /「我已到达」走地图同一张到站半屏(openSheet),不进 startStoryGame(有坐标的站在那里直接 return)', () => {
  const pops = read('pages/play/utils/play-stage-pops.js')
  const i = pops.indexOf('if (this.data.carol || (entry && entry.sheet)) return this.openSheet(node);')
  const j = pops.indexOf("if (!entry || !this._isStoryGame(node) || node.done || /拍/.test(kitTypeLabel(node))) { this.startStoryGame(e); return; }")
  assert.ok(i > 0 && j > i, '圣诞颂歌先分流到 openSheet,再轮到故事玩法入口')
})

test('真机 Q104a 圣诞颂歌:点树站卡后故事流里出「拍照审核」入口卡时左上故事返回照常在、点它收回入口卡;站卡卡钩里的整句不当标签(描述空才用它)', () => {
  const back = read('pages/play/index.wxml').split('\n').find((l) => l.includes('class="rd-back cyb'))
  assert.match(back, /\(!\(playKit\.show && !playKit\.pop\) \|\| playKit\.card\)/, '入口卡在流里时故事返回照常在(同一时刻只有这一枚返回)')
  assert.match(read('pages/play/utils/play-look.js'), /if \(!leg && this\._passBackContinue && this\._passBackContinue\(\)\) return;[^\n]*\n\s*if \(!leg && this\.data\.chapterFull && this\.data\.playKit\.show && this\.data\.playKit\.card\) \{ this\.closePlayKit\(\); return; \}/, '故事返回在入口卡时 = 收回入口卡回故事')
  const xp = read('pages/play/utils/xmas-play.js')
  assert.match(xp, /else if \(\/\[。，：；！？\]\/\.test\(ln\)\) line = line \|\| ln; else if \(!tags\.length\) parseTags\(ln\)/)
  assert.match(xp, /say: String\(n\.description \|\| ''\)\.split\('\\n'\)\[0\] \|\| line,/)
})

test('F-R5e 线性路线(末日寒冬 LINEAR):还没轮到的站卡上写「先完成：当前站」+ 去那一站,不给开始玩法;当前站 / 已完成站照旧', () => {
  const pops = require('../../pages/play/utils/play-stage-pops.js')
  const api = pops.methods()
  const nodes = [{ nodeId: 9915136, name: '加油站', done: false }, { nodeId: 9915138, name: '冷库', done: false }, { nodeId: 9915130, name: '旧桥', done: true }]
  const page = Object.assign({}, api, { data: { nodes }, _routeState: { routeMode: 'LINEAR', currentNodeId: 9915136 }, _distText: () => '' })
  const later = page._sheetFacts(nodes[1])
  assert.equal(later.ahead, '加油站')
  assert.equal(page._sheetFacts(nodes[0]).ahead, '', '当前站')
  assert.equal(page._sheetFacts(nodes[2]).ahead, '', '已完成站可回看')
  page._routeState = { routeMode: 'BRANCH_GRAPH', currentNodeId: 9915136 }
  assert.equal(page._sheetFacts(nodes[1]).ahead, '', '只管线性路线')
  const w = read('pages/play/index.wxml')
  const i = w.indexOf('<block wx:elif="{{sheet.node.ahead}}">'), j = w.indexOf('<block wx:elif="{{sheet.node.hasGame}}">')
  assert.ok(i > 0 && i < j, '先于「开始任务」那一支')
  assert.match(w.slice(i, j), /先完成：\{\{sheet\.node\.ahead\}\}[\s\S]*bindtap="continueNext">去这一站/, '去这一站 = 收卡、地图移到当前站(线性路线的 nextNode)')
  assert.match(read('pages/play/index.js'), /const node = this\.data\.sheet\.node;\n    if \(!node \|\| node\.ahead\) return;/)
})

test('F-R5f 首站开局闸:定位开着但还没拿到第一次读数 → 先取一次(正在定位,最多 8 秒)再开玩法;取不到也只试一次,照旧交服务端判', () => {
  const stub = (rel, exports) => { const p = require.resolve(path.join(ROOT, rel)); const saved = require.cache[p]; require.cache[p] = { id: p, filename: p, loaded: true, exports }; return () => { if (saved) require.cache[p] = saved; else delete require.cache[p] } }
  const shown = []
  const undo = [stub('utils/loading.js', { show: (t) => shown.push(t), hide() {} })]
  const modPath = path.join(ROOT, 'pages/play/utils/play-location-once.js')
  delete require.cache[modPath]
  let fix = null
  global.wx = { getLocation: (o) => { fix = o } }
  try {
    const api = require(modPath).methods()
    let resumed = 0
    const page = Object.assign({}, api, { data: { mode: 1, gpsOk: true, nodes: [] }, _freeStart: () => false, _startLocationNeeded: () => true, _isStoryGame: () => false, _startTooFar: () => '', _questArrivalCandidates: () => [], _nodeById: () => null, _sessionKey: () => 'k1' })
    const node = { nodeId: 1, lat: 30, lng: 120 }
    assert.equal(page._startGate(node, () => resumed++), true, '拦下,先取读数')
    assert.deepEqual(shown, ['正在定位'])
    assert.equal(fix.highAccuracyExpireTime, 8000)
    fix.success({ longitude: 120, latitude: 30, accuracy: 20 })
    assert.equal(resumed, 1)
    assert.ok(page._loc, '记下读数,再判 300 米')
    page._loc = null
    assert.equal(page._startGate(node, () => resumed++), false, '只试一次,不循环')
  } finally { delete global.wx; undo.forEach((u) => u()); delete require.cache[modPath] }
})

test('P2 模拟器 9914001:人在站上 0 米,一次性取位(首次读数 / 重新定位 / 开局重取 / 开启定位)也点亮「我已到达」,不只靠持续定位回调', () => {
  const once = require('../../pages/play/utils/play-location-once.js').methods()
  const st1 = { nodeId: 1, lat: 30, lng: 120, vm: 0, done: false }
  const page = Object.assign({}, once, { data: { nextNode: st1, nodes: [st1], nav: {}, nearNodeId: null }, setData(p) { Object.assign(this.data, p) },
    _questArrivalCandidates: () => [], _questAwaitsArrival: () => false, _nodeById: () => null, haversine: () => 0, _arriveCue() {} })   // r17 #6 到站提醒另测(r17-l06-first-arrival)
  page._loc = { latitude: 30, longitude: 120, accuracy: 10 }
  page._updateNear()
  assert.equal(page.data.nearNodeId, 1)
  page.data.nearNodeId = null; page._loc.accuracy = undefined; page._updateNear()
  assert.equal(page.data.nearNodeId, null, '精度不明不点亮(同 O-01)')
  const js = read('pages/play/index.js')
  assert.match(js, /that\._updateNear\(\);   \/\/ routes16 五轮/, '持续定位回调')
  assert.match(js, /accuracy: loc\.accuracy \}\); that\._updateNear\(\);\n            that\._locationRequesting = false;/, '开启定位那一次')
  assert.match(js, /accuracy: loc\.accuracy \}\); this\._updateNear\(\);\n        resume\(\);/, '强制重取')
  assert.match(js, /this\._loc = arrivalReading\.stamp\(fix\); this\._updateNear\(\);/, '还没到起点 → 重新定位')
  const src = read('pages/play/utils/play-location-once.js')
  assert.match(src, /this\._updateNear\(\); done\(\);/, '开局读数过期重取')
  assert.match(src, /this\._firstFixTried = key; this\._freshStartFix\(resume\);/, '首次读数(cloud-3 P2:同走开局重取,上一条已核 _updateNear)')
})

test('P2 模拟器 9914501 st7 留言站:玩法开着没有内嵌 playKit 时也认本站 —— 读本站阶梯、开面板前按本站重读、跳过不发空 nodeId', async () => {
  const help = require('../../pages/play/utils/play-help-panel.js')
  assert.equal(help.helpNodeId({ advancedPlay: { show: true, node: { nodeId: 9914527 } }, playKit: { kit: null } }), '9914527', '弹层自己画的玩法')
  assert.equal(help.helpNodeId({ game: { nodeId: 5 }, advancedPlay: { show: true, node: { nodeId: 9 } }, playKit: { kit: null } }), '5', '老任务页仍优先')
  const sent = []
  const send = (url, method, data) => { sent.push({ url, method, data }); return Promise.resolve({ code: 200, data: { runId: '96', nodeId: String(data.nodeId), enabled: true, levels: [{ level: 1, label: '提示一', cost: 0 }], skip: { enabled: true } } }) }
  global.getApp = () => ({ getUserID: () => '7' })
  global.wx = { getStorageSync: () => ({}), setStorageSync() {} }
  try {
    const page = Object.assign({}, help.methods(send), { _routeState: { sessionId: 96 }, data: Object.assign({}, help.data, { nodes: [{ nodeId: 9914527, name: '留言墙' }],
      advancedPlay: { show: true, node: { nodeId: 9914527 } }, playKit: { kit: null }, game: {} }), setData(p) { Object.assign(this.data, p) } })
    page.data.helpPanel = Object.assign({}, page.data.helpPanel, { enabled: true, nodeId: '9914526', rows: [] })   // 上一站留下的阶梯
    await page.openHelpPanel()
    assert.deepEqual(sent.map((r) => [r.url, r.method, String(r.data.nodeId)]), [['/api/play/help', 'GET', '9914527']], '先按本站重读')
    assert.equal(page.data.helpPanel.nodeId, '9914527')
    page.data.advancedPlay = { show: false, node: null }
    sent.length = 0
    page._helpSkip()
    assert.equal(sent.length, 0, '没有本站时不发 nodeId 空串')
  } finally { delete global.wx; delete global.getApp }
  assert.match(read('pages/play/index.js'), /if \(!kit\) \{ this\.setData\(\{ playKit: \{ show: false, kit: null \} \}, \(\) => \{ if \(!active\.node\.done && !this\.data\.isPreview && String\(this\.data\.helpPanel\.nodeId\) !== String\(active\.node\.nodeId\) && current\(\)\) this\.loadHelpLadder\(\); \}\); return; \}/)
})

test('P2 内容车道 E2 §3 方案 A:夜城路线有自己的章节图 / 封面就铺自己的,东京模型只兜底,CC 署名与东京循环片只跟东京图', () => {
  const cityBg = require('../../pages/play/utils/city-bg.js')
  const look = require('../../pages/play/utils/play-look.js')
  const ctx = { chapters: { 31: ['media-asset:1', 'https://x/ch1_gate.jpg'], 32: [] }, topicCover: 'https://x/cover_card.jpg' }
  assert.equal(cityBg.ownBgFor(ctx, 31), 'https://x/ch1_gate.jpg', '本章章节图(跳过 media-asset 引用)')
  assert.equal(cityBg.ownBgFor(ctx, 32), 'https://x/cover_card.jpg', '本章没图 → 路线封面')
  assert.equal(cityBg.ownBgFor({ chapters: {}, topicCover: 'media-asset:756' }, 1), '', '都没有 → 交给东京兜底')
  const page = Object.assign({}, look.methods(), { data: { chapter: { id: 31 }, chapterCards: [], lookCity: '', lookCityCredit: cityBg.CREDIT, lookCityVideo: 'v' }, setData(p) { Object.assign(this.data, p) } })
  page._look = { style: 'CYBER', palette: 'DEFAULT' }
  page._stationImageCtx = ctx
  page._syncCityFrame()
  assert.deepEqual([page.data.lookCity, page.data.lookCityCredit, page.data.lookCityVideo], ['https://x/ch1_gate.jpg', '', ''], '自己的图:无署名、无东京片')
  page._stationImageCtx = { chapters: {}, topicCover: '' }
  page._syncCityFrame()
  assert.match(page.data.lookCity, /city-default-0\.jpg$/, '兜底东京静帧')
  assert.equal(page.data.lookCityCredit, cityBg.CREDIT, '东京图在屏才挂署名')
  assert.match(read('pages/play/index.js'), /topicCover: \(d && d\.topicCover\) \|\| '' \}; if \(this\._syncCityFrame\) this\._syncCityFrame\(\);/, '每次 /nodes 记下配图上下文就重算底图')
})

test('z54 Q111c 结局链两屏:结局 ‹ / 返回离开;完成面板 ‹ / 返回回结局;不再叠纪念卡,整页离开守卫照旧给结局与圣诞收尾让位', () => {
  const w = read('pages/play/index.wxml')
  assert.doesNotMatch(w, /finale\.show|closeFinale/)
  assert.match(w, /<cy-back-guard show="\{\{previewEnding\.show && previewEnding\.real\}\}" bind:back="goBackDetail" \/><cy-back-guard show="\{\{showFinish && previewEnding\.real && !finAll\}\}" bind:back="backToEnding" \/>/)
  assert.match(w, /<view class="play-back cyb cyb--at pv-ending__back" wx:if="\{\{showFinish && previewEnding\.real\}\}" style="top:\{\{chrome\.backMid\}\}px;z-index:122;[^"]*--cyb-bg:rgba\(0,0,0,\.36\)" bindtap="backToEnding" aria-role="button" aria-label="返回"/, '‹ 压过天空顶条(.finsheet__band z121),深色圆底')
  assert.match(w, /!sheet\.show && !previewEnding\.show && !xmasFinale\.show\}\}" bind:back="openLeaveConfirm"/)
})

test('z22/z23 站点过关屏按返回 = 「继续故事」:弹层守卫(onAdvancedClose)与整页守卫(openLeaveConfirm,内嵌玩法)都先走 _passBackContinue', () => {
  const js = read('pages/play/index.js')
  const line = js.split('\n').find((l) => l.startsWith('  onAdvancedClose() {'))
  assert.ok(line, 'onAdvancedClose 仍在原行')
  assert.match(line, /^  onAdvancedClose\(\) \{ if \(this\._passBackContinue\(\)\) return;/, '玩完了:关 / 返回 = 继续故事')
  const look = read('pages/play/utils/play-look.js')
  assert.match(look, /openLeaveConfirm\(\) \{\n(?:\s*\/\/[^\n]*\n)*\s*const rf = this\.data\.routeFly, leg = [^\n]*\n\s*if \(!leg && this\._passBackContinue && this\._passBackContinue\(\)\) return;/, '内嵌玩法过关后整页守卫也接走(章间路线卡在屏时除外,真机 Q107e)')
  const w = read('pages/play/index.wxml')
  assert.match(w, /<cy-back-guard show="\{\{advancedPlay\.show && !advancedPlay\.inline && !playKit\.show && screen !== 'gamePlay'\}\}" bind:back="onAdvancedClose" \/>/, '安卓返回走 onAdvancedClose')
  // 整屏 kit 的返回(closePlayKit / 收回入口卡)本来就在 readyForBase 时 continueStoryGame
  assert.match(read('pages/play/utils/story-kit-card.js'), /if \(pk\.readyForBase && this\.data\.advancedPlay && this\.data\.advancedPlay\.show\) this\.continueStoryGame\(\);/)
  assert.match(js, /if \(this\.data\.playKit\.readyForBase\) this\.continueStoryGame\(\);\n      else this\.setData\(\{ advancedPlay: \{ show: false, node: null \}/)
})

test('z23 _passBackContinue 行为:内嵌玩法过关 → continueStoryGame;弹层玩法过关 → continueBase(主题挑战 / 试玩由 onAdvancedReady 照常收);没过关 → 不接(照旧关或问一句)', () => {
  const api = require('../../pages/play/utils/play-look.js').methods()
  const run = (over = {}) => {
    const n = { story: 0, base: 0, pop: 0 }
    const page = Object.assign({
      data: Object.assign({ advancedPlay: { show: true, node: { nodeId: 9913921 } }, playKit: { show: false, kit: null }, isPreview: false, carol: false, leavePop: {} }, over.data),
      _themeChallengeNodeId: over.challenge == null ? null : over.challenge,
      continueStoryGame() { n.story++ },
      _advancedGameComponent: () => ({ continueBase() { if (!(over.state && over.state.readyForBase)) return false; n.base++; return true } }),
      setData(p) { if (p['leavePop.show']) n.pop++ },
    }, api)
    page.openLeaveConfirm()
    return n
  }
  assert.deepEqual(run({ data: { playKit: { kit: { type: 'qa' }, readyForBase: true } } }), { story: 1, base: 0, pop: 0 }, '内嵌玩法过关:同 onStoryTap 的继续故事')
  assert.deepEqual(run({ data: { playKit: { kit: { type: 'qa' }, readyForBase: false } } }), { story: 0, base: 0, pop: 1 }, '没过关:照旧问「回到主题列表？」')
  assert.deepEqual(run({ state: { readyForBase: true } }), { story: 0, base: 1, pop: 0 }, '弹层玩法过关:面板底部按钮那一下')
  assert.deepEqual(run({ state: { readyForBase: false } }), { story: 0, base: 0, pop: 1 })
  assert.deepEqual(run({ state: { readyForBase: true }, data: { advancedPlay: { show: false, node: null } } }), { story: 0, base: 0, pop: 1 }, '没开玩法:整页返回照旧')
})

test('z23 结局旁白「这段音频放不出来」:后端签不出名会原样回 media-asset:N —— secureOwnMedia 当没配;旁白放不出来静默', () => {
  const js = read('pages/play/index.js')
  const secureOwnMedia = new Function(js.match(/function secureOwnMedia\(url\) \{[\s\S]*?\n\}/)[0] + '; return secureOwnMedia;')()
  assert.equal(secureOwnMedia('media-asset:1714'), '')
  assert.equal(secureOwnMedia(null), '')
  assert.equal(secureOwnMedia('http://chengyin-oss.oss-cn-shanghai.aliyuncs.com/a.mp3?Expires=1'), 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/a.mp3?Expires=1')
  assert.equal(secureOwnMedia('/profile/end.mp3'), '/profile/end.mp3')
  assert.match(js, /const url = secureOwnMedia\(this\.data\.chapter && this\.data\.chapter\.audioUrl\);[^\n]*\n    if \(!url \|\| this\.data\.carol\) return;/, '整章旁白(含结局章)')
  assert.match(js, /audio: secureOwnMedia\(n\.audioUrl\)/, '章节故事卡的旁白钮:没签成地址就不出钮')
  assert.doesNotMatch(js, /cyToast\('这段音频放不出来/, '旁白 / 结局章放不出来静默(站点讲解面板仍写「播放失败，点此重试」)')
  const body = js.match(/\n  playChapterAudio\(auto\) \{\n[\s\S]*?\n  \},\n/)[0]
  const fn = new Function('secureOwnMedia', 'return {' + body + '}.playChapterAudio')(secureOwnMedia)
  let inits = 0
  fn.call({ data: { chapter: { id: 1, audioUrl: 'media-asset:1714' }, carol: false, themeBgmOn: true }, initAudio() { inits++ } }, true)
  assert.equal(inits, 0, '不起播放器')
})

test('结局徽章(后端 b0ec90aa /journey/ending data.badge):排在主题勋章前,结局卡 / 完成页 / 路线卡都取它;没有就照旧', () => {
  const FM = require('../../pages/play/utils/finish-medals.js')
  const reward = { finishMedalName: '城门守夜人', finishMedalImg: 'https://x/theme.png' }
  const theme = [{ id: 'b-dawn', name: '破晓', img: 'https://x/dawn.png' }]
  const a = FM.buildFinishMedals({ ending: { id: 'b-dawn', title: '破晓' }, allDone: true, reward, theme, nodes: [] })
  assert.deepEqual(a.map((m) => [m.key, m.name, m.img, m.sub]), [['ending', '破晓', 'https://x/dawn.png', '结局徽章'], ['theme', '城门守夜人', 'https://x/theme.png', '通关 · 主题徽章']], '结局徽章在前,同 id 借图,不重复列')
  const b = FM.buildFinishMedals({ ending: { title: '长夜' }, allDone: true, reward, theme: [], nodes: [] })
  assert.deepEqual([b[0].name, b[0].img, b[0].glyph], ['长夜', '', 'flag'], '只有名字:字形')
  assert.equal(FM.buildFinishMedals({ ending: { title: '城门守夜人' }, allDone: true, reward, nodes: [] }).length, 1, '与主题勋章同名不重复')
  assert.equal(FM.pickEndingMedal({ ending: null, allDone: true, reward, nodes: [] }).name, '城门守夜人', '缺省回落主题勋章')
  assert.equal(FM.pickEndingMedal({ ending: { title: ' ' }, allDone: true, reward, nodes: [] }).name, '城门守夜人', '空标题当没有')
  const js = read('pages/play/index.js')
  assert.match(js, /this\._lifeEndingReadSequence \|\| 0\) \+ 1; this\._endingBadge = null;/, '每次读结局先清')
  assert.match(js, /this\._castEnding\(d\); this\._endingBadge = \(d && d\.badge\) \|\| null;/)
  assert.match(js, /buildFinishMedals\(\{ ending: isShopDay \? null : this\._endingBadge,/)
  assert.match(js, /const rawMedalImg = medals\[0\] \? medals\[0\]\.img \|\| '' :/, '路线卡:名字和图是同一枚')
  assert.match(read('pages/play/utils/play-stage-pops.js'), /pickEndingMedal\(\{ ending: d\.mode !== 2 \? this\._endingBadge : null,/)
})

test('P1 跳过这一关成功(skipped=true):玩法站也收起玩法与面板、先读路线状态、再走过关同一个 onComplete;老任务页照旧重读', async () => {
  const help = require('../../pages/play/utils/play-help-panel.js')
  const calls = []
  const page = Object.assign({}, help.methods(() => Promise.resolve({})), {
    data: { nodes: [{ nodeId: 9913322, done: false }], advancedPlay: { show: true, node: { nodeId: 9913322 } }, playKit: { show: true, kit: {} }, helpPanel: { show: true }, isPreview: false },
    setData(p) { Object.assign(this.data, p); calls.push(['set', Object.keys(p).sort().join(',')]) },
    refreshRouteState() { calls.push(['route']); return Promise.resolve(true) },
    onComplete(id, d) { calls.push(['complete', id, d.completionMode, d.puzzleScore, d.helpReceipt]) },
    loadData() { calls.push(['load']) } })
  await page._helpSkipDone(9913322, { skipped: true, helpReceipt: { x: 1 } })
  assert.deepEqual(calls, [['set', 'advancedPlay,helpPanel.show,playKit'], ['route'], ['complete', 9913322, 'SKIPPED', 0, undefined]])
  assert.equal(page.data.advancedPlay.show, false)
  calls.length = 0
  page.refreshRouteState = () => Promise.reject(new Error('net'))
  page.data.advancedPlay = { show: false, node: null }
  await page._helpSkipDone(9913322, {})
  assert.deepEqual(calls.map((c) => c[0]), ['set', 'load'], '读不到 → 整页重读')
  calls.length = 0
  page.data.nodes[0].done = true
  await page._helpSkipDone(9913322, {})
  assert.deepEqual(calls, [], '已完成不重复收尾')
  const js = read('pages/play/index.js')
  assert.match(js, /onHelpSkipped\(nodeId, data\) \{\n.*\n    if \(String\(\(this\.data\.game \|\| \{\}\)\.nodeId\) !== String\(nodeId\)\) return this\._helpSkipDone\(nodeId, data\);/)
  assert.match(read('pages/play/utils/play-help-panel.js'), /if \(typeof this\.onHelpSkipped === 'function'\) this\.onHelpSkipped\(c\.nodeId, body\.data\);/)
})
