'use strict'
// 真故事页 + 真总控 + 照合同的假服务器：背包、线索、证据卡看得到、点得动。
const test = require('node:test'), assert = require('node:assert/strict')
const { open, opening, seen, sheet, sleep, PICK, rig, X } = require('./kit.js')
const d = (w) => w.page.data, text = (t) => JSON.stringify(t)
const bagButton = 'openThemeBackpack', clueRow = 'openClueDrawer', photoRow = 'openEvidenceCards'
/** 背包模板读得到、而且有东西的那几样（contents、slots 模板不读） */
const shown = (bag) => Object.fromEntries(Object.entries(JSON.parse(JSON.stringify(bag))).filter(([k, v]) => v !== null && !['contents', 'slots'].includes(k)).sort())
/** 让手里这一局变一下，再请总控重读 */
const nudge = async (w, path, q, times = 1) => { for (let i = 0; i < times; i += 1) w.call('GET', path, q); w.page._diceStopped(); await sleep(60) }

test('分点以前没有东西可看也不报错；开局分点以后背包、线索、证据卡都打得开，0 条、0 张有空状态', async (t) => {
  const w = await open({ rolls: [2] }); t.after(() => w.close())
  assert.deepEqual([seen(w, clueRow), seen(w, photoRow)], [0, 0])
  await opening(w)
  assert.deepEqual([d(w).bagRunOn, seen(w, bagButton), seen(w, clueRow), seen(w, 'openCasebook'), seen(w, photoRow)], [true, 1, 1, 0, 1])
  w.page.openThemeBackpack(); assert.equal(d(w).themeBackpackOpen, true); assert.deepEqual(w.stats(), [w.run.stat.hp, w.run.stat.sta, w.run.stat.luck]); assert.deepEqual(w.items(), [])
  assert.match(text(rig.bagOf(w.page).tree()), /背包还是空的/)
  w.page.closeThemeBackpack(); w.page.openClueDrawer(); assert.deepEqual([d(w).clueDrawer.show, d(w).clueDrawer.rows], [true, []]); assert.match(text(sheet(d(w).clueDrawer.rows, '空的')), /空的/); w.page.closeClueDrawer()
  w.page.openEvidenceCards(); assert.deepEqual([d(w).evidence.show, d(w).evidence.count], [true, 0]); assert.match(text(sheet(d(w).evidence.rows, '空的')), /空的/)
})

test('答对一站，那一站送的东西出现；点「使用」服务器的数真的变，页面跟着变；连点只发一次', async (t) => {
  const w = await open({ rolls: [15] }); t.after(() => w.close()); await opening(w)
  await w.right(); await w.until(() => w.items().length, '第一站送的'); assert.deepEqual(w.items(), ['桂花糕'])
  assert.match(d(w).pReward.t, /桂花糕/, '没有「获得」小卡'); assert.equal(seen(w, bagButton), 1)
  w.page.openThemeBackpack(); const was = w.run.stat.sta, ver = w.run.stateVersion
  assert.equal(w.press('USE', 'run:1'), true); assert.equal(d(w).themeBagBusy, true); assert.equal(w.press('USE', 'run:1'), false, '等着的时候还按得动')
  await w.until(() => !d(w).themeBagBusy, '回来'); assert.ok(w.run.stateVersion > ver); assert.ok(w.run.stat.sta > was); assert.deepEqual(w.stats(), [w.run.stat.hp, w.run.stat.sta, w.run.stat.luck]); assert.deepEqual(w.items(), []); assert.equal(w.op('item'), 1)
})

test('服务器一直没回：到点按钮松开、说一声，再点真的再发一次', async (t) => {
  let hold = false
  const w = await open({ rolls: [15], serve: (r) => hold && r.url.endsWith('/run/item') }); t.after(() => w.close()); await opening(w)
  await w.right(); await w.until(() => w.items().length, '东西'); w.page.openThemeBackpack(); hold = true
  assert.equal(w.press('USE', 'run:1'), true); await sleep(300); assert.equal(d(w).themeBagBusy, true, '没到点就松开了')
  await w.until(() => !d(w).themeBagBusy, '松开', 1200); assert.deepEqual(w.toasts.slice(-1), ['还没回来']); assert.deepEqual(w.items(), ['桂花糕'])
  hold = false; const was = w.run.stat.sta; assert.equal(w.press('USE', 'run:1'), true); await w.until(() => w.run.stat.sta > was, '这次成了'); assert.equal(w.op('item'), 2); assert.deepEqual(w.items(), [])
})

