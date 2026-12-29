'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { open, opening, X } = require('../m7-bag/kit.js')
const root = '/api/play/check/run/'
const stage = fs.readFileSync(X + '/pages/playrun/components/run-stage/index.wxml', 'utf8')
const handler = stage.match(/<run-pet-mode [^>]*bind:act="(\w+)"/)[1]

function petButton(w, action) {
  const file = action === 'open' ? 'index' : 'dice-top'
  const xml = fs.readFileSync(X + '/pages/play/' + file + '.wxml', 'utf8')
  const tag = xml.match(new RegExp('data-do="' + action + '" bindtap="(\\w+)"'))
  w.page[tag[1]]({ type: 'tap', currentTarget: { dataset: { do: action } } })
}

function delay(w, op) {
  const send = w.app.sendRequest, queue = []
  w.app.sendRequest = r => r.url === root + op ? queue.push(r) : send(r)
  return async () => {
    await w.until(() => queue.length, op)
    assert.equal(queue.length, 1)
    const r = queue[0]
    const result = w.call(r.method, r.url, r.data)
    assert.equal(result.code, 200, op)
    r.success(result)
    await w.until(() => w.run.stateVersion === result.data.stateVersion && !w.stage.c._s.flight, '收到回执')
    assert.equal(queue.length, 1)
    assert.deepEqual(w.run.stat, result.data.stat)
    return result.data
  }
}

for (const action of ['USE', 'DISCARD']) {
  test('背包 ' + action + ' 连点后返回，晚回包只消耗一件，重开不会复活', async t => {
    const w = await open({ rolls: [15] })
    t.after(() => w.close())
    await opening(w)
    await w.right()
    await w.until(() => w.items().length, '收到一件')
    w.page.openThemeBackpack()
    const release = delay(w, 'item'), before = w.run.stat.sta
    assert.ok(w.press(action, 'run:1'))
    assert.equal(w.press(action, 'run:1'), false)
    w.page.openLeaveConfirm()
    assert.equal(w.page.data.themeBackpackOpen, false)
    await release()
    w.page.openThemeBackpack()
    assert.deepEqual(w.items(), [])
    assert.equal(w.page.data.themeBagBusy, false)
    assert.equal(w.run.stat.sta > before, action === 'USE')
  })
}

for (const [type, op] of [['pet.take', 'take'], ['pet.play', 'deed'], ['pet.ask', 'ask'], ['touch', 'touch']]) {
  test('宠物 ' + type + ' 同一动作报两次并返回故事，只写一次', async t => {
    const w = await open({ topic: 9, rolls: [15] })
    t.after(() => w.close())
    const post = (name, data) => w.call('POST', root + name, { topicId: 9, ...data }).data
    post('points', post('start', { pet: 'peng' }).suggest)
    if (op === 'ask') {
      w.call('GET', '/dev/stop', { topicId: 9, stop: 1, clean: 0 })
      w.done.add(1)
    }
    await w.enter()
    await w.until(() => w.scene === 'story' && w.page.data.order === 'read' && w.page.data.chapterFull, '故事')
    const c = w.stage.c
    petButton(w, 'open')
    await w.until(() => w.scene === 'pet' && c.data.d['run-pet-mode'], '宠物模式')
    const release = delay(w, op)
    const emit = () => c[handler]({ detail: { type, payload: { stop: op === 'ask' ? 2 : 1, i: 1, part: op === 'take' ? 'stamp' : undefined } } })
    emit()
    emit()
    petButton(w, 'close')
    const result = await release()
    await w.until(() => w.scene === 'story', '回到故事')
    assert.deepEqual(w.run.items, result.items)
    assert.equal(w.page.data.leavePop.show, false)
  })
}
