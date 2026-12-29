'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const moments = require('../../pages/play/utils/cast-moments.js')
const pets = require('../../pages/playrun/components/run-pet/pets.js')
const source = file => fs.readFileSync(path.join(__dirname, '../../pages', file), 'utf8')
const page = source('play/index.wxml'), card = source('playkit/components/cast-moment/index.wxml')

for (const [id, name] of [['peng','阿蓬'], ['douya','豆芽'], ['gudu','咕嘟'], ['mashu','麻薯'], ['mian','绵绵'], [null,'你']]) {
  test('正文入屏后显示本局拾取者并可收起 ' + name, t => {
    const old = global.wx
    global.wx = { getStorageSync() {}, setStorageSync() {} }
    t.after(() => { global.wx = old })
    t.mock.timers.enable({ apis: ['setTimeout'] })
    t.mock.method(Math, 'random', () => id ? 0.9 : 0.1)
    const item = { id: '1', name: '物品' }, rows = [{ kind: 'text' }]
    const p = {
      ...moments.methods(), _runSessionScope: () => ({ topicId: 8, memberId: 1, routeSessionId: 2 }),
      _storyItem: () => item, _bagRun: { run: { pet: id, items: [item] } }, _diceKit: { petKit: { pets } },
      data: { topicId: 8, chapter: { id: 1 }, chapterFull: true, chapterParas: rows,
        dice: { on: true, name: '阿蓬' }, reducedMotion: true },
      setData(patch) {
        if ('storyCue.go' in patch) this.data.storyCue.go = patch['storyCue.go']
        else Object.assign(this.data, patch)
      }
    }
    p._beginStoryMoments(false)
    p._markStoryMoment({ type: 'storyPickup', item }, rows)
    p._readStoryMoments({ top: 0, height: 600 }, [{ top: 0, bottom: 10 }])
    const cue = p.data.storyCue
    assert.equal(cue.kind, 'find')
    assert.equal(cue.name, name)
    assert.equal(cue.pet, !!id)
    assert.match(card, /<text>{{moment.name}}捡到了<\/text>/)
    assert.match(card, /aria-label="{{moment.name}}捡到了{{moment.item.name}}"/)
    const handler = /moment="{{storyCue}}" bind:answer="(\w+)"/.exec(page)[1]
    p[handler]({ detail: { id: cue.id } })
    assert.equal(p.data.storyCue.go, true)
    p._endStoryMoments()
  })
}

test('背包弹跳沿用当前绑定，旧选择器没有挂载点', () => {
  assert.match(page, /id="storyBag"[^>]*storyBounce/)
  assert.doesNotMatch(page, /pb-bag-bounce/)
  assert.ok(!source('play/cast-play.wxss').includes('.pb-bag-bounce'))
})
