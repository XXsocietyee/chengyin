'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { open, X, walkStep, crossChapter } = require('../story-page/kit.js')
const { opening } = require('../story-page/page-helpers.js')

const root = '/api/play/check/run/'
const duel = fs.readFileSync(path.join(X, 'pages/playrun/components/run-duel/index.wxml'), 'utf8')
const buttons = { nudge: '花 1 点幸运加 1', accept: '认了' }
function tap(c, op) {
  assert.ok(c.live && c.data.ask && (op !== 'nudge' || c.data.nudge))
  const tag = duel.split('<view ').find(x => x.includes('class="dz__quit') && x.split('>')[0].includes('aria-label="' + buttons[op]))
  c[tag.match(/catchtap="(\w+)"/)[1]]()
}

// 甲重进，乙用同一账号直接走合同服务器。两次都差一点，能补也能认。
async function resume(t, plain = false) {
  const w = await open({ rolls: [14, 8, 9], done: new Set([1, 2, 3]) })
  t.after(() => w.close())
  const post = (op, p) => {
    const r = w.call('POST', root + op, p)
    assert.equal(r.code, 200, op)
    return r.data
  }
  post('points', post('start', { pet: 'peng' }).suggest)
  for (const stop of w.done) w.call('GET', '/dev/stop', { stop, clean: 0 })
  const first = post('roll', { at: 'mid' })
  if (plain) {
    const pack = Promise.reject(new Error('模拟分包下载失败'))
    pack.catch(() => {})
    global.__pack = pack
    await w.enter()
    await w.until(() => w.page.data.dice.lost, '重试分包')
    const index = fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8')
    w.page[index.match(/action="再试一次" bind:action="(onDiceAgain)"/)[1]]()
    await w.until(() => w.page.data.dice.plain?.some(b => b.btns.some(o => o.t === '认了')), '文字按钮')
    return { w, post }
  }
  await w.enter()
  await w.until(() => w.stage.c?.kids['run-duel']?.data.ask, '重进后接着选')
  const c = w.stage.c.kids['run-duel']
  assert.equal(c.data.nudge, first.stat.luck)
  assert.equal(w.scene, 'duel')
  return { w, c, post }
}

for (const op of ['nudge', 'accept']) {
  test('甲点「' + buttons[op] + '」断网，乙再掷，甲重连不能替新骰子做决定', async t => {
    const { w, c, post } = await resume(t)
    const send = w.app.sendRequest
    let posts = 0, second
    w.app.sendRequest = r => {
      if (r.url === root + op && ++posts === 1) {
        second = post('reroll', { at: 'mid', seq: 0 })
        return r.fail({ errMsg: 'request:fail' })
      }
      send(r)
    }
    tap(c, op)
    await w.until(() => w.run.mid.rerolls === 1 && !w.stage.c._s.flight, '重读到乙的结果')
    assert.equal(posts, 1, '甲把旧操作补发给了新骰子')
    const now = w.call('GET', root + 'state', {}).data
    assert.deepEqual(now.mid, second.mid)
    assert.deepEqual(now.stat, second.stat)
    await w.until(() => c.data.ask && c.data.nudge === second.stat.luck, '甲重新看到可选按钮')
    tap(c, op)
    await w.until(() => w.run.mid.final, '甲亲自确认新骰子')
    assert.equal(posts, 2)
    assert.equal(w.run.mid.ok, op === 'nudge')
  })
}

test('慢网连点补点，扣点后丢回执，重读只扣一次，再退出重进', async t => {
  const { w, c } = await resume(t)
  const send = w.app.sendRequest, luck = c.data.nudge
  let posts = 0
  w.app.sendRequest = r => {
    if (r.url !== root + 'nudge') return send(r)
    posts++
    send({ ...r, success: () => setTimeout(() => r.fail({ errMsg: 'request:fail' }), 1800) })
  }
  for (let i = 0; i < 5; i++) tap(c, 'nudge')
  await w.until(() => c.data.nudge === luck - 1, '幸运减一，仍可补点')
  assert.equal(posts, 1)
  assert.equal(w.run.mid.nudges, 1)
  const opts = { user: w.user, done: w.done, store: w.kept() }
  w.close()
  const b = await open(opts)
  t.after(() => b.close())
  await b.enter()
  await b.until(() => b.stage.c?.kids['run-duel']?.data.ask, '同一局再次进来')
  assert.equal(b.stage.c.kids['run-duel'].data.nudge, luck - 1)
  assert.equal(b.log.filter(l => l.startsWith('POST ' + root)).length, 0)
})

