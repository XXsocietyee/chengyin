'use strict'
// 第 92 条：回应和紧跟着的正文里某一句一样，只留正文那句。当场、回执晚到、退出再进、手机里存过的旧数据，都只出一遍；不一样的两处照旧。
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const { open, X } = require('../m7-q/kit.js'), { sayOnce, chapterItems } = require(path.join(X, 'pages/play/utils/story-continuous.js'))
const BODY = '有人应声\n进来吧\n灯灭了，表还在走'
/** 剧情题写完两步，结果反馈回 reply；late：反馈比「继续」晚到 */
async function done(t, reply, late) {
  const w = await open({ dice: true, rolls: [15], kinds: ['story'] }), send = w.app.sendRequest; t.after(() => w.page._playDisposed || w.close())
  w.app.sendRequest = (r) => send(/advanced\/(action|state)/.test(r.url) ? Object.assign({}, r, { success: (x) => { const v = JSON.parse(JSON.stringify(x)), s = ((v.data.playKit || {}).branch || {}).currentStep; if (s && s.terminal) { s.title = ''; s.body = BODY } r.success(v) } }) : r)
  const tail = () => assert.equal(w.page._quizTail({ kind: 'win', text: reply, images: [] }), true, '结果反馈没接住')   // r5-player-runtime.js 判完那一次就是这么交过来的
  await w.opening(); await w.start(1); await w.give('story', false); await w.give('story', true); if (!late) tail(); await w.go()
  if (late) { await w.until(() => w.done.has(1) && w.page._quizLast, '收了'); tail() }
  await w.until(() => w.done.has(1) && w.scene === 'story' && w.paras().some(p => p.kind === 'stopdone') && w.page.data.dice.echo[9001], '第一站走完'); return w
}
const bare = (s) => s.replace(/[\s。！]+$/, '')
/** 屏上「进来吧」出了几遍：做完那一行里的结局正文，加后面的段落 */
const times = (w, what) => { const e = w.page.data.dice.echo['9001'], L = w.paras(), at = L.findIndex((p) => p.kind === 'stopdone'), after = (e.said || []).flatMap((s) => s.after || []); return after.concat(L.slice(at + 1).filter((p) => p.kind === 'text').map((p) => p.text)).filter((x) => bare(x) === bare(what)).length }
const again = async (t, a) => { const b = await open({ dice: true, rolls: [15], kinds: ['story'], user: a.user, store: a.kept(), done: a.done }); t.after(() => b.close()); await b.enter(); await b.until(() => b.scene === 'story' && b.paras().some((p) => p.kind === 'stopdone'), '进故事'); return b }

for (const late of [false, true]) test(`剧情题的回应和结局里一句一样${late ? '，回执晚到' : ''}：只出一遍，退出再进也一遍`, async (t) => {
  const w = await done(t, ' 进来吧。', late); assert.equal(times(w, '进来吧'), 1); assert.equal(times(w, '有人应声'), 1); w.close()
  const b = await again(t, w); assert.equal(times(b, '进来吧'), 1, '退出再进又出了两遍')
})
test('不一样的：两处都出', async (t) => { const w = await done(t, '快进来吧。'); assert.equal(times(w, '进来吧'), 1); assert.equal(times(w, '快进来吧'), 1) })

const T = (text, say) => Object.assign({ kind: 'text', text }, say ? { say: true } : null), left = (L) => { sayOnce(L); return L.map((x) => x.text || x.kind) }
test('别的题：和后面正文里的一句一样就只留正文；隔着下一站的不算；图不动', () => {
  assert.deepEqual(left([{ kind: 'stopdone', nodeId: 1 }, T('就是这张船票。', 1), T('就是这张船票！她收好了。')]), ['stopdone', '就是这张船票！她收好了。'])
  assert.deepEqual(left([{ kind: 'stopdone', nodeId: 1 }, T('走吧', 1), { kind: 'stopdone', nodeId: 2 }, T('走吧')]), ['stopdone', '走吧', 'stopdone', '走吧'])
  assert.deepEqual(left([{ kind: 'stopdone', nodeId: 1 }, T('走', 1), { kind: 'image', url: 'x', say: true }, T('走吧')]), ['stopdone', '走', 'image', '走吧'])
  assert.deepEqual(left([{ kind: 'stopdone', nodeId: 1 }, T('……', 1), T('。')]), ['stopdone', '……', '。'])
})
test('前几章也一样；没开掷骰的一处不变', () => {
  const card = { blocks: [{ type: 'node', nodeId: 1 }, { type: 'text', content: '进来吧\n往里走' }] }, nodes = [{ nodeId: 1, done: true, name: '一' }], mine = { 1: { t: 'x', echo: {}, said: { lines: ['进来吧。', '小心'] } } }, text = (bk, after) => chapterItems(card, nodes, null, mine, bk, after).filter((x) => x.kind === 'text').map((x) => x.text)
  assert.deepEqual(text(true), ['小心', '进来吧', '往里走']); assert.deepEqual(text(true, () => ['门开了', '小心。']), ['门开了', '小心。', '进来吧', '往里走'], '写的那句接的结局铺在最前，和回应一样的只出一遍'); assert.deepEqual(text(false), ['进来吧', '往里走'])
  assert.ok(chapterItems(card, nodes, null, mine, true).every((x) => !('say' in x)))
})
