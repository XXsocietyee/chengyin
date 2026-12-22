'use strict'
// 业主 12-21 线上事故(圣诞颂歌·西安 9921501 / 上海):第 2 章在未完成的树站截断后下面一片空,玩家找不到下一棵树、打不开第三章。
// 截断处原来只给「故事玩法」站(无坐标 + locationRequired === false)放入口卡;圣诞颂歌的树站都有坐标 → 什么都不放。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const read = (p) => fs.readFileSync(path.resolve(__dirname, '../..', p), 'utf8')

test('圣诞颂歌:章在未完成的树站截断时,故事流末尾留那一站的站卡(有坐标也留,不自动铺开;只读回看在分支开头已截断)', () => {
  const js = read('pages/play/index.js')
  assert.match(js, /if \(presentOf\(n\) === 'inline'\) autoNodeId = n\.nodeId;\n\s*items\.push\(entry\);\n\s*\} else if \(n && this\.data\.carol\) items\.push\(storyGameEntry\(n, curMood\)\);/)
  assert.match(js, /if \(!n \|\| !n\.done\) \{[^\n]*\n\s*if \(readOnly\) break;/, '只读回看在同一分支开头就截断,不放卡')
  const wxml = read('pages/play/index.wxml')
  assert.match(wxml, /<view wx:elif="\{\{item\.kind === 'game'\}\}" class="chfull__game-cue"[^>]*catchtap="openKitStart"/, '站卡点一下走到站流程')
  assert.match(wxml, /<xmas-stop wx:if="\{\{wfxKind === 'xmas' && xmasStops\[item\.nodeId\]\}\}"/, '行内画圣诞站卡')
})

test('圣诞颂歌:点树站卡 /「我已到达」走地图同一张到站半屏(openSheet),不进 startStoryGame(有坐标的站在那里直接 return)', () => {
  const pops = read('pages/play/utils/play-stage-pops.js')
  const i = pops.indexOf('if (this.data.carol) return this.openSheet(node);')
  const j = pops.indexOf("if (!entry || !this._isStoryGame(node) || node.done || /拍/.test(kitTypeLabel(node))) { this.startStoryGame(e); return; }")
  assert.ok(i > 0 && j > i, '圣诞颂歌先分流到 openSheet,再轮到故事玩法入口')
  assert.match(read('pages/play/index.js'), /startStoryGame\(e\) \{[\s\S]{0,400}if \(!entry \|\| !this\._isStoryGame\(node\) \|\| node\.done\) return;/, '故事玩法入口对有坐标的站照旧 return(所以树站不能走它)')
})

test('圣诞颂歌整章读完(本章没有站块,下一棵树在下一章,深圳 ch3「现在之灵」):章末一行「轻点」,点了 onStoryDone 进下一章', () => {
  const wxml = read('pages/play/index.wxml')
  assert.match(wxml, /<view wx:if="\{\{carol && !chapter\.ending && chapterParas\.length <= paraLimit && plim\.end\(chapterParas\)\}\}" class="nxd"[^>]*catchtap="onStoryDone"/)
  assert.match(read('pages/play/index.js'), /onStoryDone\(\) \{ if \(storyEndReady\(this\.data\.chapterParas\)\) this\.continueChapterStory\(\); \}/)
})

test('「更多 · 下一棵树」:颂歌的树没坐标时开寻树弹窗,不走 openMapPopup(它会退回 openStoryMap、关掉故事流 → 只剩 🔍 的空页)', () => {
  const xp = read('pages/play/utils/xmas-play.js')
  assert.match(xp, /const n = \(this\.data\.nodes \|\| \[\]\)\.find\(\(x\) => !x\.done\) \|\| \{\};\n\s*if \(!\(\+n\.lat && \+n\.lng\)\) return this\.data\.carol \? this\.openCarolTrees\(\) : toast\('下一棵：' \+ t\.next\);\n\s*setTimeout\(\(\) => \{ if \(this\.openMapPopup\) this\.openMapPopup\(\); \}, 220\);/)
})

