'use strict'

const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')

const ROOT = path.resolve(__dirname, '../..')
const proEditorStory = require('../../pages/publish/utils/publish/pro-editor-story.js')
const storyCast = require('../../pages/publish/utils/publish/story-cast.js')

test('写故事 12-27:gallery 版式支持 1/2/3/4/9,其余回落 1', () => {
  for (const n of [1, 2, 3, 4, 9]) assert.equal(proEditorStory.galleryLayoutOf(n), n)
  for (const bad of [0, 5, 6, 8, 10, -1, 'abc']) assert.equal(proEditorStory.galleryLayoutOf(bad), 1)
})

test('写故事 12-27:line 块保留最多 3 句玩家回答(无角色接话字段)', () => {
  const fields = storyCast.lineFields({
    type: 'line',
    speaker: 'c1',
    content: '你来了',
    audioUrl: '',
    replies: ['来了', '路有点堵', '等很久了吗', '多余第四句'],
  })
  assert.deepEqual(fields.replies, ['来了', '路有点堵', '等很久了吗'])
  assert.equal('npcReply' in fields, false)
  assert.equal('characterReply' in fields, false)
})

test('写故事 12-27:server-draft 对 line.replies 保留并去空白', () => {
  const wxml = fs.readFileSync(path.join(ROOT, 'pages/publish/fabu/index.wxml'), 'utf8')
  const sdSrc = fs.readFileSync(path.join(ROOT, 'pages/publish/utils/publish/server-draft.js'), 'utf8')
  assert.match(sdSrc, /line:\s*\[[^\]]*'replies'[^\]]*\]/)
  assert.doesNotMatch(wxml, /openStoryMore|storyOptions|corridor-sheet\.wxml/)
  assert.match(wxml, /class="ed-foot"/)
  assert.match(wxml, /class="cy-scene /)
})

test('写故事 12-27:章节顶图复用玩家端模块(require.async),无 CSS 示意渐变', () => {
  const js = fs.readFileSync(path.join(ROOT, 'pages/publish/fabu/index.js'), 'utf8')
  const wxml = fs.readFileSync(path.join(ROOT, 'pages/publish/fabu/index.wxml'), 'utf8')
  const wxss = fs.readFileSync(path.join(ROOT, 'pages/publish/fabu/index.wxss'), 'utf8')
  // 移除 CSS 示意渐变近似
  assert.doesNotMatch(wxss, /\.cy-scene--(stardust|paper|survival)/)
  // 跨分包复用玩家端模块,零硬编码复制
  assert.match(js, /require\.async\(['"]\.\.\/\.\.\/play\/utils\/proto-world\.js['"]\)/)
  assert.match(js, /require\.async\(['"]\.\.\/\.\.\/play\/utils\/city-bg\.js['"]\)/)
  assert.match(js, /require\.async\(['"]\.\.\/\.\.\/playkit\/utils\/weather-live\.js['"]\)/)
  assert.doesNotMatch(js, /STORY_CITY_BG_BASE|STORY_CITY_BG_CREDIT|Littlest Tokyo · Glen Fox · CC BY 4\.0/)
  assert.match(js, /cityBg\.cityBgFor\(/)
  assert.match(js, /cityBg\.CREDIT/)
  assert.match(js, /_cleanupStoryScene\(/)
  // .cy-scene 内挂 2d canvas
  assert.match(wxml, /<view[^>]*class="cy-scene[^>]*>[\s\S]*?<canvas[^>]*type="2d"[^>]*id="storySceneCv"/)
  // 2026-12-27 Claude 答复:编辑页顶图去掉署名小字,署名留在玩家看到城市画面的地方
  assert.doesNotMatch(wxml, /cy-scene__credit/)
  assert.match(wxml, /cy-scene__img/)
})
