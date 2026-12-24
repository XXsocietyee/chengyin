'use strict'
// L2-111：念到哪一段，页面跟到哪一段；玩家自己滑过就先不跟
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const { X, sleep } = require('./kit.js'), R = require(path.join(X, 'pages/playrun/story/reading.js')), N = require(path.join(X, 'pages/play/utils/story-narration.js')), W = require(path.join(X, 'pages/play/utils/flow-walk.js')).methods()
const T = require(path.join(X, 'pages/play/utils/story-tail.js')), { _storyTo, _storySlip } = typeof T.methods === 'function' ? T.methods() : T   // 正文自己滚走的那个入口，用真的
const H = 844, LINE = 200
/** 一章 n 段，每段都有配音，一段高 200。滚动、量位置、放音都是假的，跟随和念的先后是真的 */
function make(n, o) {
  const played = []; let ctx = null
  const p = Object.assign({ data: Object.assign({ chapterFull: true, dice: { on: true }, playKit: {}, chapterGate: {}, reducedMotion: false, chapterParas: Array.from({ length: n }, (_, i) => Object.assign({ i, kind: 'text', text: '第' + i }, o && o.mute && o.mute.includes(i) ? {} : { voiceKey: 'v' + i, narrationVoice: 'https://x.test/' + i + '.mp3' })) }, o && o.data), top: 0, went: [],
    setData(d) { Object.assign(p.data, d); if (d.chapterGameAnchor) p.went.push(d.chapterGameAnchor) }, _chfullCovered: () => false }, { _storyTo, _storySlip }, W, R, o && o.old ? { _narrFollow: undefined, _narrOn: undefined, _narrHand: undefined } : {})
  const max = n * LINE - H, rect = (i) => ({ top: i * LINE - p.top, bottom: i * LINE - p.top + LINE, height: LINE })
  p.roll = (top, mine) => { p.top = p._storyTop = Math.max(0, Math.min(max, top)); if (p._narrHand) p._narrHand(); p._settleStory(); if (!mine) p.went.push(p.top) }
  p.createSelectorQuery = () => { const r = []; const q = { select: (s) => { q.s = s; return q }, fields: () => { r.push({ top: 0, height: H, scrollTop: p.top, node: { scrollTo: ({ top }) => p.roll(top) } }); return q }, boundingClientRect: () => { r.push(rect(Number(q.s.split('-').pop()))); return q }, exec: (f) => f(r) }; return q }
  p._settleStory = () => { if (!p._storyNarration) return; const L = p.data.chapterParas; p._storyNarration.reveal(...p._narrPick(L, L.map((_, i) => rect(i)), { top: 0, bottom: H, height: H })) }
  const api = { setInnerAudioOption() {} }
  p._storyNarration = N.createStoryNarration({ wx: api, createAudio: () => { ctx = { play() { played.push(this.src) }, stop() {}, pause() {}, destroy() {}, onEnded(f) { this.end = f }, onError() {} }; return ctx },
    onChange: (k) => { p.now = k }, onPlay: (k) => { if (p._narrFollow) p._narrFollow(k) }, onDry: (k) => { if (p._narrOn) p._narrOn(k) } })   // 和 index.js 那一行一样
  p.said = () => played.map((u) => Number(/(\d+)\.mp3/.exec(u)[1])); p.end = () => ctx.end(); p.at = () => { const i = p.data.chapterParas.findIndex((x) => x.voiceKey === p.now); return i * LINE - p.top }
  return p
}

test('一段接一段念到底，正念的停在屏高 38% 上下；露出来的排在后面，不顶掉正念的', async () => {
  const p = make(9); p._settleStory(); const want = Math.round(H * 0.38)
  for (let i = 0; i < 9; i += 1) { assert.equal(p.now, 'v' + i, '念乱了'); if (p.top > 0 && p.top < 9 * LINE - H) assert.ok(Math.abs(p.at() - want) <= 1, '第 ' + i + ' 段离顶 ' + p.at()); p.end(); await sleep(2) }
  assert.deepEqual(p.said(), [0, 1, 2, 3, 4, 5, 6, 7, 8]); assert.equal(p.top, 9 * LINE - H); assert.equal(p.now, '')
})

test('中间隔着好几段没配音的：念完屏上的，自己跟到下一段有配音的', async () => {
  const p = make(20, { mute: [2, 3, 4, 5, 6, 7, 8, 9, 10] }); p._settleStory(); p.end(); await sleep(2); p.end(); await sleep(120); assert.equal(p.now, 'v11')
})

