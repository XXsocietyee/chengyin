'use strict'
/* SETTINGS-ETC 1210: settings / top bar / tools sheet / bag / list sheets / end screens / walk / arrival / chapter list,
 * checked against the prototype (origin/design/prototype-web prototype/web/mp.html). Each test locks one item from
 * docs/handoff/proto-parity-1208/AUDIT-SETTINGS-ETC-1210.md (its ID is in the test name). */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')

function loadComponent(rel, extraGlobals) {
  let def = null
  const saved = { Component: global.Component, getCurrentPages: global.getCurrentPages }
  global.Component = (d) => { def = d }
  global.getCurrentPages = (extraGlobals && extraGlobals.getCurrentPages) || (() => [])
  try {
    delete require.cache[require.resolve(path.join(ROOT, rel))]
    require(path.join(ROOT, rel))
  } finally { global.Component = saved.Component; global.getCurrentPages = saved.getCurrentPages }
  const inst = Object.assign({ data: {}, events: [] }, def.methods)
  Object.keys(def.properties || {}).forEach((k) => { inst.data[k] = def.properties[k].value })
  Object.assign(inst.data, JSON.parse(JSON.stringify(def.data || {})))
  inst.setData = function (p) { Object.keys(p).forEach((k) => { this.data[k] = p[k] }) }
  inst.triggerEvent = function (n, d) { this.events.push([n, d]) }
  return { def, inst }
}

/* ---------- A: settings · top bar · tools sheet ---------- */

test('A#26 / B-L2: list-sheet rows 不按 Array 声明 —— 类数组对象进来也出行(人物表 / 本局线索 / 证据卡,同 #298)', () => {
  const { def, inst } = loadComponent('pages/play/components/list-sheet/index.js')
  assert.equal(def.properties.rows.type, null)
  const rows = [{ a: '1', t: '巷口' }, { a: '2', t: '邮筒' }]
  for (const incoming of [rows, Object.assign({}, rows)]) {
    def.observers.rows.call(inst, incoming)
    assert.equal(inst.data._has, true)
    assert.deepEqual(inst.data._rows.map((r) => r.t), ['巷口', '邮筒'])
  }
  // 页面确实经父路径写这几处(所以必须 type:null)
  assert.match(read('pages/play/play-help.wxml'), /rows="\{\{clueDrawer\.rows\}\}"/)
  assert.match(read('pages/play/cast-play.wxml'), /rows="\{\{cast\.bill\.rows\}\}"/)
})

test('A#20: 顶栏背包角标读 themeBag.counts,不在 WXML 里取 .length', () => {
  const w = read('pages/play/index.wxml')
  const line = w.split('\n').find((l) => l.includes('class="pbag-n"'))
  assert.ok(line)
  assert.doesNotMatch(line, /themeBag\.(items|clues)\.length/)
  assert.match(line, /wx:if="\{\{themeBag\.counts\.items \+ themeBag\.counts\.clues\}\}"/)
  const { countsOf } = require('../../pages/play/utils/theme-backpack.js')
  assert.deepEqual([countsOf({ items: { 0: {}, 1: {} }, clues: [{}] }).items, countsOf({ items: { 0: {}, 1: {} }, clues: [{}] }).clues], [2, 1])
})

