'use strict'
/* 真的故事页：朗读停、续、听话，「获得」写全，走完一章回来停在最后（pet-brief/seven/41.md 第 2、4 条） */
const test = require('node:test'), A = require('node:assert/strict'), { open, sleep } = require('../story-page/kit.js'), { createStoryNarration } = require('../../../pages/play/utils/story-narration.js'), W = require('../../../pages/playrun/components/run-pet-mode/lines.js')

const at = (n) => 'https://x/' + n + '.m4a'
/** 进到故事里；reads：正文里三段带配音，播放器是假的，记下放了什么 */
async function story(t, reads) {
  const w = await open({ rolls: [15] }), p = w.page, log = []; t.after(() => w.close())
  await w.enter(); await w.tap('run-duel'); await w.until(() => w.run.start, '开局掷出'); if (!w.run.start.final) await w.tap('run-duel', 1)
  await w.tap('run-duel'); await w.tap('run-open'); await w.tap('run-points'); await w.until(() => w.run.stat, '分好点'); await w.tap('run-points'); await w.until(() => w.scene === 'story', '进故事'); await w.until(() => p.data.dice.name, '资料到了')
  if (reads) {
    const a = { src: '', play: () => log.push('放 ' + a.src.slice(10, 11)), pause: () => log.push('停'), stop: () => {}, destroy() {}, onEnded() {}, onError() {} }
    p._storyNarration = createStoryNarration({ wx: {}, createAudio: () => a }); p.setData({ chapterParas: ['a', 'b', 'c'].map((n) => ({ text: n, voiceKey: 'k' + n, narrationVoice: at(n) })) }); p._storyNarration.reveal([{ key: 'kb', url: at('b') }]); log.length = 0
  }
  const go = async () => { p.onDicePet({ currentTarget: { dataset: { do: 'open' } } }); await w.until(() => w.scene === 'pet', '宠物模式') }, back = async () => { p.openLeaveConfirm(); await w.until(() => w.scene === 'story', '回故事') }
  const voice = () => p.data.dice.page.petMode.voice || '', ask = (what) => p.onDicePage({ detail: { type: 'pet.story', payload: { do: what } } })
  return { w, p, log, go, back, voice, ask, sn: p._storyNarration }
}
const can = (voice) => W.asks({ m: 100, voice }).map((q) => q.id).filter((k) => /again|pause|play/.test(k)).sort()

test('L5-209：朗读开着进宠物模式就停，回来 0.3 秒接着读同一段；本来停着的不替他放', async (t) => {
  const x = await story(t, 1); await x.go(); A.deepEqual(x.log, ['停']); A.equal(x.sn.held(), 'kb'); await x.back(); await x.w.until(() => x.sn.playing() === 'kb', '接着读'); A.deepEqual(x.log, ['停', '放 b'])
  x.sn.pause(); x.log.length = 0; await x.go(); await x.back(); await sleep(120); A.equal(x.sn.playing(), ''); A.deepEqual(x.log, [])
})
test('L5-228～L5-230：朗读开着时三句问得到，点了真的重讲、停、接着讲；自己说了先别讲，回来就不放', async (t) => {
  const x = await story(t, 1); await x.go(); A.equal(x.voice(), 'off'); A.deepEqual(can('off'), ['again', 'play']); A.deepEqual(can('on'), ['again', 'pause']); x.log.length = 0
  x.ask('play'); A.deepEqual(x.log, ['放 b']); A.equal(x.voice(), 'on'); x.ask('again'); A.deepEqual(x.log, ['放 b', '放 b']); A.equal(x.sn.playing(), 'kb'); x.ask('pause'); A.equal(x.voice(), 'off'); A.equal(x.sn.playing(), ''); await x.back(); await sleep(120); A.equal(x.sn.playing(), '', '说了先别讲还在讲')
  x.sn.resume(); await x.go(); x.ask('play'); x.sn.stop(); await x.w.until(() => x.voice() === '', '讲完了三句收掉'); x.ask('again'); A.equal(x.sn.held(), '')
})
test('没有朗读：不问、不报错', async (t) => { const x = await story(t); x.p._storyNarration = null; await x.go(); A.equal(x.voice(), ''); for (const k of ['again', 'pause', 'play']) x.ask(k); A.equal(x.voice(), ''); await x.back() })
test('L5-341：收下写「已装进背包」；背包满了写「先放在待领取」', async (t) => {
  const x = await story(t), seen = []; x.p._showGains = (l) => seen.push(l[0].s); const take = () => x.p.onDicePage({ detail: { type: 'pet.take', payload: { stop: 2, part: 'key' } } })
  x.p.setData({ themeBag: { ...x.p.data.themeBag, used: 5, capacity: 6 } }); take(); x.p.setData({ themeBag: { ...x.p.data.themeBag, used: 6, capacity: 6 } }); take(); A.deepEqual(seen, ['第 2 站用 · 已装进背包', '背包满了，先放在待领取'])
})
test('L5-215：走完一章从宠物模式回去，滚到正文最后，垫的那截不算；没走完不滚；手碰了就不再对', async (t) => {
  const x = await story(t), to = [], box = { scrollTop: 0, height: 800, scrollHeight: 5000, node: { scrollTo: (o) => { to.push(o.top); box.scrollTop = o.top } } }, ask = x.p.createSelectorQuery
  x.p.createSelectorQuery = () => { const q = { select: (s) => (q.s = s, q), fields: () => q, boundingClientRect: () => q, scrollOffset: () => q, exec: (f) => (q.s === '.chfull__scroll' ? f([box]) : f([null])) }; return q }; x.p.setData({ tail: 200 })
  const done = async (p) => { await x.go(); to.length = 0; x.w.stage.c.onDone({ currentTarget: { dataset: { part: 'run-pet-mode' } }, detail: p }); await x.w.until(() => x.w.scene === 'story', '回故事') }
  await done({ snack: 2 }); await sleep(150); A.deepEqual(to, []); await done({ snack: 2, end: true }); A.deepEqual(to, [4000]); box.scrollHeight = 5600; await sleep(200); A.deepEqual(to, [4000, 4600], '行排出来以后没再对一次')
  box.scrollHeight = 7000; await done({ end: true }); x.p._storyTouchAt = Date.now() + 5; box.scrollHeight = 9000; await sleep(200); A.deepEqual(to, [6000], '和手抢'); x.p.createSelectorQuery = ask
})