test('玩家自己滑过：先不跟；停一会儿、正念的还在眼前才接着跟', async () => {
  const p = make(20); p._settleStory(); p.end(); assert.equal(p.now, 'v1'); await sleep(100); const n = p.went.length
  p.roll(p.top + 60, true); assert.equal(p.went.length, n); p.end(); await sleep(5); assert.equal(p.went.length, n, '刚滑过又被拽走'); assert.ok(p.now)
  await sleep(320); p.end(); await sleep(5); assert.equal(p.went.length, n + 1, '停下来以后没有接着跟')
  await sleep(100); p.roll(2400, true); const m = p.went.length; assert.ok(p.at() >= 0 && p.at() < H, '滑远了就从眼前这段念起'); await sleep(320); p.top = 0; p.end(); await sleep(5); assert.equal(p.went.length, m, '正念的不在眼前还跟')
})

test('滚得慢：过了 0.9 秒还在往那边走，不当成玩家的手；手一碰就算', async () => {
  const p = make(20); p._settleStory(); let to = 0; const q = p.createSelectorQuery; p.createSelectorQuery = () => { const x = q(), e = x.exec; x.exec = (f) => e((r) => { r[0].node.scrollTo = (o) => { to = o.top }; f(r) }); return x }
  p.end(); p.end(); p.end(); assert.ok(to > 200); await sleep(110); for (const k of [0.3, 0.6, 1]) p.roll(to * k, true); assert.equal(p._following, true); assert.equal(p._handAt, 0)
  p.roll(to + 80, true); assert.equal(p._following, false); assert.ok(p._handAt)
  const s = make(20); s._settleStory(); s.end(); s._storyTouchAt = Date.now() + 1; s.roll(s.top + 10, true); assert.equal(s._following, false)
})

test('关掉音频、暂停着、题开着、掷骰着：都不滚', async () => {
  const a = make(12); a._settleStory(); await sleep(100); const n = a.went.length; a._storyNarration.pause(); await sleep(5); assert.equal(a.went.length, n); a._storyNarration.setOn(false); await sleep(5); assert.equal(a.went.length, n)
  for (const data of [{ playKit: { quiz: 'on' } }, { dice: { on: true, lock: true } }, { chapterGate: { show: true } }]) { const p = make(12, { data }); p._settleStory(); p.end(); p.end(); await sleep(5); assert.equal(p.went.length, 0, JSON.stringify(data)) }
})

test('Skyline 不在屏的段量不到：露出它前面那一段', () => {
  const p = make(12); p._sky = true; p._skySeen = { 'chapter-block-0': 1 }; p._readTo(7, -1); assert.deepEqual(p.went, ['chapter-block-6']); assert.equal(p._following, true)
})

test('没开掷骰：不滚；屏上念完就停，新露出来的照旧顶上去', () => {
  const p = make(9, { old: true }); p._settleStory(); for (let i = 0; i < 5; i += 1) p.end(); assert.deepEqual(p.said(), [0, 1, 2, 3, 4]); assert.equal(p.top, 0); assert.deepEqual(p.went, [])
  const q = make(9, { old: true }); q._settleStory(); q.roll(400, true); assert.deepEqual(q.said(), [0, 5], '新段没有顶掉正念的')
})

test('逐字出的段念到时也划线，只在掷骰的主题里', () => {
  const fs = require('node:fs'), css = fs.readFileSync(path.join(X, 'pages/play/index.wxss'), 'utf8'), L = fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8').split('\n').find((l) => l.includes('is-readch'))
  assert.match(css, /\.chfull__para\.is-readch \.tfx__c \{ text-decoration: inherit; \}/)
  const cls = (dice, item) => { const m = /class="(chfull__para st-line [^"]*)"/.exec(L)[1]; return m.replace(/\{\{([\s\S]*?)\}\}/g, (_, e) => new Function('d', 'with(d){return (' + e + ')}')({ dice, item, narrKey: 'a', lookOn: true, chEnter: '' })) }
  assert.match(cls({ on: true }, { voiceKey: 'a', chars: [1] }), /is-reading is-readch/); assert.ok(!/is-readch/.test(cls({ on: true }, { voiceKey: 'a' }))); assert.ok(!/is-readch/.test(cls({ on: false }, { voiceKey: 'a', chars: [1] })))
})
