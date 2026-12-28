'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const fs = require('node:fs')
const { open, sleep, fetched, X } = require('./kit.js')
const runs = (w) => w.log.filter((l) => l.includes('/check/run/'))

async function opening(w) {
  await w.enter(); await w.tap('run-duel'); await w.until(() => w.run.start, '开局掷出')
  if (!w.run.start.final) await w.tap('run-duel', 1)
  await w.tap('run-duel'); await w.tap('run-open'); await w.tap('run-points'); await w.until(() => w.run.stat, '分好点'); await w.tap('run-points')
  await w.until(() => w.scene === 'story', '进故事')
}
async function to(w, till) { let g = 0; while (!till(w.run)) { assert.ok(g++ < 20, '走不到'); if (w.scene === 'ball') { await w.tap('run-ball'); await w.until(() => !w.run.zero.length, '撞满'); await w.until(() => w.scene === 'story', '回故事') } else await w.stop() } await sleep(150) }

/** 走到路上那一掷，掷完回到故事 */
async function mid(w) {
  await to(w, (r) => r.canRoll === 'mid'); w.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind: 'mid', from: null } } }); await w.until(() => w.scene === 'duel', '掷骰')
  await w.tap('run-duel'); await w.until(() => w.run.mid, '掷出'); if (!w.run.mid.final) await w.tap('run-duel', 1); await w.tap('run-duel'); await w.until(() => w.scene === 'story', '回故事')
}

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
  w.page.onDiceAct({ detail: { type: 'open-question', payload: { where: 'side' } } }); await w.until(() => w.scene === 'quiz', '支线题'); assert.equal(d().dice.side.d.state, 'opening'); await w.tap('q-shell'); await w.until(() => w.run.side.done, '支线做完'); await w.tap('q-shell'); await w.until(() => w.scene === 'story', '回故事'); assert.equal(d().dice.side.d.state, 'done')
  await to(w, (r) => r.canRoll === 'end'); assert.equal(d().allDone, true); assert.equal(d().dice.end.state, 'idle'); assert.equal(d().showFinish, false, '没掷结尾就弹了通关')
  w.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind: 'end', from: null } } }); await w.tap('run-duel'); await w.until(() => w.run.end, '掷出'); if (!w.run.end.final) await w.tap('run-duel', 1); await w.tap('run-duel')
  await w.until(() => w.scene === 'ending' || w.scene === 'read', '结局'); if (w.scene === 'ending') await w.tap('story-ending')
  await w.until(() => d().chapter.ending && d().chapterParas.some((p) => p.text === '故事讲完了。'), '原来的结局照讲'); assert.equal(d().dice.veil, false)
  w.page.onStoryDone(); await w.until(() => w.scene === 'ending', '最后一屏'); await w.tap('story-ending'); await w.until(() => w.scene === 'passport', '护照'); w.stage.c._go({ type: 'broken', part: 'run-passport' }); await w.until(() => w.stage.c.data.still, '护照画不起来，给能继续的静态画面'); assert.equal(w.scene, 'passport')
  const s = w.stage.c.data.still; assert.deepEqual([s.num, s.btn, s.btn2], [w.run.card.serial, '回到票夹', '这一趟的记录'])
  w.stage.c.onPress({ currentTarget: { dataset: { on: 'still', do: s.do2 } } }); await sleep(20); assert.ok(d().showFinish || w.log.includes('GET /api/play/ending') || w.page.finishes, '记录打不开')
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
  for (let i = 0; i < 2; i += 1) { b.stage.c.onAct({ detail: { type: 'record' } }); await b.until(() => b.page.data.showFinish, '完成面板'); assert.equal(b.scene, 'passport', '书撤了'); b.page.closeFinish(); await b.until(() => !b.page.data.showFinish, '关掉'); await sleep(20); assert.deepEqual([b.scene, b.page.data.chapterFull && !b.page.data.dice.veil, left, b.page._diceEnded], ['passport', false, 0, false], '没回到护照') }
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

