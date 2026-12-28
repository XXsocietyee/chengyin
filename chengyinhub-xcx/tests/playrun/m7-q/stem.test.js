'use strict'
// 站点题干、只剩一个选项的剧情、画布起不来
const test = require('node:test'), assert = require('node:assert/strict')
const { open } = require('./kit.js')
const ASK = '录音里她说的是哪三个字？'
const go = async (t, o) => { const w = await open(Object.assign({ rolls: o.dice ? [15] : null }, o)); t.after(() => w.close()); if (o.dice) await w.opening(); else await w.enter(); await w.start(1); return w }

for (const dice of [false, true]) {
  const who = dice ? '掷骰：' : '不掷骰：'
  test(who + '选字没写题目，用这一站的题干；答错以后还在', async (t) => {
    const w = await go(t, { dice, kinds: ['spell'], face: { spell: { title: '' } }, question: ASK })
    assert.equal(w.shell.data.data.stem, ASK); assert.equal(w.shell.data.q.q, ASK)
    await w.give('spell', false); assert.equal(w.shell.data.q.q, ASK); await w.give('spell', true); await w.go(); await w.until(() => w.done.has(1), '走完')
  })
  test(who + '题里自己写了题目，不换成站点题干；没写的也用题干', async (t) => {
    const w = await go(t, { dice, kinds: ['order'], question: ASK }); assert.equal(w.shell.data.q.q, '排一排')
    const v = await go(t, { dice, kinds: ['order'], face: { order: { prompt: '' } }, question: ASK }); assert.equal(v.shell.data.q.q, ASK)
  })
  test(who + '剧情走到只有一个选项的段，再走到结尾，下一站能走', async (t) => {
    const w = await go(t, { dice, kinds: ['story'], single: true }); await w.give('story', false)
    assert.equal(w.kit.quiz, 'told'); assert.equal(require('./told.js').options(w).length, 1); assert.equal(w.kit.kit.writable, true)
    w.answer({ index: 0 }); await w.go(); await w.until(() => w.done.has(1) && w.page.data.nodes[0].done && !w.page.data.advancedPlay.show, '走完'); await w.start(2)   // 判对那一刻就交站了，页面收完题才算走完
  })
}

for (const dice of [false, true]) test((dice ? '掷骰' : '不掷骰') + '：题组件说画布起不来，换回现有面板，能做完', async (t) => {
  const w = await open({ dead: true, dice, rolls: dice ? [15] : null }); t.after(() => w.close()); if (dice) await w.opening(); else await w.enter(); await w.at(1); w.read(1); await w.until(() => w.kit.kit, '题到了'); w.page.onStoryTap({})
  await w.until(() => w.old(), '退回', 6000); assert.equal(w.page.data.quiz.veil, false)
  w.page.onPlayKitAction({ detail: { type: 'qa', action: 'submit', detail: { mode: 'pick', index: 1, optionId: 'b' } } }); await w.until(() => w.done.has(1), '走完', 6000)
})

test('外壳挂上了、题组件一直没出来：不当成已经画好，到点退回', async (t) => {
  const w = await open(); t.after(() => w.close()); await w.enter(); await w.at(1); const act = w.page.onQuizAct; w.page.onQuizAct = function (e) { if (e.detail.type !== 'up') act.call(this, e) }
  w.read(1); await w.until(() => w.kit.kit, '题到了'); w.page.onStoryTap({}); await w.until(() => w.page.data.quiz.veil, '外壳在画'); await w.until(() => w.old(), '退回', 6000); assert.equal(w.page.data.quiz.veil, false)
})

test('总控把外壳的 up、fallback 转过来就照办；支线的收题', () => {
  const { createHost } = require('../../../pages/playrun/story/host.js'), heard = [], told = []
  const h = createHost({ set() {}, page: { who: () => null, paras: () => [], prior: () => [], chapterId: () => '', lay() {}, up() {}, tell: (n, p) => told.push([n, p]), quiz: (n) => heard.push(n) } })
  h.quiz({ stop: 1 }); h.page('up'); h.page('fallback'); assert.deepEqual(heard, ['up', 'fallback'])
  h.view({ scene: 'story', step: '' }); h.page('up'); h.page('fallback'); assert.deepEqual(heard, ['up', 'fallback']); assert.equal(told.pop()[0], 'question-close')
})
