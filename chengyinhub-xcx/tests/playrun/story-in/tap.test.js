'use strict'
// 第 9、16 条：开了掷骰的主题，点一站题就在故事里展开。每个会出站点卡的入口各一条：站点卡一次没出，点下去到题出来，屏上一直有故事或题
const test = require('node:test'), assert = require('node:assert/strict')
const { open, clean, sleep } = require('./kit.js')
const tap = (id) => ({ currentTarget: { dataset: { nodeid: id } } })
const start = async (t, o) => { const w = await open(Object.assign({ sky: true }, o)); t.after(() => w.close()); await w.opening(); await w.ready(1); return w }
const finish = async (w, n) => { await w.give('choice', true); await w.go(); await w.until(() => w.done.has(n), '第 ' + n + ' 站走完'); await w.until(() => w.scene === 'story', '回故事') }

for (const [name, o] of [['真机 Skyline', { sky: true }], ['WebView', { sky: false }], ['作者配成整屏的', { sky: false, present: 'fullscreen' }]]) test('章末那一行，第一站到第三站（跨章）：' + name, async (t) => {
  const w = await start(t, o)
  for (const n of [1, 2, 3]) {
    if (n > 1) await w.ready(n)
    assert.equal(w.page.data.nextNode.nodeId, 9000 + n); assert.ok(!w.paras().some((p) => p.kind === 'game'), '这种站本来不在正文里')
    await w.watch(() => w.end(), w.can, '第 ' + n + ' 站的题'); clean(assert, w)
    const from = w.shell.data.data.from; assert.ok(from && from.length, '题不是从故事里的字长出来的'); assert.equal(w.page._quizNow.nodeId, String(9000 + n))
    await finish(w, n); assert.equal(w.cards, 0, '答完接着走出了站点卡')
  }
})
test('快点两下：只开一次', async (t) => {
  const w = await start(t); await w.watch(() => { w.end(); w.end(); w.page.openSheet(w.node(1)); w.page.openSheet(w.node(1)) }, w.can, '题'); clean(assert, w)
  await w.until(() => w.paras().some((p) => p.kind === 'game'), '题盖住以后那一格补上')
  assert.equal(w.srv.sent.filter((s) => s[0] === 'start').length, 1); assert.equal(w.paras().filter((p) => p.kind === 'game').length, 1); assert.deepEqual(w.asked, ['开启定位'])
})
test('故事里的站：点卡直接开，不弹开始弹窗', async (t) => {
  const w = await start(t, { placed: false, at: 'none' }); await w.at(1)
  await w.watch(() => w.card(1), w.can, '题'); clean(assert, w); assert.equal(!!w.page.data.kitStart.show, false); assert.deepEqual(w.asked, [], '故事里的玩法站不问定位')
})
test('故事里的站：读到就自己开，照旧先让玩家读完', async (t) => {
  const w = await start(t, { placed: false, at: 'none' }); await w.at(1); w.read(1); await w.until(() => w.kit.kit, '题到了'); assert.equal(w.kit.quiz, 'wait')
  await w.watch(() => {}, w.can, '题'); clean(assert, w)
})
const DOORS = {
  '地图上搜到的站': (w) => w.page.onSearchPick({ detail: { lat: 31.2, lng: 121.4, nodeId: 9001 } }),
  '延伸任务里的「去做」': (w) => w.page.openStoryTask(tap(9001)),
  '到站被拦以后「改去」的那一站': (w) => { w.page.setData({ arrivalGuard: { nodeId: '9002', fallbacks: [{ nodeId: '9001', name: '第1站' }] } }); w.page.openArrivalFallback(tap(9001)) },
  '背包里打开任务': (w) => { w.page.setData({ 'themeBag.actionRows': [{ operation: 'OPEN_QUEST', openable: true, enabled: true, nodeId: 9001 }] }); w.page.onThemeGameplayAction({ currentTarget: { dataset: { index: 0, open: true } } }) },
  '商家页交回来的': (w) => { w.page.queueStartGame(w.node(1)); w.page._consumePendingStart() },
}
for (const [name, go] of Object.entries(DOORS)) test(name, async (t) => { const w = await start(t); await w.watch(() => go(w), w.can, '题'); clean(assert, w) })
test('开着小地图时搜到的站：先回故事再开', async (t) => {
  const w = await start(t); w.page.setData({ storyMap: true }); w.page.onSearchPick({ detail: { lat: 31.2, lng: 121.4, nodeId: 9001 } }); assert.equal(w.page.data.storyMap, false); await w.watch(() => {}, w.can, '题'); clean(assert, w)
})
test('做到一半退出，重进接着做', async (t) => {
  const a = await start(t); a.end(); await a.until(a.can, '题'); await a.give('choice', false); a.close()
  const b = await open({ sky: true, user: a.user, store: a.kept(), done: a.done }); t.after(() => b.close()); await b.enter(); await b.until(() => b.scene === 'story', '进故事'); await b.ready(1); assert.equal(b.cards, 0)
  await b.watch(() => b.end(), b.can, '题'); clean(assert, b)
})
test('题里按返回：回到故事原来的地方，再点还能开；来回三次，故事每次都露回来', async (t) => {
  const w = await start(t); w.end(); await w.until(w.can, '题')
  for (const again of [() => w.page.openSheet(w.node(1)), () => w.card(1), () => w.card(1)]) {
    await w.until(() => w.page.data.quiz.veil, '正文收起'); w.shell.onClose(); await w.until(() => !w.kit.kit && w.scene === 'story', '回故事'); await w.until(() => !w.page.data.quiz.veil, '正文露回来', 1500); assert.equal(w.cards, 0)
    await w.watch(again, w.can, '题'); clean(assert, w)
  }
})
// 开局在按钮里等（start-wait.js）：没回来故事原样留着，八秒写「再试一次」；老面板、空白都不出
const wait = (w) => (w.page.data.act || {}).task9001, plain = (w) => { assert.equal(w.cards, 0); assert.notEqual(w.page.data.advancedPlay.show, true); assert.equal(require('./kit.js').onScreen(w), 'story') }
test('没打开（断网）：故事还在，按钮写「再试一次」，网回来点了能开', async (t) => {
  const w = await start(t); let off = true; w.srv.cut = (r) => off && r.url.includes('/advanced/start')
  w.end(); await w.until(() => wait(w) === 'again', '再试一次', 9000); plain(w)
  off = false; await w.watch(() => w.page.openSheet(w.node(1)), w.can, '题'); clean(assert, w)
})
test('玩法一直没消息：故事还在，等着，久了写「再试一次」，不一直空等', async (t) => {
  const w = await start(t); const was = w.app.sendRequest; w.app.sendRequest = (r) => (r.url.includes('/advanced/start') ? undefined : was(r))
  w.end(); await w.until(() => wait(w) === 'wait', '等着'); plain(w); await w.until(() => wait(w) === 'again', '再试一次', 9000); plain(w)
})