test('服务器说不行：按钮马上松开，把它的话说出来，东西还在；没人等的时候别的提示不串过来', async (t) => {
  const w = await open({ rolls: [15] }); t.after(() => w.close()); await opening(w)
  await w.right(); await w.until(() => w.items().length, '东西'); w.page.openThemeBackpack(); w.call('GET', '/dev/fail', { code: 'DR_FULL', times: 1 })
  w.press('USE', 'run:1'); await w.until(() => !d(w).themeBagBusy, '松开'); assert.deepEqual(w.toasts, ['已经是满的']); assert.deepEqual(w.items(), ['桂花糕'])
  w.page._bagFail({ text: '断网了', owed: { op: 'item' } }); w.page._bagFail({ text: '断网了', owed: null }); assert.equal(w.toasts.length, 1)
})

test('等回应的时候站点数据变了、背包又打开一次：不算回来了，丢掉了那句照说', async (t) => {
  let hold = true, late
  const w = await open({ rolls: [15], serve: (r) => { if (!hold || !r.url.endsWith('/run/item')) return false; late = () => r.success(w.call(r.method, r.url, r.data)); return true } }); t.after(() => w.close()); await opening(w)
  await w.right(); await w.until(() => w.items().length, '东西'); w.page.openThemeBackpack(); w.press('DISCARD', 'run:1')
  w.page.rebuild(); await sleep(20); w.page.openThemeBackpack(); assert.equal(d(w).themeBagBusy, true, '重排一次就松开了'); assert.deepEqual(w.toasts, [])
  hold = false; late(); await w.until(() => !w.items().length, '丢掉'); assert.deepEqual([d(w).themeBagBusy, w.toasts], [false, ['丢掉了 桂花糕']])
})

test('同一站两件，问话送的和答对送的：各认各的，各动各的', async (t) => {
  const w = await open({ topic: 9, rolls: [15] }); t.after(() => w.close()); const go = (op, q) => w.call('POST', '/api/play/check/run/' + op, { topicId: 9, ...q })
  go('start', { pet: 'peng' }); go('points', { hp: 5, sta: 9, luck: 1 }); await w.enter(); await w.until(() => w.scene === 'story' && w.page._bagRun, '进故事')   // 幸运留得低：满了就用不掉
  await w.stop('choice'); w.stage.c.onAct({ detail: { type: 'pet.ask', payload: { stop: 2, i: 1 } } }); await w.until(() => w.run.items.some((i) => i.from === 'ask'), '问话送的')
  await w.right(); await w.until(() => w.run.items.filter((i) => i.stop === 2).length === 2, '两件')
  assert.deepEqual(d(w).themeBag.items.filter((i) => i.id.startsWith('run:2')).map((i) => i.id).sort(), ['run:2', 'run:2ask'])
  w.page.openThemeBackpack(); const sent = []; const send = w.app.sendRequest; w.app.sendRequest = (r) => { if (r.url.endsWith('/run/item')) sent.push([r.data.do, String(r.data.stop), r.data.from || '']); return send(r) }
  const left = () => w.run.items.filter((i) => i.stop === 2).map((i) => i.from || 'stop')
  assert.equal(w.press('DISCARD', 'run:2ask'), true); await w.until(() => !d(w).themeBagBusy, '丢掉问话那件'); assert.deepEqual(left(), ['stop'])
  const luck = w.run.stat.luck; assert.equal(w.press('USE', 'run:2'), true); await w.until(() => !d(w).themeBagBusy, '用掉答对那件'); assert.deepEqual([left(), w.run.stat.luck], [[], luck + 1])
  assert.deepEqual(sent, [['drop', '2', 'ask'], ['use', '2', '']])
})

