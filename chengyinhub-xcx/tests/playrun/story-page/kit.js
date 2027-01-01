'use strict'
// 真的 pages/play 页面 + 真的 run-stage + 真的请求和流程，对着合同里的假服务器走。
// 子组件照 run-stage/index.json 和 index.wxml 挂：路径指到真组件就挂真的，手指按在它自己的按钮上。时间走得快十倍。
const assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module')
const X = path.join(__dirname, '../../..'), RUN = path.join(X, 'pages/playrun'), H = require(path.join(X, 'tests/helpers/route-playthrough-page.js'))
const CT = process.env.DICE_CONTRACT || path.join(X, '../contract/dice-run')
const mock = require(path.join(CT, 'mock-server.js')), { moves } = require(path.join(RUN, 'components/run-stage/test/moves.js'))
const { component, canvas, fast, sleep, now } = require('./mount.js')
let users = 0

// 小程序的分包异步加载，只给这几个文件补上，记下取过哪个
const fetched = []
const compile = Module.prototype._compile
Module.prototype._compile = function (src, file) {
  // 背包、提示面板里点了才跑的动作在 playkit（不是掷骰的包，不记进 fetched）
  if (file.endsWith('/subpackagePass/enter/ahead.js') || /pages\/play\/utils\/(theme-backpack|play-help-panel|play-hud-overlays|play-stage-pops|xmas-play|play-fly)\.js$/.test(file)) return compile.call(this, 'require.async = (id) => Promise.resolve().then(() => require(id));' + src, file)
  if (!/(pages\/play(kit)?\/utils|run-passport\/lib)\/(dice-run|play-quiz|play-order|dice-map|any-pass|any-page)\.js$/.test(file)) return compile.call(this, src, file)
  global.__fetch = (dir, id) => { fetched.push(id); return Promise.resolve(typeof global.__pack === 'function' ? global.__pack(id) : global.__pack).then(() => require(path.join(dir, id))) }
  return compile.call(this, 'require.async = (id) => global.__fetch(' + JSON.stringify(path.dirname(file)) + ', id);' + src, file)
}

// 每个真组件：手指按下去叫的是它自己 wxml 里绑的方法
const HAND = {
  'run-duel': (c, i) => () => (c.data.ask ? (i ? c.onAccept() : c.onAgain()) : c.onCast()),   // 每按一次都看一眼在不在问：慢的时候那两个按钮晚一点才出来
  'run-open': (c) => () => c.onKeep(),
  'run-points': (c) => () => c.onGo(),
  // 无画布时只按组件实际露出的弹球按钮，计数、节流和恢复回执走原流程。
  'run-ball': (c) => () => {
    const d = c.data
    if (d.on && d.vis && !d.away && !d.back && d.retry && d.canTap) c.onBounce()
  },
  // 题：外壳收题组件的作答；这里直接交第 i 个，剩下的（发、等、演、回复、继续）都是真的
  'q-shell': (c, i) => () => { if (c._m.view().ph === 'play') c.onAnswer({ detail: { answer: { index: i } } }) },
  'run-pet': (c) => () => c.onTap(),
  'run-pet-mode': (c) => () => c.close(),
  // 结局：点一下快进，再点「收下」；那句话单独一屏时往上滑
  'story-ending': (c) => () => { const at = (y) => ({ touches: [{ clientX: 195, clientY: y }], changedTouches: [{ clientX: 195, clientY: y }] }); c.onTouchStart(at(600)); c.onTouchEnd(at(600)); if (c.data.at === 'last') c.onTake(); else { c.onTouchStart(at(600)); c.onTouchEnd(at(300)) } },
}
const CH = [[1, 2], [3, 4], [5, 6], [7, 8]]
function nodesBody(o, done, run) {
  const chapters = CH.map((ids, i) => ({ chapterId: 701 + i, name: '第' + (i + 1) + '章', sortId: i, blocks: [].concat(...[[{ type: 'text', key: 'o' + i, content: '第' + (i + 1) + '章开头。' }]], ...ids.map((n) => [{ type: 'node', nodeId: 9000 + n }, { type: 'text', key: 't' + n, content: '走过第' + n + '站。\n往前走。' }].slice(0, o.bare ? 1 : 2))) }))
  const nodes = [].concat(...CH.map((ids, i) => ids.map((n) => ({ nodeId: 9000 + n, chapterId: 701 + i, sortId: n, name: '第' + n + '站', done: done.has(n), hookText: '', advancedConfigJson: null }))))
  const next = nodes.find((n) => !n.done)
  const d = { mode: 1, topicId: o.topic, topicName: '最后一件失物', productType: 2, registered: true, playable: true, chapters, nodes, look: o.look || null,
    routeState: { routeMode: 'LINEAR', status: next ? 'ACTIVE' : 'COMPLETED', sessionId: 's1', version: done.size + 1, currentNodeId: next ? next.nodeId : null, recommendedNodeId: next ? next.nodeId : null, nodeStates: Object.fromEntries(nodes.map((n) => [n.nodeId, n.done ? 'COMPLETED' : 'PLAYABLE'])), thoughts: [], opening: null } }
  if (o.dice) d.diceRun = { enabled: true, v: 1 }
  if (o.body) o.body(d)      // 要别的玩法、别的站，用例自己改这一份
  return { code: 200, data: d }
}

