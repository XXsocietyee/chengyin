'use strict'
// 新题面起不来、关了再开、断网、终局：题都要能做完
const test = require('node:test'), assert = require('node:assert/strict')
const { open, KINDS, sleep, fetched } = require('./kit.js')
/** 在现有面板里做完这一站：cy-playkit 发的就是这个事件 */
async function oldWay(w) {
  const n = w.srv.sent.length
  w.page.onPlayKitAction({ detail: { type: 'qa', action: 'submit', detail: { mode: 'pick', index: 1, optionId: 'b' } } })
  await w.until(() => w.srv.sent.length > n && w.kit.readyForBase, '现有面板判对'); await sleep(20)
  assert.equal(w.old(), true)
  await w.until(() => w.done.size, '现有面板自己接着走', 6000)
}

// 放第一条：前面的用例关掉以后还可能晚到一次分包请求，会算到它头上
test('没有这七种题的主题不取分包；拍照等别的玩法原样', async (t) => {
  const n = fetched.length, w = await open({ kinds: ['photoCheck'] }); t.after(() => w.close()); await w.enter(); await w.at(1); w.read(1); await w.until(() => w.kit.kit, '题到了')
  assert.equal(fetched.length, n); assert.equal('quiz' in w.kit, false); assert.equal(w.kit.kit.type, 'photocheck'); assert.equal(w.kit.cam, true); assert.equal(w.kit.card, true); assert.deepEqual(w.page.data.quiz, { show: false, veil: false, run: null, data: null })
})

test('分包下不来：现有面板接着，能做完', async (t) => {
  const pack = Promise.reject(new Error('没下来')); pack.catch(() => {})
  const w = await open({ pack }); t.after(() => w.close()); await w.enter(); await w.at(1); w.read(1)
  await w.until(() => w.old(), '现有面板'); assert.equal(w.kit.show, false, '内嵌的还在故事里'); assert.equal(w.root, null)
  await oldWay(w)
})

test('分包一直没消息：两个旧面板先不出，到点退回，能做完；后来到了也不半路换', async (t) => {
  let give; const w = await open({ pack: new Promise((r) => { give = r }) }); t.after(() => w.close()); await w.enter(); await w.at(1); w.read(1)
  await w.until(() => w.kit.kit, '题到了'); assert.equal(w.kit.quiz, 'wait'); assert.equal(w.kit.show || w.kit.card || w.kit.pop, false)
  await w.until(() => w.old(), '退回'); give(); await sleep(60); assert.equal(w.old(), true); await oldWay(w)
  await w.start(2)
})

test('外壳没画出来：退回，已经答过的不丢，下一站仍先试新题面', async (t) => {
  const w = await open({ noShell: true }); t.after(() => w.close()); await w.enter(); await w.at(1); w.read(1); await sleep(60); w.page.onStoryTap({})
  await w.until(() => w.kit.quiz === 'on', '打开'); assert.equal(w.page.data.quiz.veil, false, '没画出来就先把故事收了')
  w.page.onPlayKitAction({ detail: { type: 'qa', action: 'submit', detail: { mode: 'pick', index: 0, optionId: 'a' } } }); await w.until(() => w.kit.kit.attempts === 1, '答过一次')
  await w.until(() => w.old(), '退回'); assert.equal(w.kit.kit.attempts, 1); assert.equal(w.page.data.quiz.data, null); assert.equal(w.kit.show, false)
  await oldWay(w); await w.at(2); w.read(2); await sleep(60); w.page.onStoryTap({})
  await w.until(() => w.kit.quiz === 'on', '第二站重试新题面')
  await w.until(() => w.old(), '第二站仍无题壳才退回')
})

test('外壳自己说起不来：马上退回；说画出来了：故事马上收', async (t) => {
  const w = await open(); t.after(() => w.close()); await w.enter(); await w.start(1)
  w.page.onQuizAct({ detail: { type: 'up' } }); assert.equal(w.page.data.quiz.veil, true)
  w.page.onQuizAct({ detail: { type: 'fallback' } }); assert.equal(w.old(), true); assert.equal(w.page.data.quiz.veil, false); await oldWay(w)
})

test('自动开的先让玩家读完；点一下不等；点卡马上开；返回再开不弹开始弹窗', async (t) => {
  const w = await open(); t.after(() => w.close()); await w.enter(); await w.at(1); w.read(1)
  await w.until(() => w.kit.kit, '题到了'); const { readMs, ownWords } = require('../../../pages/play/utils/play-quiz.js')
  assert.equal(readMs(10), 1820); assert.equal(readMs(1000), 9000); assert.equal(ownWords([{ kind: 'text', text: '一二三', blk: 1 }, { kind: 'text', text: '四五', blk: 2 }, { kind: 'text', text: '六', blk: 2 }, { kind: 'game', nodeId: 1 }], 1), 3)
  assert.equal(w.kit.quiz, 'wait'); assert.equal(w.page.data.quiz.data, null); await w.until(() => w.ph === 'play', '读完自己打开')
  await w.until(() => w.page.data.quiz.veil, '画好'); const from = w.page.data.quiz.data.from; assert.ok(from.length); assert.equal(from[0].text, '第1章开头。'); assert.equal(from[0].z, 17); assert.equal(from[0].lh, 30)
  await w.give('choice', false); w.shell.onClose(); await w.at(1); assert.equal(w.kit.kit, null); assert.equal(w.page.data.quiz.data, null)
  w.card(1); assert.equal(!!w.page.data.kitStart.show, false, '又弹开始弹窗'); await w.until(() => w.kit.kit, '再打开'); assert.equal(w.kit.quiz, 'on', '点卡还要等'); await w.until(() => w.ph === 'play', '能动')
  await w.give('choice', true); await w.go(); await w.until(() => w.done.has(1), '走完')
  await w.at(2); w.card(2); assert.equal(w.page.data.kitStart.show, true, '没开过的站照旧')
})