test('两站耗尽体力，换章后正文可读，背包恢复只交一次', async t => {
  const w = await open({ rolls: [6] })
  t.after(() => w.close())
  await opening(w)
  assert.equal(w.run.stat.sta, 2)
  await walkStep(w)
  await walkStep(w)
  await w.until(() => w.run.zero.includes('sta'), '体力为零')
  assert.equal(w.scene, 'story')
  await walkStep(w)
  assert.equal(w.page.data.chapter.id, 702)
  assert.equal(w.page.data.chapterGate.show, false)
  assert.equal(w.run.heals.sta, 1)
  assert.ok(w.run.stat.sta > 0)
})

test('普通主题换章、退出再进，不挂掷骰组件或请求', async t => {
  const opts = { topic: 9, dice: false }
  const w = await open(opts)
  t.after(() => w.close())
  await w.enter()
  await w.stop()
  await w.stop()
  await w.until(() => w.page._chapterTrailNext, '下一章入口')
  await crossChapter(w)
  const store = w.kept()
  w.close()
  const b = await open({ ...opts, store, done: w.done })
  t.after(() => b.close())
  await b.enter()
  await b.until(() => b.page.data.order === 'read' && b.page.data.chapter.id === 702, '重进第二章')
  for (const page of [w, b]) {
    assert.ok(page.page.data.chapterParas.length)
    assert.equal(page.page.data.dice.on, false)
    assert.equal(page.stage.c, null)
    assert.deepEqual(page.log.filter(l => l.includes(root)), [])
  }
})

for (const op of ['nudge', 'accept']) {
  test('甲的「' + buttons[op] + '」首次送到时，乙已经再掷，服务器不改新骰子', async t => {
    const { w, c, post } = await resume(t)
    const send = w.app.sendRequest
    let reply, second
    w.app.sendRequest = r => {
      if (r.url !== root + op) return send(r)
      second = post('reroll', { at: 'mid', seq: 0 })
      reply = w.call('POST', r.url, r.data)
      r.success(reply)
    }
    tap(c, op)
    await w.until(() => reply && !w.stage.c._s.flight, '旧请求到达')
    assert.equal(reply.errorCode, 'DR_CONFLICT')
    assert.deepEqual(w.call('GET', root + 'state', {}).data.mid, second.mid)
    await w.until(() => c.data.ask && c.data.nudge === second.stat.luck && w.run.mid.rerolls === 1, '显示新骰子')
  })
}

test('分包下载失败走文字按钮，甲断网认了，乙再掷，甲看到新点数和两个按钮', async t => {
  const { w, post } = await resume(t, true)
  const send = w.app.sendRequest, d = w.page.data.dice
  let posts = 0, second, body
  w.app.sendRequest = r => {
    if (r.url === root + 'accept' && ++posts === 1) {
      body = r.data
      second = post('reroll', { at: 'mid', seq: 0 })
      return r.fail({ errMsg: 'request:fail' })
    }
    send(r)
  }
  const xml = fs.readFileSync(path.join(X, 'pages/play/dice-plain.wxml'), 'utf8')
  const b = d.plain.findIndex(row => row.btns.some(o => o.t === '认了'))
  const i = d.plain[b].btns.findIndex(o => o.t === '认了')
  w.page[xml.match(/data-b="\{\{bi\}\}" data-i="\{\{oi\}\}" catchtap="(\w+)"/)[1]]({ currentTarget: { dataset: { b, i } } })
  await w.until(() => second && !d.wait && d.plain.some(row => row.num === String(second.mid.total)), '新点数')
  assert.equal(posts, 1)
  assert.equal(Number(body.rerolls), 0)
  assert.deepEqual(d.plain.flatMap(row => row.btns.map(o => o.t)), ['再掷', '认了'])
})
