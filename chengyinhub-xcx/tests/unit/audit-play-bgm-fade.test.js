'use strict'
/* AUDIT-PLAY 3.8:主题配乐在开章 1.2 秒后才起播(原型 music.js:44 openChapter → setTimeout(bgmStart, 1200)),
 * 不在点「开始游戏」时起。渐入渐出由 utils/bgm-fade.js(AUDIT-SYSTEM 车道,原型 ambience 2.5s / 0.8s)负责,这里不重复。 */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const js = fs.readFileSync(path.resolve(__dirname, '../../pages/play/index.js'), 'utf8')

test('3.8 开章 1.2 秒后才起播(新开一章、还没在放时)', () => {
  assert.match(js, /if \(!this\._scheduleChapterEntrance\(readOnly, !freshOpen\)\) this\._orderDone\('gate'\);(?:\n[^\n]*){0,3}\n\s+if \(freshOpen && !this\._themeBgm\) \{ clearTimeout\(this\._bgmSoonT\); this\._bgmSoonT = setTimeout\(\(\) => this\.data\.chapterFull && this\._startThemeBgm\(\), 1200\); \}/)
})

test('3.8 点「开始游戏」不再立刻起播', () => {
  const at = js.indexOf('  startStoryIntro() {')
  assert.ok(at > 0)
  assert.doesNotMatch(js.slice(at, at + 400), /this\._startThemeBgm\(\)/)
})

test('3.8 离开页面清掉还没到点的起播', () => {
  assert.match(js, /this\._stopStationBgm\(\);\n\s+if \(this\._bgmSoonT\) clearTimeout\(this\._bgmSoonT\);\n\s+this\._stopThemeBgm\(\);/)
})