test('节日的通关那句：结尾还没掷不说，掷完、讲完、收好了说一遍', async (t) => {
  const w = await open({ rolls: [15, 19, 18], ending: { id: 900, name: '尾声', blocks: [{ type: 'text', key: 'z', content: '故事讲完了。' }] } }), said = []; t.after(() => w.close()); w.page._festLine = (m) => { if (m === 'finish') said.push(m) }
  await opening(w); await mid(w)
  await to(w, (r) => r.canRoll === 'end'); w.page.openFinish(); await sleep(30); assert.deepEqual(said, [], '结尾还没掷就说了通关')
  w.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind: 'end', from: null } } }); await w.tap('run-duel'); await w.until(() => w.run.end, '掷出'); if (!w.run.end.final) await w.tap('run-duel', 1); await w.tap('run-duel')
  await w.until(() => w.scene === 'ending' || w.scene === 'read', '结局'); w.page.openFinish(); assert.deepEqual(said, [], '结局还没讲就说了通关'); if (w.scene === 'ending') await w.tap('story-ending')
  await w.until(() => w.page.data.chapterParas.some((p) => p.text === '故事讲完了。'), '讲结局'); w.page.onStoryDone(); await w.until(() => w.scene === 'ending', '最后一屏'); await w.tap('story-ending'); await w.until(() => w.scene === 'passport', '护照'); w.stage.c._go({ type: 'broken', part: 'run-passport' }); await w.until(() => w.stage.c.data.still, '护照画不起来，给能继续的静态画面'); assert.equal(w.scene, 'passport')
  w.stage.c.onPress({ currentTarget: { dataset: { on: 'still', do: 'record' } } }); await sleep(30); assert.deepEqual(said, ['finish'])
})

test('站后面没有正文：骰子和支线跟在这一站的记号后面', async (t) => {
  const w = await open({ rolls: [15, 19], bare: true }); t.after(() => w.close()); await opening(w); await to(w, (r) => r.canRoll === 'mid')
  const m = w.page.data.dice.mid; assert.ok(m); assert.equal(w.page.data.chapterParas[m.at].kind, 'stopdone')
  const src = fs.readFileSync(X + '/pages/play/index.wxml', 'utf8'), row = src.split('\n').find((l) => l.includes("dice.side.at === index"))
  assert.match(row, /<story-die wx:if="\{\{dice\.mid && dice\.mid\.at === index && item\.kind !== 'text'\}\}"/, '记号后面没有画骰子')
})

test('走完的人重进，骰子没起来：通关页照样打开', async (t) => {
  const pack = (id) => { return /playrun/.test(id) ? Promise.reject(new Error('没下来')) : undefined }   // 只是骰子的分包没下来；护照在另一个分包
  const w = await open({ done: new Set([1, 2, 3, 4, 5, 6, 7, 8]), pack }); t.after(() => w.close())
  await w.enter(); await w.until(() => !w.page.data.dice.on, '骰子收起'); await sleep(30); assert.ok(w.page.finishes, '通关页没打开')
  const o = await open({ dice: false, done: new Set([1, 2, 3, 4, 5, 6, 7, 8]) }); t.after(() => o.close()); await o.enter(); await sleep(30)
  for (const x of [w, o]) await x.until(() => (x.page.data.pass || {}).on, '走完了出护照'); t.after(() => { w.page._passClose(); o.page._passClose() })
  const face = (x) => [x.page.finishes, x.page.data.screen, x.page.data.chapterFull, x.page.data.showFinish, x.page.data.chapterParas.length]
  assert.deepEqual(face(w), face(o), '和没有骰子的主题走完重进不一样')
})

test('路上那颗没掷就走进下一章：骰子跟过来，掷了还能到结尾', async (t) => {
  const w = await open({ rolls: [15, 19, 18] }); t.after(() => w.close()); await opening(w); await to(w, (r) => r.canRoll === 'mid')
  await to(w, () => w.done.size >= 6); const m = w.page.data.dice.mid, ps = w.page.data.chapterParas
  assert.ok(m, '读进后面的章，骰子没了'); assert.equal(m.d.state, 'idle'); assert.ok(m.at >= 0 && m.at < ps.length)
  await to(w, () => w.done.size >= 8); assert.ok(w.page.data.dice.mid, '走完以后骰子没了')
  await w.until(() => w.scene === 'story', '球收好，回到故事', 9000); w.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind: 'mid', from: null } } }); await w.tap('run-duel'); await w.until(() => w.run.mid, '掷出'); if (!w.run.mid.final) await w.tap('run-duel', 1); await w.tap('run-duel')
  await w.until(() => w.scene === 'story' && w.page.data.dice.end && w.page.data.dice.end.state === 'idle', '结尾那一掷出来')
})

