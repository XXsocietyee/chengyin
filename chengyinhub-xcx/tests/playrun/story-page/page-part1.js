'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const { open, sleep, fetched } = require('./kit.js')
const { runs, opening, to, mid } = require('./page-helpers.js')

test('真页面从开局走到结局、护照，先后不乱', async (t) => {
  const w = await open({ rolls: [15, 19, 18], ending: { id: 900, name: '尾声', blocks: [{ type: 'text', key: 'z', content: '故事讲完了。' }] } }); t.after(() => w.close())
  await w.enter(); assert.equal(w.page.data.chapterParas.length, 0, '还没掷就露了正文'); await w.until(() => w.scene === 'open', '开局')
  assert.ok(!w.log.some((l) => l.startsWith('fall')), '开局时故事页还没露过，没有哪一页可倒'); assert.equal(w.page.data.order, 'dice'); assert.equal(w.page.data.dice.lock, true)
  await opening(w); const d = () => w.page.data
  await w.until(() => d().chapterParas.some((p) => p.text === '第1章开头。'), '看完路线图铺正文'); await w.until(() => d().order === 'read', '开场放完'); assert.equal(d().dice.lock, false); assert.equal(d().dice.veil, false)
  await to(w, (r) => r.canRoll === 'mid')
  const m = d().dice.mid; assert.ok(m, '没有路上的骰子'); assert.equal(m.d.state, 'idle'); assert.equal(d().chapterParas[m.at].bk, 't' + w.run.place.afterStop)
  assert.ok(Object.keys(d().dice.echo).length, '做完的站没换成手写记号')
  w.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind: 'mid', from: null } } }); await w.until(() => w.scene === 'duel', '掷骰'); assert.equal(d().dice.mid.d.state, 'opening'); assert.ok(w.log.includes('fall down'))
  await w.tap('run-duel'); await w.until(() => w.run.mid, '掷出'); assert.equal(d().dice.mid.d.die, null, '没演完就露点数')
  await w.tap('run-duel'); await w.until(() => w.scene === 'story', '回故事'); assert.equal(d().dice.mid.d.state, 'done'); assert.ok(d().dice.side.d.title)
  w.page.onDiceAct({ detail: { type: 'open-question', payload: { where: 'side' } } }); await w.until(() => w.scene === 'quiz', '支线题'); assert.equal(d().dice.side.d.state, 'opening'); await w.tap('q-shell'); await w.until(() => w.run.side.done, '支线做完'); await w.continueSide(); assert.equal(d().dice.side.d.state, 'done')
  await to(w, (r) => r.canRoll === 'end'); assert.equal(d().allDone, true); assert.equal(d().dice.end.state, 'idle'); assert.equal(d().showFinish, false, '没掷结尾就弹了通关')
  w.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind: 'end', from: null } } }); await w.tap('run-duel'); await w.until(() => w.run.end, '掷出'); if (!w.run.end.final) await w.tap('run-duel', 1); await w.tap('run-duel')
  await w.until(() => w.scene === 'ending' || w.scene === 'read', '结局'); if (w.scene === 'ending') await w.tap('story-ending')
  await w.until(() => d().chapter.ending && d().chapterParas.some((p) => p.text === '故事讲完了。'), '原来的结局照讲'); assert.equal(d().dice.veil, false)
  w.page.onStoryDone(); await w.until(() => w.scene === 'ending', '最后一屏'); await w.tap('story-ending'); await w.until(() => w.scene === 'passport', '护照'); w.stage.c._go({ type: 'broken', part: 'run-passport' }); await w.until(() => w.stage.c.data.still, '护照画不起来，给能继续的静态画面'); assert.equal(w.scene, 'passport')
  const s = w.stage.c.data.still; assert.deepEqual([s.num, s.btn, s.btn2], [w.run.card.serial, '回到票夹', '这一趟的记录'])
  w.stage.c.onPress({ currentTarget: { dataset: { on: 'still', do: s.do2 } } }); await sleep(20); assert.equal(d().pSheet, 'recap', '记录打不开')
})