/* 老卡上原来的几道关，照样先判 */
const shut = async (w, go, say) => { const n = w.toasts.length; go(); await sleep(60); assert.equal(w.cards, 0); assert.equal(w.page.data.advancedPlay.show, false, '没拦住'); assert.equal(w.page.data.chapterFull, true, '故事收走了'); assert.match(w.toasts.slice(n).join('|'), say); assert.deepEqual(w.asked, []) }
test('这几道关照样拦：没解锁、停用、还没轮到、队长没放行、路线同步中', async (t) => {
  const w = await start(t), p = w.page, n = (x) => Object.assign({}, w.node(1), x)
  await shut(w, () => p.openSheet(n({ locked: true, unlockAfterNodeId: 9002 })), /先完成「第2站」才会解锁/)
  await shut(w, () => p.openSheet(n({ paused: true })), /本站已暂停/)
  await shut(w, () => p.openSheet(w.node(2)), /先完成：第1站/)
  const hold = p._leadHolds; p._leadHolds = () => true; await shut(w, () => w.end(), /等队长放行/); await shut(w, () => p.startGame(w.node(1)), /等队长放行/); p._leadHolds = hold
  const sync = p._routeInteractionBlocked; p._routeInteractionBlocked = () => true; await shut(w, () => p.openSheet(w.node(1)), /路线状态同步中/); p._routeInteractionBlocked = sync
  p._playable = false; p.setData({ timeBanner: '还没到开放时间' }); await shut(w, () => p.openSheet(w.node(1)), /还没到开放时间/); p._playable = true
  await w.watch(() => w.end(), w.can, '题'); clean(assert, w)
})
test('本场已结束：不开', async (t) => { const w = await start(t); w.page.setData({ 'lead.ended': true }); w.page.openSheet(w.node(1)); await sleep(40); assert.equal(w.cards, 0); assert.equal(w.page.data.advancedPlay.show, false); assert.ok(w.toasts.includes('本场已结束')) })
test('通用局：先开始任务，成功了接着开题；要先选花费的去背包', async (t) => {
  const w = await start(t), p = w.page, sent = []; p._hasGenericProofFlow = () => true; p._bagAgain = () => {}   // 假的任务行只写在画面数据里，背包跟着这一局重排会把它盖掉；真的行在主题背包那份里
  const row = (x) => p.setData({ 'themeBag.actionRows': [Object.assign({ kind: 'QUEST', nodeId: 9001, operation: 'QUEST_START', enabled: true, key: 'k', costOptions: [], frozenIndex: -1 }, x)] })
  p._themeGameplayCommand = (c) => { sent.push(c.operation); p.setData({ 'themeBag.actionRows': [] }); return Promise.resolve(true) }
  row({ costOptions: [1, 2] }); w.end(); await w.until(() => p.data.themeBackpackOpen, '背包'); assert.equal(p.data.advancedPlay.show, false); assert.equal(w.cards, 0); p.setData({ themeBackpackOpen: false })
  row(); await w.watch(() => w.end(), w.can, '题'); clean(assert, w); assert.deepEqual(sent, ['QUEST_START'])
})
test('商家站：照旧去商家页', async (t) => {
  const w = await start(t), to = []; global.wx.navigateTo = (o) => to.push(o.url); w.page.setData({ mode: 2 }); w.page.openSheet(Object.assign({}, w.node(1), { merchantId: 5, arrived: false })); await sleep(20)
  assert.deepEqual(to, ['/pages/play/merchant/index?nodeId=9001']); assert.equal(w.cards, 0); assert.equal(w.page.data.advancedPlay.show, false)
})
test('做完的站：只说一句它的结果', async (t) => { const w = await start(t); w.end(); await w.until(w.can, '题'); await finish(w, 1); w.page.openSheet(w.node(1)); assert.equal(w.cards, 0); assert.match(w.toasts.slice(-1)[0], /^第1站 · /) })