async function open(o = {}) {
  component.before = (name, k) => { if (name === 'q-shell' && !o.dead) k.onDead = () => {} }   // 这里没有画布，题组件都会报起不来；dead 才当真
  o = Object.assign({ topic: 1, dice: true }, o)
  global.__pack = o.pack
  const user = o.user || 'sp' + (++users), log = [], asked = [], done = o.done || new Set(); let ending = o.ending
  const call = (m, u, q) => mock.call(user, m, u, Object.fromEntries(Object.entries(q || {}).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)])))
  if (o.rolls) call('POST', '/dev/dice', { n: o.rolls.join(',') })
  H.installGlobals(); Object.assign(global.wx, { createOffscreenCanvas: canvas, onError() {}, offError() {}, onNetworkStatusChange() {}, offNetworkStatusChange() {} })
  const asks = []; if (o.say) global.wx.showModal = (m) => { asks.push(m); const r = o.say(asks.length, m); if (r !== undefined) m.success({ confirm: r, cancel: !r }) }   // 弹窗问的话。say 回 true 再试、false 不等、不回就一直开着
  if (o.wx) o.wx(global.wx)   // 账本要数画布：用例自己换几样
  Object.entries(o.store || {}).forEach(([k, v]) => global.wx.setStorageSync(k, v))   // 同一台手机：上次存下的还在
  global.getCurrentPages = () => []
  const app = { globalData: {}, getAuthorization: () => 't', getUserID: () => 1, getRequestErrorMessage: (r, m) => m, sendRequest: (r) => {
    log.push(r.method + ' ' + r.url)
    const later = o.slow && r.url.startsWith('/api/play/check/run/') ? (f) => setTimeout(f, o.slow) : setImmediate   // slow：骰子的接口慢几毫秒（页面里的）
    later(() => {
      if (o.serve && o.serve(r)) return      // 现有玩法接口的假回应，用例自己给
      if (r.url === '/api/play/nodes') return r.success(nodesBody(o, done))
      if (r.url === '/api/play/player-journey/report') return r.success({ code: 200, data: { startedAt: 1767000000000, completedAt: 1767004320000, completionKind: 'COMPLETED', book: { steps: 6200, badgeTotal: 3, cards: [{ name: '船票', image: '' }] } } })
      if (r.url === '/api/play/journey/ending') return r.success({ code: 200, data: ending ? { title: '结局', chapter: ending } : null })
      if (r.url.startsWith('/api/play/check/run/')) { if (o.net && o.net()) return r.fail({ errMsg: 'request:fail' }); if (o.expired && o.expired()) return r.successStatusAbnormal({ code: 401 }); return r.success(call(r.method, r.url, r.data)) }
      return r.success({ code: 200, data: null })
    })
  } }
  global.getApp = () => app
  const config = H.loadPageConfig()
  const page = H.makePage(config, { topicId: o.topic, kind: 'x' })
  page.openFinish = function () { page.finishes += 1; return config.openFinish.call(page) }
  page._fbRunStart = page._restoreRunSession = page.loadTeamProgress = page._loadPlayerGameModule = page.refreshThemeBackpack = page.loadHudCharacter = page.loadSessionStats = () => {}
  const stage = { c: null }, sel = page.selectComponent
  page.selectComponent = (s) => {
    if (s !== '#diceStage') return sel(s)
    if (!page.data.dice.ready) return null
    if (!stage.c) { const c = stage.c = component(path.join(RUN, 'components/run-stage/index')); c.setData({ look: page.data.dice.look, pal: page.data.dice.pal, page: page.data.dice.page }); c.on.run = (e) => page.onDiceRun(e); c.on.view = (e) => { log.push('view ' + e.detail.scene + (e.detail.step ? '/' + e.detail.step : '')); page.onDiceView(e) }; c.on.page = (e) => { log.push('page ' + e.detail.type); page.onDicePage(e) } }
    return stage.c
  }
  const setData = page.setData; page.setData = (p, cb) => { Object.keys(p).forEach((k) => { if (k === 'dice.fall' && p[k]) log.push('fall ' + p[k].split('#')[0]) }); setData(p, cb); if (stage.c && Object.keys(p).some((k) => k.startsWith('dice.page'))) stage.c.setData({ page: page.data.dice.page })   // index.wxml 里 page="{{dice.page}}"

    if (((p.routeFly && p.routeFly.hold) || p['routeFly.hold']) && !o.unset) setTimeout(() => { if (!page._playDisposed) page.onRouteFlySet() }, 16)   // 真组件备好了会说一声
    if ((p['routeFly.show'] || (p.routeFly && p.routeFly.show)) && page.data.order === 'fly' && !o.stay) setTimeout(() => { if (!page._playDisposed && page.data.order === 'fly') page.onRouteFlyGo() }, 100)   // 开掷骰的一定先看路线图：玩家点「进入第一章」
    if (p.chapterGate && p.chapterGate.show && page.data.order === 'gate' && !o.stay) setTimeout(() => { if (!page._playDisposed && page.data.chapterGate.show) page.continueChapterGate() }, 100) }   // 第一章的开场：玩家点一下进正文；stay 时用例自己点
  const w = { page, log, asks, done, call, stage, user, asked, H, app,
    get run() { return stage.c && stage.c._s && stage.c._s.run }, get scene() { return page.data.dice.scene },
    async until(fn, why, ms = 4000) { const t = now(); while (!fn()) { if (now() - t > ms) throw new Error('等不到：' + why + '；现在 ' + w.scene + ' ' + JSON.stringify(log.slice(-8))); await sleep(5) } },
    /** 点画面上那个组件的第 i 个动作 */
    async tap(part, i = 0) { await w.until(() => stage.c && stage.c.data.d[part], part + ' 出现'); const real = stage.c.kids[part]; if (real) return w.hand(part, i, real); const m = moves(part, stage.c.data.d[part], stage.c.data.run)[i]; if (!m) throw new Error(part + ' 没有动作'); log.push('tap ' + part + ' ' + m.text); if (m.on === 'act') stage.c.onAct({ detail: { type: m.name, payload: m.payload } }); else stage.c.onDone({ currentTarget: { dataset: { part } }, detail: m.detail }) },
    /** 真组件：手指按它自己的按钮，一直按到它发出那个动作或者演完 */
    async hand(part, i, c) {
      const seen = c.sent.length, press = HAND[part](c, i), hit = (kind) => c.sent.slice(seen).find((e) => (e[0] === 'done' && at.part !== 'last') || (kind !== 'done' && e[0] === 'act' && !['up', 'ink', 'read', 'keep'].includes(e[1].type))), at = stage.c.data.d[part]
      const shown = part === 'run-duel' && i === 0 && !c.data.ask && stage.c.data.run[at.kind === 'first' ? 'start' : at.kind]   // 点数已经来了：看它演完，手不用动
      await w.until(() => { if (!c.live || hit(shown ? 'done' : '')) return true; if (!shown) press(); return false }, part + (shown ? ' 演完' : ' 有反应'), 9000)
      log.push('hand ' + part + ' ' + JSON.stringify((hit('') || [])[1] || {}))
    },
    async continueSide() {
      const c = stage.c.kids['q-shell']
      await w.until(() => c.live && c.data.st.read && c.data.st.ready && c.data.view.show, '答对后露出继续')
      await sleep(100)
      assert.ok(w.scene === 'quiz' && c.live && c.data.st.read && c.data.st.ready, '没点继续就退题了')
      c.onNext()
      await w.until(() => w.scene === 'story', '回故事')
    },
    async enter() { page.loadData(true); await sleep(30); if (page.data.storyIntro.show) { log.push('intro'); page.startStoryIntro() } await sleep(20) },
    /** 走完下一站；这一章读完了先点「下一章」 */
    async stop(kind) { if (page._chapterTrailNext) { page.onStoryDone(); await sleep(60) } const n = done.size + 1; call('GET', '/dev/stop', { topicId: o.topic, stop: n, kind: kind || 'image' }); done.add(n); page.loadData(); await sleep(170) },
    /** 切到后台、回来：页面和总控都收得到 */
    hide() { page.onHide(); if (stage.c) stage.c.pageLife('hide') }, show() { page.onShow(); if (stage.c) stage.c.pageLife('show') },
    kept: () => Object.fromEntries(global.wx.getStorageInfoSync().keys.map((k) => [k, global.wx.getStorageSync(k)])),
    close() { if (stage.c) stage.c.stop(); page._playDisposed = true; page._diceFree() } }
  return w
}
// 体力归零仍能读正文。读完后从背包点恢复，退出重进也要再点一次。
async function openBall(w) {
  const p = w.page, d = p.data
  await w.until(() => d.order === 'read' && d.chapterFull && !d.chapterGate.show && !d.routeFly.show && d.chapterParas.length && d.chapterParas.length <= d.paraLimit, '读完正文')
  await sleep(200)
  if (w.run.road.over) { await w.until(() => w.scene === 'ball', '走完最后一站，球自己来'); return }
  assert.equal(w.scene, 'story', '没点恢复就弹球了')
  assert.ok(w.run.zero.includes('sta') && d.bagRunOn, '背包没有归零的体力')
  await p.openThemeBackpack()
  assert.ok(d.themeBackpackOpen && d.themeBag.healRow && !d.themeBagBusy, '背包不能点恢复')
  await p.onThemeBagAction({ detail: { operation: 'HEAL' } })
  await w.until(() => !d.themeBackpackOpen && w.scene === 'ball', '收起背包进入恢复球')
}
/** 章首领路卡被到站卡接管后，按 nextSeat 的可见条件检查实际显示的那一张。 */
function chapterReady(d, next) {
  const { dice, chapter, advancedPlay } = d
  if (require('./order.js').layerOf(d) !== 'story' || d.order !== 'read' || d.chRide || d.chEnter || dice.fly || !d.modern) return false
  if (dice.lock || dice.rise || dice.shade || /^down/.test(dice.fall) || d.storyMap || d.quiz.show || d.playKit.show || d.diceReview) return false
  if (dice.ready && dice.scene !== 'story') return false
  const title = dice.on && dice.storyTitle != null ? dice.storyTitle : chapter.name
  const node = d.nodes.find(n => n.nodeId === d.nextNode?.nodeId)
  if (chapter.id !== next.id || chapter.ending || !title || title !== next.name || node?.chapterId !== next.id) return false
  const visible = m => m?.card && !m.covered && !m.done && m.ch === next.id && m.id === node.nodeId && m.name === node.name && !!m.name
  if (visible(dice.leads?.[next.id])) return true
  const seat = dice.seat
  return seat?.see && seat.id === node.nodeId && d.chapterParas.length <= d.paraLimit &&
    (!advancedPlay.show || dice.inn && !dice.inn.off || !advancedPlay.err) && visible(dice.cards?.[seat.id])
}