test('结局讲完接着演护照：站名、票上的字都给到，按返回回到结局，演完回票夹；看过一次的再进来直接是盖好章的那一页', async (t) => {
  const go = { rolls: [15, 19, 18], ending: { id: 900, name: '尾声', blocks: [{ type: 'text', key: 'z', content: '故事讲完了。' }] } }, w = await open(go); t.after(() => w.close())
  await opening(w); await mid(w); await to(w, (r) => r.canRoll === 'end')
  w.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind: 'end', from: null } } }); await w.tap('run-duel'); await w.until(() => w.run.end, '掷出'); if (!w.run.end.final) await w.tap('run-duel', 1); await w.tap('run-duel')
  await w.until(() => w.scene === 'ending' || w.scene === 'read', '结局'); if (w.scene === 'ending') await w.tap('story-ending'); await w.until(() => w.page.data.chapterParas.some((p) => p.text === '故事讲完了。'), '讲结局'); w.page.onStoryDone()
  await w.until(() => w.scene === 'ending', '最后一屏'); await w.tap('story-ending'); await w.until(() => w.scene === 'passport', '护照')
  const book = () => w.stage.c.data.d['run-passport']; assert.equal(book().trips[0].stops.length, 8); assert.equal(book().trips[0].serial, w.run.card.serial); assert.deepEqual([book().ticket.tag, book().ticket.go], ['已通关', '查看记录']); assert.equal(w.page.data.dice.veil, true)
  const M = require('../../../pages/playrun/components/run-passport/model.js'), all = (d) => M.contents(d.trips[0], (u) => u), first = JSON.parse(JSON.stringify(all(book())))
  assert.equal(w.page._diceBack(), true); await w.until(() => w.scene === 'read', '返回接住'); w.page._diceTail(); await w.until(() => w.scene === 'passport', '再点还能看')
  const pages = global.getCurrentPages, wxBack = wx.navigateBack, wxTo = wx.redirectTo, went = []; t.after(() => { global.getCurrentPages = pages; wx.navigateBack = wxBack; wx.redirectTo = wxTo })
  wx.navigateBack = (o) => went.push(o.delta); wx.redirectTo = (o) => { went.push(o.url); o.fail({}) }
  global.getCurrentPages = () => [{ route: 'subpackageMember/signup/index' }, { route: 'pages/play/index' }]; w.stage.c.onDone({ currentTarget: { dataset: { part: 'run-passport' } }, detail: {} }); await sleep(20); assert.deepEqual(went, [1], '票夹就在下面，退回去'); assert.equal(w.page._diceBack(), true, '正在走，返回不算'); w.page._diceHome = false   // 假的退回去没有真的走，放开再试下一种
  global.getCurrentPages = () => [{ route: 'pages/play/index' }]; w.stage.c.onDone({ currentTarget: { dataset: { part: 'run-passport' } }, detail: {} }); await sleep(20); assert.match(went[1], /^\/subpackageMember\/signup\/index\?topicId=/); await w.until(() => went.length >= 3, '走不了自己再试'); assert.equal(went[2], went[1]); assert.equal(w.scene, 'passport', '不露故事页')
  const store = w.kept(); w.close(); const b = await open({ ...go, user: w.user, done: w.done, store }); t.after(() => b.close()); await b.enter(); await b.until(() => b.scene === 'passport', '再进来直接是护照'); assert.ok(!b.log.some((l) => l.startsWith('view ending')), '又过了一遍结局')
  await b.until(() => b.stage.c.data.d['run-passport'].trips[0].stops.length === 8, '站名补上'); const p = b.stage.c.data.d['run-passport']; await b.until(() => JSON.stringify(all(b.stage.c.data.d['run-passport'])) === JSON.stringify(first), '票夹重开').catch(() => {}); assert.deepEqual(JSON.parse(JSON.stringify(all(b.stage.c.data.d['run-passport']))), first, '走完当场打开和从票夹打开，每一面的字和图不一样'); assert.deepEqual([p.seen, p.wait, p.trips[0].serial], [true, false, b.run.card.serial]); assert.deepEqual(p.actions.map((a) => a.text), ['分享', '再走一条线', '这一趟的记录'])
  // 「这一趟的记录」：完成面板盖在书上，关掉还是这本书，不出故事、不离开；还能再开
  let left = 0; b.page.goBackDetail = () => { left += 1 }
  for (let i = 0; i < 2; i += 1) { b.stage.c.onAct({ detail: { type: 'record' } }); await b.until(() => b.page.data.pSheet === 'recap', '这一趟的记录'); assert.equal(b.scene, 'passport', '书撤了'); b.page.closePSheet(); await b.until(() => !b.page.data.pSheet, '关掉'); await sleep(20); assert.deepEqual([b.scene, b.page.data.chapterFull && !b.page.data.dice.veil, left, !!b.page._diceEnded], ['passport', false, 0, false], '没回到护照') }
  b.stage.c.onAct({ detail: { type: 'back' } }); await b.until(() => b.scene === 'read' && !b.page.data.dice.veil, '返回，故事在'); b.page._diceTail(); await b.until(() => b.scene === 'passport', '再点还是那一页'); assert.equal(b.stage.c.data.d['run-passport'].seen, true); assert.ok(!b.log.includes('page tale-done'), '又走了一遍先后表')
})