test('A#3: 设置卡开关开 = 原型 .tg.on #34C759,与工具卡音频开关同一绿', () => {
  const sheets = read('pages/playkit/components/proto-sheets/index.wxss')
  assert.match(sheets, /\.ps__tg\.is-on \{ background: #34C759; \}/)
  assert.match(read('pages/play/proto-rows.wxss'), /\.tsh-host \.dsw\.is-on \{ background: #34C759; \}/)
})

test('A#14: 工具卡「我的游玩记录」排在设置之前(原型 openTools 顺序)', () => {
  const w = read('pages/play/index.wxml')
  assert.match(w, /data-k="record" aria-role="button" aria-label="我的游玩记录" hover-class="cy-pressed" hover-stay-time="80" data-t="c9"/)
  const css = read('pages/play/proto-rows.wxss')
  const order = (sel) => Number((css.match(new RegExp(sel.replace(/[.[\]"=]/g, (c) => '\\' + c) + ' \\{ order: (-?\\d+); \\}')) || [])[1])
  const settingsOrder = Number(read('pages/play/components/tools-sheet/index.wxss').match(/\.tsh-row \{ order: (\d+);/)[1])
  const c9 = order('.tsh-host .drow[data-t="c9"]')
  assert.ok(c9 > 0 && c9 < settingsOrder, '在没有 data-t 的行(order 0)之后、设置(order 3)之前')
})

test('A#15: 工具卡行副标题照原型 —— 各站奖励 done / total;提示 = 下一站名', () => {
  const w = read('pages/play/index.wxml')
  assert.match(w, /<text class="dt">各站奖励<\/text><text class="ds">\{\{doneCount\}\} \/ \{\{total\}\}<\/text>/)
  assert.match(w, /<text class="dt">提示<\/text><text class="ds">\{\{nextNode && nextNode\.name \? nextNode\.name : '没有进行中的站'\}\}<\/text>/)
})

test('A#18: 工具卡「回到主题列表」与返回键同一个确认框(leavePop),不另起 modal', () => {
  const { inst } = loadComponent('pages/play/components/tools-sheet/index.js')
  const calls = []
  const page = { toggleReducedMotion() {}, openLeaveConfirm() { calls.push('confirm') }, goBackDetail() { calls.push('back') } }
  inst.selectOwnerComponent = () => page
  inst.onLeave()
  assert.deepEqual(calls, ['confirm'], '只开确认框,确认前不离开')
  assert.deepEqual(inst.events, [['close', {}]])
})

test('A#23: 罗盘下的距离 —— 本章没有下一站写「本章走完」,全部走完写「结局」,不空着', () => {
  const w = read('pages/play/index.wxml')
  assert.match(w, /<text class="compass__dist [^>]*wx:if="\{\{flowCompass\.state === 'here' \|\| storyDistText \|\| \(!nextNode && total\)\}\}">\{\{flowCompass\.state === 'here' \? flowCompass\.text : \(nextNode \? storyDistText : \(allDone \? '结局' : '本章走完'\)\)\}\}<\/text>/)
})

/* ---------- B: bag · list sheets · end screens ---------- */

test('B-B13: 背包物品以类数组进来,点物品照样打开详情', () => {
  const { inst } = loadComponent('pages/playkit/components/proto-bag/index.js')
  inst.contentWillChange = () => {}
  inst.data.bag = { items: { 0: { id: 7, name: '桂花糕' } } }
  inst.openItem({ currentTarget: { dataset: { id: 7 } } })
  assert.equal(inst.data.detail && inst.data.detail.id, 7)
})

test('B-B10: 背包关着时落袋的城印按整条路线编号(不再总是 No.01)', () => {
  const nodes = [{ id: 1, nodeId: 1, name: 'A', done: true, chapterId: 1 }, { id: 2, nodeId: 2, name: 'B', chapterId: 1 }, { id: 3, nodeId: 3, name: 'C', chapterId: 2 }]
  const page = { data: { nodes }, setData() {} }
  const { inst } = loadComponent('pages/playkit/components/proto-bag/index.js')
  inst._attached = true
  inst.selectOwnerComponent = () => page
  inst.data.nodes = []
  inst.data.lookClass = 'look--paper'
  assert.match(read('pages/playkit/components/proto-bag/index.js'), /if \(!list\.length\) \{ const page = hostPage\(this\); list = toList\(page && page\.data && page\.data\.nodes\)\.slice\(\); \}/)
  inst.issueCollectible({ id: 3, nodeId: 3, name: 'C', chapterId: 2 })
  assert.ok(inst.data.fly, '飞入卡出来了')
  assert.equal(inst.data.fly.no, 'No.03', '第三站,不是 No.01')
})

test('B-B5: 点背包顶上的读数条 = 原型 charCard「我的状态」', () => {
  const w = read('pages/playkit/components/proto-bag/index.wxml')
  assert.match(w, /<view class="pb-stats" wx:if="\{\{stats\[0\]\}\}" bindtap="onStats" aria-role="button" aria-label="我的状态" hover-class="pb-press" hover-stay-time="80">/)
  assert.match(read('pages/play/theme-backpack.wxml'), /bind:stats="openCharOverlay"/)
  const { inst } = loadComponent('pages/playkit/components/proto-bag/index.js')
  inst.onStats()
  assert.deepEqual(inst.events, [['stats', undefined]])
})

test('B-B6: 读数条的进度画墨色(原型 .stats__c 色 = --ink)', () => {
  assert.match(read('pages/playkit/components/proto-bag/index.wxss'), /\.pb-st__fill \{ width: 100%; height: 100%; background: var\(--pb-ink\);/)
})

test('B-B18/B19: 丢弃 → 「丢掉了 X」;使用 → 轻震(不加声音)', () => {
  const { bagFeedback } = require('../../pages/play/utils/theme-backpack.js')
  const toasts = []; const vib = []
  const saved = global.wx
  global.wx = { showToast: (o) => toasts.push(o.title), vibrateShort: (o) => vib.push(o && o.type), getStorageSync: () => '' }
  try {
    assert.equal(bagFeedback('DISCARD', { items: [{ id: 5, name: '旧钥匙' }] }, 5, false), '丢掉了 旧钥匙')
    assert.equal(bagFeedback('DISCARD', { items: { 0: { id: 5, name: '旧钥匙' } } }, '5', false), '丢掉了 旧钥匙', '类数组也认')
    assert.equal(bagFeedback('USE', { items: [] }, 5, false), 'use')
    assert.equal(bagFeedback('RECEIVE', { items: [] }, 5, false), '')
  } finally { global.wx = saved }
  assert.match(read('pages/play/utils/theme-backpack.js'), /bagFeedback\(operation, view, contentId, this\.data\.reducedMotion\);/)
})

test('B-E5: 通关纪念卡没有里程写「—」,不是假 0 公里', () => {
  const flip = require('../../pages/play/utils/chapter-flip-data.js')
  const base = { cards: [{ title: '第一章' }], nodes: [{ name: 'A', done: true }], topicName: 'T' }
  const km = (f) => f.card.stats.find((s) => s.k === '公里').v
  assert.equal(km(flip.buildFinale(Object.assign({}, base))), '—')
  assert.equal(km(flip.buildFinale(Object.assign({ km: '' }, base))), '—')
  assert.equal(km(flip.buildFinale(Object.assign({ km: '3.5' }, base))), '3.5')
  assert.equal(flip.buildFinale(Object.assign({ right: 0 }, base)).card.stats.find((s) => s.k === '一次答对').v, '0', '答对 0 题是真 0')
  const kitCopy = require('../../pages/playkit/utils/chapter-flip-data.js')   // 终屏 chapter-flip 在 playkit 分包里读的是这份生成副本
  assert.equal(km(kitCopy.buildFinale(Object.assign({}, base))), '—')
})

test('B-E8: 这一趟回顾总是四格,没有里程那格写「—」', () => {
  const B = require('../../pages/playkit/components/proto-sheets/build.js')
  const v = B.recapView({ nodes: [{ done: true }], km: '' })
  assert.equal(v.facts.length, 4)
  assert.deepEqual(v.facts.map((f) => f.k), ['走过的站', '公里', '分钟', '一次答对'])
  assert.equal(v.facts[1].v, '—')
})

/* ---------- C: walk · arrival · chapter list · flow ---------- */

const flow = require('../../pages/play/utils/flow-walk.js')
function flowPage(data) {
  const p = Object.assign({ data: JSON.parse(JSON.stringify(Object.assign({}, flow.data, { chapterFull: true, chapterGate: { show: false } }, data || {}))) }, flow.methods())
  p.setData = function (patch, cb) {
    Object.keys(patch).forEach((k) => {
      const ks = k.split('.'); let o = this.data
      for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]] = o[ks[i]] || {}
      o[ks[ks.length - 1]] = patch[k]
    })
    if (cb) cb()
  }
  return p
}

test('C-B1: 章节开头 3.2 秒内切后台,回前台胶囊照样滑上来(onShow → _resumeFlow)', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const p = flowPage()
  p._walkPillArm(true)
  t.mock.timers.tick(1000)
  p._stopFlow()
  t.mock.timers.tick(5000)
  assert.equal(p.data.walkPill.on, 0, '后台期间不出')
  p._resumeFlow()
  t.mock.timers.tick(3200)
  assert.equal(p.data.walkPill.on, 1)
  // 已经在屏上的胶囊回前台不再藏一次
  p._resumeFlow()
  assert.equal(p.data.walkPill.on, 1)
  assert.match(read('pages/play/index.js'), /this\.measureChapter\(\); if \(this\._resumeFlow\) this\._resumeFlow\(\);/)
})

test('C-B2 / W3: 看全文淡出 450ms(原型 .45s);淡出途中切后台不留透明全屏层', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const p = flowPage({ walk: { show: true, out: false } })
  p._stopFlowHeading = () => {}
  p.closeWalk()
  assert.equal(p.data.walk.out, true)
  t.mock.timers.tick(449); assert.equal(p.data.walk.show, true)
  t.mock.timers.tick(1); assert.equal(p.data.walk.show, false)
  const q = flowPage({ walk: { show: true, out: false } })
  q._stopFlowHeading = () => {}
  q.closeWalk(); q._stopFlow()
  assert.equal(q.data.walk.show, false)
})

test('C-B3: 边走边听大数字永远是米(原型 <b>N</b><span>米</span>),不把「12.3 公里」塞进 84px 数字', () => {
  const w = read('pages/playkit/components/walk-mode/index.wxml')
  assert.match(w, /<text class="wk__m">\{\{view\.next\.arrived \? '0' : \(view\.next\.meters !== null \? view\.next\.meters : '—'\)\}\}<\/text>/)
  assert.doesNotMatch(w.split('\n').find((l) => l.includes('class="wk__m"')), /distText/)
  const v = flow.walkView({ chapter: { id: 1 }, nodes: [{ nodeId: 9, chapterId: 1, lat: 31.3, lng: 121.5 }], nextNode: { nodeId: 9, lat: 31.3, lng: 121.5, name: '远处' }, loc: { latitude: 31.2, longitude: 121.5 } })
  assert.ok(Number.isInteger(v.next.meters) && v.next.meters > 10000)
})

test('C-B5: 到站卡写「到了 · 第 N 站」(全线第几站)', () => {
  const nodes = [{ nodeId: 1, chapterId: 1, lat: 31.2, lng: 121.4, done: true }, { nodeId: 2, chapterId: 2, lat: 31.21, lng: 121.41, done: true }, { nodeId: 3, chapterId: 2, lat: 31.22, lng: 121.42 }]
  const v = flow.walkView({ chapter: { id: 2 }, nodes, nextNode: nodes[2], loc: { latitude: 31.22, longitude: 121.42 } })
  assert.equal(v.next.num, 3)
  assert.equal(v.next.arrived, true)
  assert.match(read('pages/playkit/components/walk-mode/index.wxml'), /<text class="wk__arr-k">到了\{\{view\.next\.num \? ' · 第 ' \+ view\.next\.num \+ ' 站' : ''\}\}<\/text>/)
})

test('C-B6: 到站卡从屏下升起(原型 walkArr translateY(110%) → none .6s cubic-bezier(.2,.9,.25,1.1))', (t) => {
  const css = read('pages/playkit/components/walk-mode/index.wxss')
  assert.match(css, /\.wk__arr \{ transform: translateY\(110%\); transition: transform \.6s var\(--cy-ease-walk\); \}/)
  assert.match(css, /\.wk__arr\.is-up, \.wk--still \.wk__arr \{ transform: none; \}/)
  assert.match(read('style/tokens.wxss'), /--cy-ease-walk: {3}cubic-bezier\(\.2,\.9,\.25,1\.1\);/)
  assert.match(read('pages/play/flow.wxss'), /var\(--cy-ease-walk\), opacity/, '胶囊同一条曲线')
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { def, inst } = loadComponent('pages/playkit/components/walk-mode/index.js')
  const obs = def.observers['view.next.arrived, view.next']
  obs.call(inst, false, { name: 'A' })
  assert.equal(inst.data.up, false)
  obs.call(inst, true, { name: 'A', arrived: true })
  assert.equal(inst.data.up, false, '挂上那一拍在屏下')
  t.mock.timers.tick(30)
  assert.equal(inst.data.up, true)
  obs.call(inst, false, { name: 'B' })
  assert.equal(inst.data.up, false, '离开到站范围,卡收回')
})

test('C-B4: 「开始这一站」把站卡滚到离顶 160px(按屏宽),不贴在顶带下面', (t) => {
  assert.equal(flow.walkStartTop({ width: 390, scrollTop: 1000, top: 0 }, { top: 600 }), 1440)
  assert.equal(flow.walkStartTop({ width: 375, scrollTop: 0, top: 20 }, { top: 120 }), 0, '不滚成负数')
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const p = flowPage({ walk: { show: true, out: false, view: { next: { nodeId: 42 } } } })
  p._stopFlowHeading = () => {}
  const sel = []; let scrolled = null
  p.createSelectorQuery = () => {
    const q = {
      select(s) { sel.push(s); return { boundingClientRect() { return q }, fields() { return q } } },
      exec(cb) { cb([{ top: 500 }, { width: 390, scrollTop: 200, top: 0, node: { scrollTo(o) { scrolled = o } } }]) },
    }
    return q
  }
  p.onWalkStart()
  assert.deepEqual(sel, ['#chapter-game-42', '.chfull__scroll'])
  assert.equal(scrolled.top, 540)
  assert.notEqual(p.data.chapterGameAnchor, 'chapter-game-42', '量到了就不再用贴顶的 scroll-into-view')
})

test('C-B8: 停站卡「导航」与「我已到达」同高、同一条中线(同 #308)', () => {
  const w = read('pages/play/index.wxml')
  assert.match(w, /<view class="\{\{mode!=2 \? 'sheet-row sheet-row--cy' : ''\}\}"><view class="lk-btn lk-btn--ghost"/)
  const css = read('pages/play/play-stage.wxss')
  assert.match(css, /\.sheet-row--cy \{ align-items: center; \}/)
  const ghost = Number(css.match(/\.sheet-row--cy \.lk-btn--ghost \{ min-height: (\d+)rpx; \}/)[1])
  const cyBtn = Number(read('components/cy/btn/index.wxss').match(/min-height: (\d+)rpx;/)[1])
  assert.equal(ghost, cyBtn)
  assert.match(css, /\.sheet--game \.sheet-row cy-btn \{ margin-top: 0 !important; \}/, 'cy-btn 的 margin-top 在同排里归零')
})

test('C-B10: 切换章节弹窗盖在故事上;取消不把玩家踢出故事', () => {
  const js = read('pages/play/index.js')
  const body = js.slice(js.indexOf('  openStackOrChapters() {'), js.indexOf('  _clearPackTimers() {'))
  assert.ok(body.length > 0)
  assert.doesNotMatch(body, /this\.closeChapterFull\(\)/)
  assert.match(js, /closeChapterPick\(\) \{ this\.setData\(\{ 'chapterPick\.show': false \}\); \},/)
  assert.match(js, /this\.finishChapterVideo\(null, false\);\n {4}this\.closeChapterFull\(\);/, '真选了章才关了再开')
})

test('C-B11: 本章路线已到的站用 --acc2(--lk-b),正在去的用 --acc(--lk-a)', () => {
  const css = read('pages/play/index.wxss')
  assert.match(css, /\.chfull\.is-proto \.ch-route__i\.is-done \.ch-route__n \{ background: var\(--lk-b, #9AA0AA\); color: var\(--lk-bg, #0A0A0A\); \}/)
  assert.match(css, /\.chfull\.is-proto \.ch-route__i\.is-now \.ch-route__n \{ background: var\(--lk-a, #E9E2D0\); color: var\(--lk-bg, #0A0A0A\); \}/)
  const tok = read('pages/play/look-tokens.wxss')
  // 原型 --acc2 默认配色:星尘 #9AA0AA / 纸本 #A89C80
  assert.match(tok, /\.look--stardust\.look-palette--default[^{]*\{[^}]*--lk-b:#9AA0AA;/)
  assert.match(tok, /\.look--paper\.look-palette--default[^{]*\{[^}]*--lk-b:#A89C80;/)
})

/* ---------- lead 12-10 sweep: 分支剧情 pop over the story ---------- */

test('LEAD-1 星尘岔路弹窗卡 = 原型 --gk-pop(近不透明),故事不从选项后面透出来', () => {
  const stage = read('pages/play/play-stage.wxss')
  assert.match(stage, /\.look--stardust \.lk-popwrap--branch \.bp__b \{ --gk-pop-card: rgba\(16,18,24,\.9\); \}/)
  assert.match(stage, /\.look--stardust\.look-palette--white \.lk-popwrap--branch \.bp__b \{ --gk-pop-card: rgba\(250,250,252,\.94\); \}/)
  assert.match(stage, /\.look--stardust\.look-palette--xmas \.lk-popwrap--branch \.bp__b \{ --gk-pop-card: rgba\(12,20,48,\.9\); \}/)
  // 与玩法卡皮肤里的原型值同源
  const looks = read('pages/playkit/style/gk-looks.wxss')
  assert.match(looks, /\.gk-look--stardust, \.gk-look--stardust\.gk-pal--default \{[^}]*--gk-pop: rgba\(16,18,24,\.9\);/)
  assert.match(looks, /\.gk-look--stardust\.gk-pal--white \{[^}]*--gk-pop: rgba\(250,250,252,\.94\);/)
  assert.match(looks, /\.gk-look--stardust\.gk-pal--xmas \{[^}]*--gk-pop: rgba\(12,20,48,\.9\);/)
  // 卡框读宿主给的弹窗底,流里(没有 --gk-pop-card)照旧是 --gk-card 玻璃
  assert.match(read('pages/playkit/style/gk-frame.wxss'), /background-color: var\(--gk-pop-card, var\(--gk-card\)\);/)
  // 遮罩照原型 .gpopw.on:.38 压暗;星尘 / 末世不糊
  assert.match(stage, /\.lk-popwrap--branch \.bp__mask \{ background: rgba\(0,0,0,\.38\);/)
  // 其余外观的弹窗卡本身不透明(纸本 / 城市)或自带磨砂(末世)
  assert.match(looks, /\.gk-look--paper, \.gk-look--paper\.gk-pal--default \{ --gk-card: #EFE6CF;/)
  assert.match(looks, /\.gk-look--cyber, \.gk-look--cyber\.gk-pal--default \{ --gk-card: #0D1C36;/)
  assert.match(looks, /\.gk-look--survival \{[^}]*--gk-bd: blur\(35rpx\)/)
})

test('LEAD-1 岔路弹窗开着时故事的返回键仍在(压在遮罩下),整屏玩法开着才收', () => {
  const w = read('pages/play/index.wxml')
  const line = w.split('\n').find((l) => l.includes('class="rd-back cyb'))
  assert.match(line, /!\(playKit\.show && !playKit\.pop\)/)
  assert.doesNotMatch(line, /&& !playKit\.show &&/)
  // z 序:返回键 106 < 弹窗 --cy-z-modal 900
  assert.match(read('pages/play/index.wxss'), /\.rd-back \{ position: fixed; z-index: 106; \}/)
  assert.match(read('pages/play/play-stage.wxss'), /\.lk-popwrap \{ position: fixed;[^}]*z-index: var\(--cy-z-modal\);/)
})

test('LEAD-1 截图 harness:章首入场走完(settleRead)才挂玩法,同玩家真实时序', () => {
  const src = read('scripts/_shot_states.js')
  assert.match(src, /for \(const st of \['startIntro', 'skipFly', 'awaitGate', 'continueGate', 'settleRead', \['wait', 1000\]\]\) await runStep\(mp, st\);/)
  // 岔路弹窗只能从故事流里的入口卡点开:playKitState 给 pop 时 show=false(不自动盖上来)
  const { playKitState } = require('../../pages/play/utils/story-kit-card.js')
  const st = playKitState(null, { type: 'branch', options: [] }, true, false, false)
  assert.equal(st.pop, true)
  assert.equal(st.show, false)
})

test('LEAD-1 岔路弹窗开着时系统返回 = 先不选回到故事,不离开游玩页;故事页返回守卫让位', () => {
  const w = read('pages/play/index.wxml')
  assert.match(w, /<cy-back-guard show="\{\{playKit\.show \|\| \(journeyCheck\.show && journeyCheck\.present !== 'inline'\)\}\}" bind:back="onGameStageBack" \/>/)
  const story = w.match(/<cy-back-guard show="\{\{([^}]*)\}\}" bind:back="openLeaveConfirm" \/>/)[1]
  assert.match(story, /&& !playKit\.show &&/, '弹窗开着时不弹离开确认(会被 z900 的弹窗盖住)')
  const js = read('pages/play/index.js')
  const body = /onGameStageBack\(\) \{([\s\S]*?)\n {2}\},/.exec(js)[1]
  assert.match(body, /if \(this\.data\.playKit\.show\) this\.closePlayKit\(\);/)
})

/* ---------- lead 12-10 sweep 2 ---------- */

test('LEAD-3 工具卡「背景音乐」行不因本局没配乐而压暗;旁白行也恒在(两个都是全局偏好)', () => {
  const w = read('pages/play/index.wxml')
  const shelf = w.slice(w.indexOf('<view class="tsh-shelf">'), w.indexOf('</tools-sheet>'))
  assert.doesNotMatch(shelf, /musicAvailable \? '' : 'is-off'/)
  assert.doesNotMatch(shelf, /wx:if="\{\{narrationAvailable\}\}"/)
  assert.match(shelf, /<view class="tsh-shelf"><view class="drow">\s*<view class="dic pic pic--play"><\/view>\s*<view class="dcopy"><text class="dt">背景音乐<\/text>/)
})

test('LEAD-4 设置卡与工具卡是同两个声音开关:同名、同小字、读写同一份状态(业主 11-25 旁白 / 背景音乐)', () => {
  const B = require('../../pages/playkit/components/proto-sheets/build.js')
  const v = B.settingsView({ who: '慢邮差老周', narrationOn: true, themeBgmOn: false })
  const sound = v.toggles.filter((t) => t.key === 'voice' || t.key === 'music').map((t) => [t.t, t.d, t.on])
  assert.deepEqual(sound, [['旁白', '把故事读给你听', true], ['背景音乐', '这条线自己的音乐和环境声', false]])
  assert.ok(!v.toggles.some((t) => /角色语音|主题配乐/.test(t.t + t.d)))
  const w = read('pages/play/index.wxml')
  assert.match(w, /<text class="dt">背景音乐<\/text><text class="ds">这条线自己的音乐和环境声<\/text>[\s\S]{0,200}catchtap="toggleThemeBgm"/)
  assert.match(w, /<text class="dt">旁白<\/text><text class="ds">把故事读给你听<\/text>[\s\S]{0,200}catchtap="toggleNarration"/)
  // 设置卡的开关走页面同一组处理函数,翻完按页面数据重画
  const js = read('pages/playkit/components/proto-sheets/index.js')
  assert.match(js, /voice: 'toggleNarration', music: 'toggleThemeBgm'/)
  assert.match(js, /this\.setData\(\{ 'v\.toggles': B\.settingsView\(snapshot\(page\)\)\.toggles \}\)/)
})

test('LEAD-5 通关纪念卡正面永远有图(原型 S.g.card || S.g.cover):主题封面 → 章封面 → 站图 → 世界底图', () => {
  for (const flip of [require('../../pages/play/utils/chapter-flip-data.js'), require('../../pages/playkit/utils/chapter-flip-data.js')]) {
    const nodes = [{ name: 'A', done: true, imgUrl: 'https://x/n1.jpg,https://x/n1b.jpg' }]
    assert.equal(flip.buildFinale({ cards: [{ title: '一', cover: '' }], nodes, topicCover: '' }).card.cover, 'https://x/n1.jpg')
    assert.equal(flip.buildFinale({ cards: [{ title: '一', cover: 'https://x/c1.jpg' }, { title: '二', cover: '' }], nodes, topicCover: '' }).card.cover, 'https://x/c1.jpg')
    assert.equal(flip.buildFinale({ cards: [], nodes, topicCover: 'https://x/t.jpg' }).card.cover, 'https://x/t.jpg')
    assert.equal(flip.buildFinale({ cards: [], nodes: [], topicCover: '' }).card.cover, '')
  }
  assert.match(read('pages/play/index.js'), /if \(!flip\.card\.cover && d\.worldBg\) flip\.card\.cover = d\.worldBg;/)
  // 图加载失败:换成世界底图,再失败才退成色块
  const w = read('pages/playkit/components/chapter-flip/index.wxml')
  assert.equal((w.match(/class="cfs__mapi" src="\{\{souvenir\.cover\}\}" mode="aspectFill" binderror="onSouvenirCoverErr"/g) || []).length, 2)
  let def = null
  const saved = global.Component
  global.Component = (d) => { def = d }
  try { delete require.cache[require.resolve('../../pages/playkit/components/chapter-flip/index.js')]; require('../../pages/playkit/components/chapter-flip/index.js') } finally { global.Component = saved }
  const inst = { data: { souvenir: { cover: 'https://x/broken.jpg', bg: 'https://x/world.jpg' } }, setData(p) { Object.keys(p).forEach((k) => { if (k === 'souvenir.cover') this.data.souvenir.cover = p[k] }) } }
  def.methods.onSouvenirCoverErr.call(inst)
  assert.equal(inst.data.souvenir.cover, 'https://x/world.jpg')
  def.methods.onSouvenirCoverErr.call(inst)
  assert.equal(inst.data.souvenir.cover, '')
})

test('LEAD-5 城市纪念卡不透底:--acc2 两成叠在不透明 --bg 上(原型 color-mix(--bg 80%, --acc2) → --bg)', () => {
  const css = read('pages/playkit/components/chapter-flip/index.wxss')
  const board = css.split('\n').find((l) => l.startsWith('.cf--v-board .cfs__face {'))
  assert.match(board, /background: linear-gradient\(160deg, rgba\(var\(--lk-b-rgb, 25,240,255\), \.2\), rgba\(var\(--lk-b-rgb, 25,240,255\), 0\)\), var\(--lk-bg, #05050A\);/)
  // 纸本卡面是不透明的 --lk-card
  assert.match(css, /\.cf--v-brush \.cfs__face \{ background: var\(--lk-card, #F4EEE0\);/)
})