test('隔一章才掷：点数和支线留在掷的地方，支线能做；退出重进还在', async (t) => {
  const a = await open({ rolls: [15, 19, 18] }); await opening(a); await to(a, (r) => r.canRoll === 'mid'); const first = a.page.data.chapter.id
  await to(a, () => a.page.data.chapter.id !== first); const was = a.page.data.dice.mid.at, ch = a.page.data.chapter.id; await mid(a)
  const look = (w) => { const d = w.page.data.dice; assert.equal(w.page.data.chapter.id, ch); assert.ok(d.mid, '掷完不见了'); assert.equal(d.mid.at, was); assert.equal(d.mid.d.state, 'done'); assert.ok(d.side && d.side.at === was, '支线不见了') }
  look(a); const store = a.kept(); a.close()
  const b = await open({ user: a.user, done: a.done, store }); t.after(() => b.close()); await b.enter(); await b.until(() => b.page.data.dice.mid && b.page.data.chapterParas.length, '重进'); look(b)
  b.page.onDiceAct({ detail: { type: 'open-question', payload: { where: 'side' } } }); await b.until(() => b.scene === 'quiz', '支线题'); await b.tap('q-shell'); await b.until(() => b.run.side.done, '支线做完')
})

test('全走完还没掷结尾就退出：重进停在最后那一章', async (t) => {
  const a = await open({ rolls: [15, 19, 18] }); await opening(a); await to(a, (r) => r.canRoll === 'mid')
  a.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind: 'mid', from: null } } }); await a.tap('run-duel'); await a.until(() => a.run.mid, '掷出'); if (!a.run.mid.final) await a.tap('run-duel', 1); await a.tap('run-duel'); await a.until(() => a.scene === 'story', '回故事')
  await to(a, (r) => r.canRoll === 'end'); a.close()
  const b = await open({ user: a.user, done: a.done }); t.after(() => b.close()); await b.enter(); await b.until(() => b.page.data.dice.end && b.page.data.chapterParas.length, '结尾骰子')
  assert.equal(String(b.page.data.chapter.id), '704'); assert.equal(b.page.data.dice.end.state, 'idle')
})

test('掷完结尾断网：结局没拿到给「再试一次」，拿到了照讲', async (t) => {
  const w = await open({ rolls: [15] }); t.after(() => w.close()); await opening(w)
  const app = getApp(), old = app.sendRequest, asked = [], was = wx.showModal; t.after(() => { app.sendRequest = old; wx.showModal = was })
  let bad = true; app.sendRequest = (r) => (r.url === '/api/play/journey/ending' && bad ? setImmediate(() => r.fail({ errMsg: 'request:fail' })) : r.url === '/api/play/journey/ending' ? setImmediate(() => r.success({ code: 200, data: { chapter: { id: 900, name: '尾声', blocks: [{ type: 'text', key: 'z', content: '故事讲完了。' }] } } })) : old.call(app, r))
  wx.showModal = (o) => { asked.push(o); bad = false; o.success({ confirm: true }) }
  const told = []; w.page._diceStage = { tell: (n) => told.push(n), stop() {}, selectComponent: () => null }
  w.page._diceTale(); await w.until(() => w.page.data.chapterParas.some((p) => p.text === '故事讲完了。'), '重试后照讲')
  assert.equal(asked.length, 1); assert.equal(asked[0].confirmText, '再试一次'); assert.deepEqual(told, [], '没讲就去了最后一屏')
})

