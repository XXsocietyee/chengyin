'use strict'
// 提示、作者的回复和图、会记住、试玩
const test = require('node:test'), assert = require('node:assert/strict')
const { open, KINDS, sleep } = require('./kit.js')

test('掷骰：作者的回复、图、会记住不弹判定框，按先后接在完成卡后面', async (t) => {
  const w = await open({ dice: true, rolls: [15], r5: true, trust: true, mute: true }); t.after(() => w.close()); w.page._castRemember = (x) => (x ? '阿蓬会记住这件事' : '')
  await w.opening(); await w.start(1)
  w.answer(KINDS.choice.wrong); await w.until(() => w.shell._m.view().msg === '不是这一张。', '答错的那句是作者写的')
  await w.give('choice', true); await w.until(() => w.ph === 'read', '读回复'); assert.equal(w.shell._m.view().reply, '她把船票收好了。'); assert.deepEqual(w.verdicts, [])
  await w.go(); await w.until(() => w.done.has(1), '走完'); await w.at(2)
  const p = w.paras(), at = p.findIndex((x) => x.kind === 'stopdone'), got = p.slice(at + 1, at + 6).map((x) => x.url || x.text)
  assert.deepEqual(got, ['她把船票收好了。', 'https://x.test/p1.jpg', 'https://x.test/p2.jpg', 'https://x.test/p3.jpg', '阿蓬会记住这件事']); assert.equal(p[at + 6].text, '走过第1站。')
  assert.ok(p.every((x, i) => x.i === i)); assert.deepEqual(w.verdicts, [])
})

test('没开掷骰：回复在题里读过，图和会记住照旧那一屏，关掉才往下走；故事里不多接', async (t) => {
  const w = await open({ r5: true, trust: true, mute: true }), D = w.page.data; t.after(() => w.close()); w.page._castRemember = (x) => (x ? '阿蓬会记住这件事' : '')
  await w.enter(); await w.start(1); await w.give('choice', true); await w.until(() => w.ph === 'read', '读回复'); assert.equal(w.shell._m.view().reply, '她把船票收好了。'); assert.deepEqual(w.verdicts, [], '题还开着就弹了')
  await w.go(); await w.until(() => D.r5Verdict.show, '那一屏'); assert.equal(w.verdicts.length, 1); assert.deepEqual([D.r5Verdict.kind, D.r5Verdict.text, D.r5Verdict.images.length, D.r5Verdict.remember], ['win', '', 3, '阿蓬会记住这件事'])
  await sleep(200); assert.equal(w.done.has(1), false, '没关就往下走了'); w.page.closeR5Verdict(); await w.until(() => w.done.has(1), '走完'); await w.at(2)
  const p = w.paras(), at = p.findIndex((x) => x.kind === 'stopdone'); assert.equal(p[at + 1].text, '走过第1站。'); assert.equal(D.r5Verdict.show, false); assert.equal(w.verdicts.length, 1)
})

test('没开掷骰：没有图也没有会记住的，不弹，直接往下走', async (t) => {
  const w = await open(); t.after(() => w.close()); await w.enter(); await w.start(1); await w.give('choice', true); await w.go(); await w.until(() => w.done.has(1), '走完'); await w.at(2)
  assert.deepEqual(w.verdicts, []); const c = w.paras().find((x) => x.kind === 'stopdone'); assert.equal(c.echo, null); assert.equal(c.mine, '选项b')
})

test('掷骰：做完只留小记号和自己选的那句，成品图不留在故事里', async (t) => {
  const w = await open({ dice: true, rolls: [15] }); t.after(() => w.close()); await w.opening(); await w.start(1); await w.give('choice', true); await w.until(() => w.ph === 'read', '读回复')
  w.page.onQuizDone({ detail: { kind: 'choice', first: true, text: '就是这张船票。', image: 'wxfile://tmp/a.jpg' } }); await w.until(() => w.done.has(1), '走完'); await w.at(2)
  const c = w.paras().find((x) => x.kind === 'stopdone'); assert.equal(c.mineImg, ''); assert.equal(c.echo.kind, 'text'); assert.equal(c.echo.answer, '选项b'); assert.equal(c.mine, '选项b'); assert.equal(w.paras().filter((x) => x.text === '就是这张船票。').length, 1)
})