test('L5-452：到站、玩完点「回到故事」滚到这一站的卡，350 毫秒后开题；做完 1.6 秒回宠物模式；别的收法不开', async (t) => {
  const x = await story(t), went = [], box = { top: 0, scrollTop: 100, height: 800, scrollHeight: 5000, node: { scrollTo: (o) => went.push(o.top) } }, ask = x.p.createSelectorQuery
  x.p.createSelectorQuery = () => { const got = [], q = { select: (s) => (got.push(s === '#nextSeat' ? { top: 900, width: 358 } : s === '.chfull__scroll' ? box : null), q), fields: () => q, boundingClientRect: () => q, scrollOffset: () => q, exec: (f) => f(got) }; return q }; x.p.setData({ tail: 200 })
  const stops = []; x.p.goStop = (id) => (stops.push([String(id), Date.now()]), true)
  const done = async (p) => { await x.go(); went.length = 0; x.w.stage.c.onDone({ currentTarget: { dataset: { part: 'run-pet-mode' } }, detail: p }); await x.w.until(() => x.w.scene === 'story', '回故事') }
  await done({ snack: 2 }); await sleep(500); A.deepEqual([went, stops], [[], []], '返回、顶栏那颗也开了题')
  const id = String(x.p.data.nextNode.nodeId), at = Date.now(); await done({ snack: 2, go: true }); A.deepEqual(went, [840]); A.equal(stops.length, 0, '没等 350'); await x.w.until(() => stops.length, '开题'); A.equal(stops[0][0], id); A.ok(stops[0][1] - at >= 350)
  x.p.setData({ nodes: x.p.data.nodes.map((n) => (String(n.nodeId) === id ? { ...n, done: true } : n)) }); const t1 = Date.now(); await x.w.until(() => x.w.scene === 'pet', '做完没回宠物模式', 3000); A.ok(Date.now() - t1 >= 1600, '没等 1.6 秒'); x.p.createSelectorQuery = ask
})
test('L5-044：题开着的时候角落里那只不挂', () => {
  const V = require('../../../pages/playrun/components/run-stage/engine/view.js'), F = require('../../../pages/playrun/components/run-stage/engine/flow.js')
  const s = { ...F.create({ pet: 'peng' }), scene: 'quiz', step: '', quiz: {}, run: { pet: 'peng', stat: { hp: 3 }, zero: [], road: { now: 1 }, deeds: [] } }
  A.deepEqual(V.view(s).parts.map((p) => p.name).filter((n) => n.startsWith('run-pet')), [])
})