test('问话送的能用的那件也用得掉，答对送的那件不动；断过网再试，记号认的是同一件', () => {
  const run = (list) => ({ items: list }), { mark } = require('../../../pages/playrun/components/run-stage/engine/view.js'), wire = require('../../../pages/playrun/components/run-stage/engine/wire.js')
  const both = run([{ stop: 2, in: 'bag' }, { stop: 2, from: 'ask', in: 'wait' }]), job = (from) => ({ op: 'item', args: { do: 'take', stop: 2, from } })
  assert.deepEqual([mark(both, job()), mark(both, job('ask'))], ['bag', 'wait']); const got = []
  return wire.run({ item: (...a) => { got.push(a); return Promise.resolve({ ok: true }) } }, job('ask')).then(() => assert.deepEqual(got, [['take', 2, 'ask']]))
})

test('线索里没有玩家的答案；证据数的是照片；答一题线索不多一条', async (t) => {
  const w = await open({ rolls: [15] }); t.after(() => w.close()); await opening(w)
  await w.stop('image'); await w.stop('choice'); await w.stop('spell'); await w.until(() => w.run.answers.length === 3, '三站')
  w.page.openClueDrawer(); const rows = () => d(w).clueDrawer.rows.map((r) => [r.a, r.t, r.d])
  assert.ok(rows().some((r) => r[1] === w.run.clue), '开局赢来的线索不在'); assert.ok(!text(sheet(d(w).clueDrawer.rows)).includes('等她来'), '答案混进线索了')
  assert.deepEqual([d(w).evidenceCount, w.page._bagRun.panel.photos(w.run, d(w).nodes).length], [1, 1]); w.page.openEvidenceCards(); assert.deepEqual([d(w).evidence.count, d(w).evidence.rows[0].photo], [1, 'https://example.com/a.jpg'])
  const n = rows().length; await w.stop('choice'); await w.until(() => w.run.answers.length === 4, '第四站'); await sleep(40); assert.equal(rows().length, n, '答一题不该多一条线索'); assert.equal(d(w).themeBag.taskRows.filter((x) => x.id !== 'side').length, d(w).nodes.filter((x) => x.chapterId === d(w).chapter.id).length)
})

test('恢复球没弹：背包里那一行进恢复球，撞完回故事', async (t) => {
  let w; const quiet = (r) => { if (!w || !r.url.startsWith('/api/play/check/run/')) return false; const x = w.call(r.method, r.url, r.data); if (x.data && x.data.place) x.data.place.noBall = [1, 2, 3, 4, 5, 6, 7, 8]; r.success(x); return true }
  w = await open({ rolls: [15], serve: quiet }); t.after(() => w.close()); await opening(w)
  await nudge(w, '/dev/wrong', { stop: 1, kind: 'choice' }, w.run.stat.hp); await w.until(() => w.run.zero.includes('hp'), '没心了'); await sleep(400); assert.equal(w.scene, 'story', '球自己弹了')
  w.page.openThemeBackpack(); assert.equal(d(w).themeBackpackTab, 'game'); assert.equal(w.press('HEAL'), true); assert.equal(d(w).themeBackpackOpen, false)
  await w.until(() => w.scene === 'ball', '恢复球'); await w.tap('run-ball'); await w.until(() => !w.run.zero.length, '撞满'); await w.until(() => w.scene === 'story', '回故事'); assert.equal(d(w).themeBag.healRow, null); assert.ok(w.run.stat.hp > 0)
})

test('按返回：背包、线索、证据卡开着只关它，不离开故事、不弹确认；都关了再按才问', async (t) => {
  const w = await open({ rolls: [15] }); t.after(() => w.close()); await opening(w); const leave = () => d(w).leavePop.show
  for (const [go, on] of [['openThemeBackpack', () => d(w).themeBackpackOpen], ['openClueDrawer', () => d(w).clueDrawer.show], ['openEvidenceCards', () => d(w).evidence.show]]) {
    w.page[go](); assert.equal(on(), true); w.page.openLeaveConfirm(); assert.deepEqual([on(), !!leave(), w.scene], [false, false, 'story'], go)
  }
  w.page.openLeaveConfirm(); assert.equal(leave(), true)
})