for (const dice of [false, true]) test((dice ? '掷骰' : '不掷骰') + '：提示照阶梯一条一条出，不弹面板；看答案先说一句；断网再点是同一份', async (t) => {
  const w = await open({ dice, rolls: dice ? [15] : null, hints: [{ type: 'TEXT', text: '看看柜子。' }, { type: 'TEXT', text: '第二格。', cost: 5 }, { type: 'ANSWER', text: '是选项b。' }] }); t.after(() => w.close()); if (dice) { await w.opening(); w.page._routeState.sessionId = '71' } else await w.enter()   // 假的掷骰服务器不认局号，提示那边要数字
  let boxes = 0; global.wx.showModal = () => { boxes += 1 }; await w.start(1)
  const say = (x) => w.until(() => w.shell._m.view().msg === x, '说「' + x + '」'), q = () => w.shell.data.data
  await w.until(() => q().hintOn, '有提示'); w.shell.onHint(); await say('看看柜子。')
  let off = true; w.srv.cut = (r) => off && r.url.endsWith('/use'); w.shell.onHint(); await say('网络不好，提示没拿到。再点一下。'); off = false; w.shell.onHint(); await say('第二格。')
  w.shell.onHint(); await say('再点一下看答案，这一站记 0 分。'); assert.equal(w.srv.helps.length, 2); w.shell.onHint(); await say('是选项b。')
  await w.until(() => q().hintLeft === false, '没有了'); assert.equal(q().hintOn, true, '看过了按钮还在，能重看'); assert.deepEqual(w.srv.helps.map((h) => [h.level, h.confirmZeroScore]), [[1, undefined], [2, undefined], [3, true]])
  assert.equal(w.page.data.helpPanel.show, false); assert.equal(boxes, 0)
})

test('没有提示：不出「提示」', async (t) => { const w = await open(); t.after(() => w.close()); await w.enter(); await w.start(1); await sleep(80); assert.equal(w.shell.data.data.hintOn, false) })

test('试玩：作答走预览那条，不发请求', async (t) => {
  const w = await open(); t.after(() => w.close()); await w.enter(); const { pickPlayKit } = require('../../../pages/play/utils/playkit-view.js')
  const kit = pickPlayKit({ sessionId: 'preview', version: 0, nodeId: 9001, present: 'inline', playKit: { qa: KINDS.choice.face() } }, new Date()); Object.assign(kit, { previewAnswer: 'b', correctId: 'b' })
  w.page.setData({ isPreview: true }); await w.page.startGame(Object.assign({}, w.page.data.nodes[0], { previewKit: kit })); await w.until(() => w.ph === 'play', '打开')
  const n = w.srv.sent.length, sent = []; w.game.previewKitAction = (e) => { sent.push(e); const s = Object.assign({}, w.game.data.state, { version: 1, readyForBase: true, previewKit: Object.assign({}, kit, { attempts: 1, passed: true, feedback: '对。' }) }); w.game.hydrate(s); return true }
  w.answer(KINDS.choice.right); await w.go(); assert.equal(sent.length, 1); assert.deepEqual(sent[0].detail, { mode: 'pick', index: 1, optionId: 'b' }); assert.equal(w.srv.sent.length, n)
})

test('成品图的落点：新铺的那一行还在放大时量到的不作数，站稳了再报一次', async (t) => {
  const w = await open(); t.after(() => w.close()); await w.enter(); await w.start(1); const p = w.page, q = p._quizNow, homes = []
  let n = 0; p._quizLaid = { id: '9001' }; q.read = { at: { x: 0, y: 0, w: 380, h: 528 } }
  p._quizHome = (cb) => { const u = Math.min(1, (n += 1) / 10), k = 0.952 + 0.048 * u; cb({ scrollTop: 100, node: { scrollTo() {} } }, { left: 39 - 7.8 * u, top: 349 - 17 * u, width: 12 * k, height: 30 * k }, 332) }
  const sync = p._quizSync; p._quizSync = (x) => { if (x.home) homes.push(x.home); sync.call(p, x) }
  p._quizSpot(q, 0); await w.until(() => q.calm === 4, '站稳', 6000)
  const last = homes[homes.length - 1]; assert.equal(last.x + 6, 31.2 + 6); assert.ok(Math.abs(last.y + 6 * 528 / 380 - (332 + 15)) < 0.01); const m = n; await sleep(200); assert.equal(n, m, '站稳以后还在量')
})

test('飞回来的时候下一站的题已经来了：成品图留到落地，正文不去对准内嵌块，也不盖外观转场', async (t) => {
  const w = await open({ kinds: ['match', 'order'] }); t.after(() => w.close()); await w.enter(); await w.start(1); const p = w.page, q = p._quizNow, aims = []
  let covers = 0; p._withLookTransition = (f) => { covers += 1; f() }
  p._quizFly = Date.now() + 60000; q.done = true; const had = p.data.quiz.data; assert.ok(had); p._quizDrop(); assert.equal(p.data.quiz.data, had, '还在飞就拆了'); assert.equal(p._quizNow, null)
  p._quizNow = q; q.done = false; p._quizFly = 0
  const set = p.setData; p.setData = function (x, cb) { if (x.chapterGameAnchor) aims.push(x.chapterGameAnchor); return set.call(this, x, cb) }
  await w.give('match', true); await w.go(); await w.until(() => w.done.has(1), '走完'); await w.start(2); assert.deepEqual(aims, []); assert.equal(covers, 0)
})
