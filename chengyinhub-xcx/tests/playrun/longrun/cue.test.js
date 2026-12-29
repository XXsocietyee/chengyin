'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { open, X, sleep } = require('../m7-q/kit.js')

const page = fs.readFileSync(X + '/pages/play/index.wxml', 'utf8')
const card = fs.readFileSync(X + '/pages/play/dice-card.wxml', 'utf8')
const tap = card.match(/class="dc-go dc-action"[^>]*catchtap="(\w+)"/)[1]
const visible = new Function('d', 'with({castMoment:{}, ...d}){return !!(' + page.match(/<view wx:if="{{([^"]+)}}" class="cms"/)[1] + ')}')

for (const dice of [false, true]) test((dice ? '掷骰' : '普通') + '对白还在时点开本站，不能压在题上，回到正文只入袋一次', async t => {
  let enter
  const w = await open({ dice, rolls: dice ? [15] : null, kinds: ['choice'], body(d) {
    d.routeState.playerProfile = { name: '乙' }
    d.castConfig = { enabled: true, cast: [{ id: 'a', name: '甲' }] }
    d.chapters[0].blocks.splice(1, 0, { type: 'line', key: 'line', speaker: 'a', content: '合成对白' })
  } })
  t.after(() => w.close())
  const p = w.page, d = p.data, create = p.createIntersectionObserver
  p.createIntersectionObserver = opts => {
    const eye = create(opts), observe = eye.observe
    eye.observe = (sel, fn) => {
      if (sel === '.chfull__para') enter = () => fn({ id: 'chapter-block-0', intersectionRatio: 1 })
      else observe.call(eye, sel, fn)
    }
    return eye
  }
  if (dice) await w.opening()
  else await w.enter()
  await w.until(() => d.order === 'read' && !d.chEnter && !d.chapterGate.show && enter, '第一段可读')
  await w.at(1)
  await sleep(220)
  enter()
  await w.until(() => visible(d), '对白')
  const id = d.storyCue.id
  p[tap]({ type: 'tap', currentTarget: { dataset: { ch: d.chapter.id, nodeid: d.nextNode.nodeId } } })
  await w.until(() => w.ph === 'play', '题目可答')
  assert.equal(visible(d), false, '对白还盖在题上')
  await w.give('choice', true)
  await w.go()
  await w.at(2)
  await w.until(() => !d.storyCue && d.castUnread === 1, '对白只记一次未读')
  await sleep(60)
  assert.equal(p._castDialogueLog.length, 1)
  assert.equal(p._cueSeq, id)
})