test('没有掷骰的主题：不取分包、不发请求、不放节点，正文和现在一样', async (t) => {
  const n = fetched.length, w = await open({ topic: 9, dice: false }); t.after(() => w.close()); await w.enter()
  assert.equal(fetched.length, n); assert.deepEqual(runs(w), []); assert.equal(w.page.data.dice.on, false); assert.deepEqual(Object.keys(w.page.data.dice).filter((k) => !['on', 'look', 'pal', 'leads', 'cards', 'seat', 'maps', 'mini'].includes(k)), []); assert.equal(w.page._dice, undefined)
  assert.ok(w.page.data.chapterParas.length); assert.ok(w.page.data.chapterParas.every((p) => !('bk' in p)))
  await w.stop(); assert.deepEqual(runs(w), []); assert.equal(w.stage.c, null)
})

test('关掉重进：做到一半的那一掷自己打开，不露点数', async (t) => {
  const a = await open({ rolls: [15, 6, 2] }); await opening(a); await to(a, (r) => r.canRoll === 'mid')
  a.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind: 'mid' } } }); await a.tap('run-duel'); await a.until(() => a.run.phase === 'ASK', '问重掷'); a.close()
  const b = await open({ user: a.user, done: a.done }); t.after(() => b.close()); await b.enter(); await b.until(() => b.scene === 'duel', '接着问'); assert.equal(b.page.data.chapterParas.length, 0)
  await b.tap('run-duel', 1); await b.until(() => b.run.mid.final, '认了'); await b.tap('run-duel'); await b.until(() => b.scene === 'story', '回故事'); assert.equal(b.page.data.dice.mid.d.state, 'done')
})

test('断网进来：正文不先露，换成按钮版的骰子排在前面；网回来以后先掷完再读', async (t) => {
  let off = true; const w = await open({ net: () => off, rolls: [15] }); t.after(() => w.close()); await w.enter()
  await w.until(() => (w.page.data.dice.plain || []).length, '按钮版', 9000); assert.equal(w.page.data.order, 'dice'); assert.equal(w.page.data.chapterParas.length, 0); assert.equal(w.page.data.dice.plain[0].btns[0].t, '再试一次')
  const press = async (n) => { await w.until(() => !w.page.data.dice.wait && w.page.data.dice.plain[0].btns[0].t === n, n); w.page.onPlainTap({ currentTarget: { dataset: { b: 0, i: 0 } } }) }
  off = false; await press('再试一次'); await press('掷'); await press('就这样分'); await w.until(() => w.page.data.order === 'read', '进正文'); assert.ok(w.page.data.chapterParas.length)
})

test('急停：骰子收起来，照原来的玩', async (t) => {
  const w = await open({ rolls: [15] }); t.after(() => w.close()); await opening(w); w.call('GET', '/dev/off', { on: 1 }); t.after(() => w.call('GET', '/dev/off', { on: 0 })); await w.stop(); await w.until(() => !w.page.data.dice.on, '关掉'); assert.ok(w.page.data.chapterParas.length); assert.equal(w.page.data.dice.fall, undefined)
})

test('分包一直下不来，玩家不想再等：正文不先露，按钮版排在前面；到了以后点再试一次，开局还在正文前面', async (t) => {
  let give; const wait = new Promise((r) => { give = r }), w = await open({ rolls: [15], pack: wait, say: () => false }); t.after(() => w.close()); await w.enter()
  const d = () => w.page.data, held = () => assert.deepEqual([d().order, d().chapterParas.length], ['dice', 0], '正文先露了')
  held(); await w.until(() => (d().dice.plain || []).length, '不等了，换按钮版', 9000); held(); assert.equal(w.asks.length, 1, '没问就换了'); assert.deepEqual([d().dice.lock, d().dice.veil, d().dice.lost], [false, false, true])
  give(); await sleep(60); held(); assert.equal(w.stage.c, null, '晚到的分包不抢走按钮版'); w.page.onDiceAgain(); await w.until(() => w.scene === 'open', '到了以后开局'); held(); assert.equal(d().dice.plain, null)
  await opening(w); await w.until(() => d().order === 'read', '开场放完'); assert.ok(d().chapterParas.length)
})

test('登录过期：说登录过期，点了去登录，不说断网', async (t) => {
  let bad = true; const w = await open({ expired: () => bad }); t.after(() => w.close()); let logins = 0; w.page.doRelogin = () => { logins += 1 }
  await w.enter(); const d = () => w.page.data; await w.until(() => (d().dice.plain || []).length, '不等八秒，马上换有按钮的', 1000)
  assert.deepEqual([d().dice.plain[0].btns[0].t, d().order, d().chapterParas.length], ['重新登录', 'dice', 0]); assert.match(JSON.stringify(d().dice.plain[0]), /登录过期/); assert.doesNotMatch(JSON.stringify(d().dice.plain[0]), /断网/)
  w.page.onPlainTap({ currentTarget: { dataset: { b: 0, i: 0 } } }); await w.until(() => logins, '去登录'); bad = false
})