async function crossChapter(w, stand) {
  const p = w.page, d = p.data, next = p._chapterTrailNext
  const first = d.chapterCards.find(c => !c.opening && !c.ending)
  const expectGate = d.carol || next.id === first?.id
  const set = p.setData
  // 记录两次采样之间闪过的开场门，章末完成页仍须正常出现。
  let opened = false
  if (!expectGate) p.setData = function (patch, cb) {
    if (patch.chapterGate?.show && !patch.chapterGate.endOnly) opened = true
    return set.call(this, patch, cb)
  }
  try {
    p.onStoryDone()
    await w.until(() => d.chapterGate.show && d.chapterGate.endOnly, '章末')
    if (stand) await stand(w, 'over')
    // 从章末离开再进已换页，不能点旧页的门。
    if (w.page === p) {
      assert.ok(d.chapterGate.show && d.chapterGate.endOnly, '章末未点就消失')
      p.continueChapterGate()
    }
    if (expectGate) {
      await w.until(() => d.chapterGate.show && !d.chapterGate.endOnly, '下一章开场')
      p.continueChapterGate()
      return
    }
    // 每次取当前页，返回重进后也核对同一章的标题和站卡。
    const landed = () => w.until(() => {
      const page = w.page, now = page.data
      assert.ok(!opened && !(now.chapterGate.show && !now.chapterGate.endOnly), '续章不应出现整屏开场')
      if (now.routeFly.show && now.routeFly.card?.leg) { page.onRouteFlyGo(); return false }
      return chapterReady(now, next)
    }, '新章标题和去处卡落定')
    await landed()
    if (stand) { await stand(w, 'chapter2'); await landed() }
    assert.equal(w.page.data.chapterGate.show, false, '续章正文不能被章门盖住')
  } finally { p.setData = set }
}

async function walkStep(w, stand) {
  const p = w.page, d = p.data
  if (p._chapterTrailNext) await crossChapter(w)
  await w.until(() => d.order === 'read' && !d.chapterGate.show && !d.routeFly.show, '进入正文')
  if (!w.run.zero.includes('sta')) return w.stop()
  const posts = () => w.log.filter(l => l.endsWith('/run/heal')).length
  let before = posts()
  await openBall(w)
  if (stand) await stand(w, 'ball')
  if (w.page !== p) {
    before = posts()
    await openBall(w)
  }
  assert.equal(w.scene, 'ball')
  assert.equal(posts(), before, '没碰球就交了恢复')
  await w.tap('run-ball')
  await w.until(() => !w.run.zero.length, '撞满')
  await w.until(() => w.scene === 'story', '回故事')
  assert.equal(posts() - before, 1, '恢复只交一次')
}
fast()
module.exports = { crossChapter, walkStep, open, fetched, sleep, mock, H, X }
