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

test('写故事 12-27:CYBER 场景保留 CC BY 4.0 署名', () => {
  const js = fs.readFileSync(path.join(ROOT, 'pages/publish/fabu/index.js'), 'utf8')
  const wxml = fs.readFileSync(path.join(ROOT, 'pages/publish/fabu/index.wxml'), 'utf8')
  assert.match(js, /Littlest Tokyo · Glen Fox · CC BY 4\.0/)
  assert.match(js, /_storySceneView\(/)
  assert.match(wxml, /cy-scene__credit/)
  assert.match(wxml, /cy-scene__img/)
})
