'use strict'
/* AUDIT-PLAY 3.9:旁白(原型 walk.js:20-26, 113;games.css:546)。
 *   开章 4.2 秒后才开始念;正在念的那一段画下划线(强调色 55%,1.5px 粗、离字 6px),念完 / 停下就去掉。 */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const read = (p) => fs.readFileSync(path.resolve(__dirname, '../..', p), 'utf8')
const { createStoryNarration } = require('../../pages/play/utils/story-narration.js')

function fakeAudio() {
  const a = { src: '', play() {}, stop() {}, pause() {}, destroy() {}, onEnded(fn) { a.end = fn }, onError(fn) { a.err = fn } }
  return a
}

test('onChange:开始念 → 该段 key;念完接下一段 → 下一段 key;全念完 → 空', () => {
  const seen = [], audio = fakeAudio()
  const n = createStoryNarration({ wx: {}, createAudio: () => audio, onChange: (k) => seen.push(k) })
  n.reveal([{ key: 'c|1', url: 'https://x/1.m4a' }, { key: 'c|2', url: 'https://x/2.m4a' }])
  assert.deepEqual(seen, ['c|1'])
  audio.end(); assert.deepEqual(seen, ['c|1', 'c|2'])
  audio.end(); assert.deepEqual(seen, ['c|1', 'c|2', ''])
})

test('onChange:切后台 / 关旁白 → 空;回前台续念 → 原段', () => {
  const seen = [], audio = fakeAudio()
  const n = createStoryNarration({ wx: {}, createAudio: () => audio, onChange: (k) => seen.push(k) })
  n.reveal([{ key: 'c|1', url: 'https://x/1.m4a' }])
  n.pause(); assert.equal(seen[seen.length - 1], '')
  n.resume(); assert.equal(seen[seen.length - 1], 'c|1')
  n.setOn(false); assert.equal(seen[seen.length - 1], '')
})

test('页面:正在念的段 is-reading;下划线按原型定值;开章 4.2 秒后才念;卸载清计时', () => {
  const js = read('pages/play/index.js'), wxml = read('pages/play/index.wxml'), css = read('pages/play/index.wxss')
  assert.match(js, /onChange: \(k\) => \{ if \(!this\._playDisposed && k !== this\.data\.narrKey\) this\.setData\(\{ narrKey: k \}\); \}/)
  assert.match(wxml, /class="chfull__para st-line \{\{[^}]*'dc-body' : ''\}\} \{\{modern && \(item\.kind === 'stopdone' \|\| item\.kind === 'game'\) \? 'dc-wide' : ''\}\} \{\{narrKey && item\.voiceKey === narrKey \? 'is-reading' : ''\}\}/)
  assert.match(css, /\.chfull__para\.is-reading \{ text-decoration: underline; text-decoration-color: rgba\(var\(--lk-a-rgb, 255, 255, 255\), \.55\); text-decoration-thickness: 3rpx; text-underline-offset: 12rpx; \}/)
  assert.match(js, /if \(freshOpen\) this\._narrAt = Date\.now\(\) \+ 4200;/)
  assert.match(js, /const narrWait = \(that\._narrAt \|\| 0\) - Date\.now\(\);[^\n]*\n\s+if \(narrWait > 0\) \{ if \(!that\._narrT\) that\._narrT = setTimeout\(\(\) => \{ that\._narrT = 0; that\.measureChapter\(\); \}, narrWait\); \}\n\s+else if \(!that\.data\.chapterGate\.show && !that\._chfullCovered\(\)\) \{\n\s+that\._narration\(\)\.reveal\(/)
  assert.match(js, /if \(this\._narrT\) clearTimeout\(this\._narrT\);/)
})