test('掷骰的主题：返回回到故事，再点能开', async (t) => {
  const w = await open({ dice: true, rolls: [15], kinds: ['match'] }); t.after(() => w.close()); await w.opening(); await w.start(1)
  w.answer(KINDS.match.steps.right[0]); await w.until(() => (w.run.judges[1] || {}).seq === 1 && w.ph === 'play', '对了一对')
  w.shell.onClose(); await w.until(() => w.scene === 'story', '回故事'); await w.at(1); assert.equal(w.kit.kit, null); assert.equal(w.page.data.quiz.veil, false)
  w.card(1); await w.until(() => w.ph === 'play', '再打开'); assert.equal(w.scene, 'quiz'); assert.deepEqual(w.shell.data.q.done.pairs, [['a', '1']], '连过的没摆回来')
})

test('读完那句再按返回：这一站照样算过', async (t) => {
  const w = await open(); t.after(() => w.close()); await w.enter(); await w.start(1); await w.give('choice', true); await w.until(() => w.ph === 'read', '读回复'); w.shell.onClose()
  await w.until(() => w.done.has(1), '走完'); await w.until(() => !w.kit.kit, '收好'); await w.start(2)
})

for (const dice of [false, true]) test((dice ? '掷骰' : '不掷骰') + '：断网交题，再交一次是原样那一份，不记两次', async (t) => {
  const w = await open({ dice, rolls: dice ? [15] : null }); t.after(() => w.close()); if (dice) await w.opening(); else await w.enter(); await w.start(1)
  let off = true; const cut = []; w.srv.cut = (r) => { if (off) { if (r.url.endsWith('/action')) cut.push(JSON.parse(r.data)) } return off }
  w.answer(KINDS.choice.right); await w.until(() => w.ph === 'off', '没交上'); assert.equal(w.kit.quiz, 'on'); off = false
  w.shell.onRetry(); await w.go(); const last = w.srv.sent.filter((x) => x[0] === 'action'); assert.equal(last.length, 1); assert.deepEqual(last[0][1], cut[0]); await w.until(() => w.done.has(1), '走完')
})

test('次数用完：留在新画面里说完，点「重新来过」从头做，这一站照样能走完', async (t) => {
  const w = await open({ limit: 1 }); t.after(() => w.close()); await w.enter(); await w.start(1); w.answer(KINDS.choice.wrong); await w.go()
  await w.until(() => w.ph === 'read' && w.shell.data.st.btn === '重新来过', '说完'); assert.equal(w.kit.kit.terminal, true); assert.equal(w.old(), false); assert.equal(w.done.size, 0)
  w.shell.onNext(); await w.until(() => w.kit.quiz === 'on' && w.ph === 'play', '重试')
  await w.give('choice', true); await w.go(); await w.until(() => w.done.has(1), '走完')
})

for (const dice of [false, true]) test((dice ? '掷骰' : '不掷骰') + '：一站两道，做完第一道自己接着开第二道', async (t) => {
  const w = await open({ dice, rolls: dice ? [15] : null, kinds: [['choice', 'spell']] }); t.after(() => w.close()); if (dice) await w.opening(); else await w.enter(); await w.start(1)
  await w.give('choice', true); assert.equal(w.kit.kit.type, 'hangman'); await w.go(); assert.equal(w.done.size, 0)
  await w.until(() => w.ph === 'play' && w.shell.data.q.kind === 'spell', '第二道'); await w.give('spell', true); await w.go(); await w.until(() => w.done.has(1), '走完')
})

test('做题时骰子急停：同一道换到页面根上接着做', async (t) => {
  const w = await open({ dice: true, rolls: [15] }); t.after(() => w.close()); await w.opening(); await w.start(1); w.page._diceOff()
  await w.until(() => w.root && w.ph === 'play', '换过来'); await w.give('choice', true); await w.go(); await w.until(() => w.done.has(1), '走完')
})

test('首进画不出，旧面板内不跳转，退出重开同一局号仍试新题面', async t => {
  const w = await open()
  t.after(() => w.close())
  await w.enter(); await w.start(1)
  const id = w.kit.kit.sessionId
  w.page.onQuizAct({ detail: { type: 'fallback' } })
  assert.ok(w.old())
  assert.ok(!w.page._quizTake(w.kit).quiz, '同一次开题不能反复切换')
  w.page.closePlayKit()
  await w.at(1)
  w.card(1)
  await w.until(() => w.ph === 'play', '同题重试新题面')
  assert.equal(w.kit.kit.sessionId, id)
  assert.equal(w.kit.quiz, 'on')
})