const T9 = Array.from({ length: 9 }, (_, i) => `第${i + 1}段，柜台后面那盏灯又亮了一夜，谁也没有去关。`)
const seenText = (w) => w.page.data.chapterParas.filter((p) => p.kind === 'text').map((p) => p.text).join('')
for (const replace of [true, false]) {
  test(`结局写得长（${replace ? '整段换掉' : '接在后面'}）：放不下的先读到，一个字不丢，段落照原来`, async (t) => {
    const w = await open({ rolls: [15] }); t.after(() => w.close()); await opening(w)
    const app = getApp(), old = app.sendRequest; t.after(() => { app.sendRequest = old })
    app.sendRequest = (r) => (r.url === '/api/play/journey/ending' ? setImmediate(() => r.success({ code: 200, data: { chapter: { id: 900, name: '尾声', blocks: [{ type: 'text', key: 'z', content: '原来的结局。' }, { type: 'image', key: 'p', url: 'https://a.com/1.jpg' }] } } })) : old.call(app, r))
    const { headOf } = require(X + '/pages/playrun/story/ending-text.js'), model = require(X + '/pages/playrun/components/story-ending/model.js'), { screenOf } = require(X + '/pages/playrun/components/story-ending/screen.js')
    const run = { end: { final: true, kind: 'end', n: 2, total: 5, ok: false }, echo: [], ending: { version: 'regret', replace, lines: T9 } }, lines = headOf(run, {}, {})
    assert.ok(lines.length > 3); lines.slice(0, -1).forEach((x, i) => assert.equal(x, T9[i]))
    const m = model.normalize(model.fromRun(run, {}), {}), tail = model.last({ ...screenOf(), lines: m.lines, version: m.version, die: m.die, take: m.take }).paras.map((p) => p.text).join('')
    assert.equal(lines.join('') + tail, T9.join(''), '丢了字')
    const told = []; w.page._diceStage = { tell: (n) => told.push(n), stop() {}, selectComponent: () => null }
    w.page._diceTale({ replace, lines }); await w.until(() => seenText(w).includes('第1段'), '先读')
    assert.equal(seenText(w).includes('原来的结局。'), !replace); assert.ok(w.page.data.chapterParas.some((p) => p.kind === 'image'), '图没留着'); lines.forEach((x) => assert.ok(seenText(w).includes(x)))
    assert.deepEqual(told, []); assert.equal(w.page.data.chapter.ending, true)
  })
}

test('支线的题认不出来：不锁屏，回到故事，后面的站照走', async (t) => {
  const w = await open({ rolls: [15, 19, 18] }); t.after(() => w.close()); await w.enter(); await opening(w); await to(w, (r) => r.canRoll === 'mid')
  w.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind: 'mid', from: null } } }); await w.until(() => w.scene === 'duel', '掷骰'); await w.tap('run-duel'); await w.tap('run-duel'); await w.until(() => w.scene === 'story' && w.run.side && w.run.side.question, '支线来了')
  w.run.side.question = Object.assign({}, w.run.side.question, { kit: 'abacus' })
  w.page.onDiceAct({ detail: { type: 'open-question', payload: { where: 'side' } } }); await w.until(() => w.log.some((l) => l.startsWith('view quiz')), '点开过'); await w.until(() => w.scene === 'story', '回故事')
  assert.equal(w.page.data.dice.lock, false, '滚动还锁着'); assert.equal(w.page.data.dice.veil, false)
  await to(w, (r) => r.canRoll === 'end'); assert.equal(w.page.data.allDone, true)
})

for (const [name, rolls] of [['圆满', [15, 19, 18]], ['遗憾', [15, 19, 2]]]) test('结局讲到一半退出重进：接着讲；讲完了再进，直接是最后一屏（' + name + '）', async (t) => {
  const ending = { id: 900, name: '尾声', blocks: [{ type: 'text', key: 'z', content: '故事讲完了。' }] }, reading = (w) => w.page.data.chapter.ending && w.page.data.chapterParas.length
  const a = await open({ rolls, ending }); await opening(a); await mid(a); await to(a, (r) => r.canRoll === 'end')
  a.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind: 'end', from: null } } }); await a.tap('run-duel'); await a.until(() => a.run.end, '掷出'); if (!a.run.end.final) await a.tap('run-duel', 1); await a.tap('run-duel')
  await a.until(() => a.scene === 'ending' || a.scene === 'read', '结局'); if (a.scene === 'ending') await a.tap('story-ending'); await a.until(() => reading(a), '在讲'); const said = a.page.data.chapterParas.map((p) => p.text), kept = a.kept(); a.close()
  const b = await open({ user: a.user, done: a.done, ending, store: kept }); await b.enter(); await b.until(() => reading(b), '接着讲'); assert.deepEqual(b.page.data.chapterParas.map((p) => p.text), said); assert.equal(b.scene, 'read'); assert.equal(b.page.data.dice.lock, false)
  b.page.onStoryDone(); await b.until(() => b.scene === 'ending', '最后一屏'); const after = b.kept(); b.close()
  const c = await open({ user: a.user, done: a.done, ending, store: after }); t.after(() => c.close()); await c.enter(); await c.until(() => c.scene === 'ending', '直接最后一屏'); assert.equal(c.log.includes('GET /api/play/journey/ending'), false, '又讲了一遍')
})