/* 新题面接不了的 */
for (const k of ['photoCheck', 'scan', 'soundWave']) test('新题面接不了的（' + k + '）：直接开它现在的画面', async (t) => {
  const w = await start(t, { kinds: [k] }); w.end(); await w.until(() => w.kit.kit || w.page.data.advancedPlay.show && !w.page.data.advancedPlay.inline, '开了'); await sleep(40)
  assert.equal(w.cards, 0); assert.equal(w.tx, 0); assert.equal(!!w.kit.quiz, false); assert.equal(w.page.data.advancedPlay.show, true); assert.notEqual(require('./kit.js').onScreen(w), 'none')
})
test('老任务页的题（没有新玩法配置）：直接进任务页', async (t) => {
  const w = await start(t, { body: (d) => d.nodes.forEach((n) => { n.validationMethod = 1; n.question = '几点' }), bare: true }); w.end(); await w.until(() => w.page.data.screen === 'gamePlay', '任务页'); assert.equal(w.cards, 0); assert.equal(w.page.data.game.nodeId, 9001)
})
test('没有玩法、只要到达的站：点了就走到达；读到它不替玩家到站', async (t) => {
  const w = await start(t, { bare: true }); w.page._quizRead(9001); w.page.startGame(w.node(1)); await sleep(30); assert.deepEqual(w.sent, []); w.page._quizAsk(9001)
  await w.watch(() => w.end(), () => w.done.has(1), '到站'); assert.equal(w.cards, 0); assert.deepEqual(w.sent, [{ n: 1 }]); assert.deepEqual(w.asked, ['开启定位']); assert.ok(w.film.every((r) => r[1] === 'story'))
})
test('到站以后还要检定的：不拿站点卡垫着', async (t) => {
  const w = await start(t), p = w.page, was = w.app.sendRequest, got = []
  p.arrive = require('../../helpers/route-playthrough-page.js').loadPageConfig().arrive; p._withThoughtSync = () => Promise.resolve({ code: 500, errorCode: 'CHECK_REQUIRED' })   // 真的 arrive，回执换成要检定
  w.app.sendRequest = (r) => (r.url === '/api/play/encounter' ? (got.push(1), setImmediate(() => r.success({ code: 200, data: { roleView: { a: 1 } } }))) : was(r))
  w.end(); await w.until(w.can, '题'); await w.give('choice', true); await w.go(); await w.until(() => p.data.stationRole, '问到检定'); assert.equal(w.cards, 0); assert.equal(got.length, 1)
})
test('到站被拦、能申诉的：再点这一站能申诉', async (t) => {
  let yes = true; const w = await start(t, { say: () => yes }), p = w.page; let n = 0; p.appealArrivalFromSheet = () => { n += 1 }; p.setData({ arrivalGuard: { nodeId: '9001', appealable: true, message: '速度太快', fallbacks: [] } })
  yes = false; w.end(); await w.until(() => n, '申诉'); assert.deepEqual(w.asked, ['本次到达未记录']); assert.equal(w.cards, 0); yes = true; await w.watch(() => w.end(), w.can, '题'); clean(assert, w)
})
test('没开掷骰的主题：照旧出站点卡', async (t) => {
  const w = await open({ dice: false, rolls: null, topic: 9 }); t.after(() => w.close()); await w.enter(); await w.until(() => w.page.data.nextNode, '首屏'); await sleep(30); w.page.openSheet(w.node(1)); assert.equal(w.page.data.sheet.show, true); assert.equal(w.page.data.sheet.node.nodeId, 9001)
})