for (const [name, off] of [['急停', async (w) => { w.call('GET', '/dev/off', { on: 1 }); await w.stop(); await w.until(() => !d(w).dice.on, '关掉'); w.call('GET', '/dev/off', { on: 0 }) }]]) {
  test(name + '：背包回到原样，按钮和行也回去，还没弹完的「获得」不弹；开着的线索换回原来的行', async (t) => {
    const w = await open({ rolls: [15] }); t.after(() => w.close()); const was = shown(d(w).themeBag); await opening(w); await w.right(); await w.until(() => w.items().length, '东西'); w.page.openClueDrawer()
    await off(w); const bag = d(w).themeBag; assert.equal(w.page._bagRun, null); assert.deepEqual([bag.taskRows, bag.healRow], [null, null])
    assert.deepEqual(shown(bag), was)
    assert.deepEqual([d(w).bagRunOn, seen(w, clueRow), seen(w, photoRow), d(w).themeBagBusy, w.page._gains], [false, 0, 0, false, []]); assert.ok(d(w).clueDrawer.rows.every((r) => r.t === '已完成'), text(d(w).clueDrawer.rows))
  })
}

// 按钮版也是这一局的数（dice-run.js 的 _dicePanels，tests/playrun/bag 同一条），不回原样
test('换成按钮版：背包、按钮和行还是这一局的，还没弹完的「获得」不弹', async (t) => {
  const w = await open({ rolls: [15] }); t.after(() => w.close()); await opening(w); await w.right(); await w.until(() => w.items().length, '东西'); const was = w.items()
  w.page._diceFail(true); assert.deepEqual(w.page._gains, []); await w.until(() => w.page._bagRun && w.items().length, '按钮版的背包')
  assert.deepEqual(w.items(), was); assert.deepEqual([d(w).bagRunOn, d(w).themeBagBusy], [true, false])
})

test('按钮版点「再试一次」骰子又来了：背包接着用', async (t) => {
  const w = await open({ rolls: [15] }); t.after(() => w.close()); await opening(w); await w.right(); await w.until(() => w.items().length, '东西')
  const was = w.items(); w.page._diceFail(true); await sleep(60); assert.deepEqual(w.items(), was); w.stage.c = null; w.page.onDiceAgain(); await w.until(() => d(w).dice.ready && w.items().length, '回来'); assert.deepEqual(w.items(), was); assert.equal(d(w).bagRunOn, true)
})

test('面板开着时宠物和骰子那一层让开，不压在面板和按钮上；关了就回来', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(X, 'pages/play/index.wxml'), 'utf8'), e = /class="dice-stage [^"]*?\{\{([^}]*)\? 'is-hid'/.exec(src)[1]
  const none = Object.fromEntries(['routeFly', 'chapterGate', 'sheet', 'mapPopup', 'storyTasks', 'kitStart', 'casebook', 'journeyRewards', 'charOv', 'scoreOv'].map((k) => [k, {}])), hid = (more) => !!new Function('d', 'with(d){return (' + e + ')}')(Object.assign(none, { cast: { bill: {}, card: {} } }, { storyMap: false, startModeSheetShow: false, lead: {}, sky: false, pSheet: '', themeBackpackOpen: false, sessionToolsOpen: false, clueDrawer: { show: false }, evidence: { show: false }, dice: { scene: 'story' }, chEnter: '', screen: '', album: {}, playKit: {} }, more))
  assert.equal(hid({}), false); for (const o of [{ themeBackpackOpen: true }, { sessionToolsOpen: true }, { clueDrawer: { show: true } }, { evidence: { show: true } }, { startModeSheetShow: true }, { lead: { exists: true, status: 1 } }]) for (const sky of [true, false]) assert.equal(hid({ ...o, sky }), true, JSON.stringify(o))
})
