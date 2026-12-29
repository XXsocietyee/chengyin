'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { start, again, KINDS, sleep } = require('../story-gate/kit.js')

async function enter(w) {
  await w.until(() => w.can() || w.up().seat && w.page.data.order === 'read', '题或原站')
  if (!w.can()) w.page.onStoryDone()
  await w.until(w.can, '可以答题', 7000)
  const kid = w.shell.selectComponent('.qs__kid')
  assert.equal(kid.tag.at['bind:answer'], 'onAnswer')
  return a => kid.triggerEvent('answer', { answer: a })
}

test('连线判完第一对就中断，重进保留原配对和判题序号，不多扣心', async t => {
  const a = await start(t, { kinds: ['match'] })
  const answer = await enter(a)
  const one = KINDS.match.steps.right[0]
  const hp = a.run.stat.hp
  answer(one)
  answer(one)
  await a.until(() => a.run.judges?.[1]?.seq === 1 && a.can(), '一对已保留')
  const b = await again(t, a)
  await enter(b)
  assert.deepEqual(b.shell.data.q.done.pairs, one.pairs)
  assert.equal(b.run.judges[1].seq, 1)
  assert.equal(b.run.stat.hp, hp)
  assert.equal(b.log.filter(s => s.endsWith('/run/check') && s.startsWith('POST')).length, 0)
  assert.equal(b.posts.length, 0)
})

test('双击确认后服务器已判，回执未到即中断；重进只完成原站一次', async t => {
  const a = await start(t, { kinds: ['choice'] })
  const answer = await enter(a)
  const send = a.app.sendRequest
  let committed = 0
  a.app.sendRequest = r => r.url.endsWith('/advanced/action')
    ? send({ ...r, success() { committed++ } }) : send(r)
  answer(KINDS.choice.right)
  answer(KINDS.choice.right)
  await a.until(() => committed, '判对未回包')
  const b = await again(t, a)
  await b.until(() => b.page.data.order === 'read' && b.paras().length, '回到原章')
  await b.until(() => b.count() === 1, '恢复已判对的站', 6000)
  assert.equal(committed, 1)
  assert.equal(b.srv.sessions[9001].state.choice.attempts, 1)
  assert.equal(b.posts.length, 1)
  assert.equal(b.keys.size, 1)
  assert.equal(b.page.data.nextNode.nodeId, 9002)
})

for (const kind of ['choice', 'image', 'order', 'match', 'sorting', 'spell']) {
  test(kind + ' 连点提交马上返回，同一份只判一次，再进可继续', async t => {
    const w = await start(t, { kinds: [kind] })
    const answer = await enter(w)
    const K = KINDS[kind], wrong = K.steps ? K.steps.wrong[0] : K.wrong
    const send = w.app.sendRequest
    const writes = []
    w.app.sendRequest = r => {
      if (r.method !== 'POST' || !/advanced\/action|run\/check/.test(r.url)) return send(r)
      writes.push(r)
      setTimeout(() => send(r), 700)
    }
    const hp = w.run.stat.hp
    answer(wrong)
    answer(wrong)
    await w.until(() => writes.length, '发出')
    w.page.onGameStageBack()
    await sleep(300)
    assert.equal(writes.length, 1)
    assert.equal(w.posts.length, 0)
    const b = await again(t, w)
    await enter(b)
    assert.equal(b.page.data.nextNode.nodeId, 9001)
    assert.equal(b.posts.length, 0)
    if (writes[0].url.endsWith('/run/check')) {
      assert.equal(b.run.judges[1].seq, 1)
      assert.equal(b.run.stat.hp, hp - 1)
    } else assert.equal(b.srv.sessions[9001].state[kind].attempts, 1)
  })
}

test('正文分支连点并立刻切后台，下一步不吃前一步的点击', async t => {
  const { options } = require('../m7-q/told.js')
  const w = await require('../q-stuck/kit.js').start({ kinds: ['story'] })
  t.after(() => w.close())
  await w.opening()
  w.clear()
  await w.at(1)
  w.read(1)
  await w.until(() => w.kit.told && w.kit.kit.writable, '选项出现')
  const row = options(w)[0]
  row.tap()
  row.tap()
  w.hide()
  await sleep(150)
  w.show()
  await w.until(() => w.kit.told?.token > row.token, '第二步')
  row.tap()
  await sleep(120)
  assert.equal(w.srv.sent.filter(([op]) => op === 'action').length, 1)
  assert.equal(w.kit.told.prev.length, 1)
  assert.equal(w.done.size, 0)
  assert.ok(options(w).length)
})

for (const when of ['点击前', '淡出中', '末步确认后']) {
  test('正文选择' + when + '短暂切后台，回到原章能走完，只记两个选择和一次到站', async t => {
    const { options } = require('../m7-q/told.js')
    const w = await require('../q-stuck/kit.js').start({ kinds: ['story'] })
    t.after(() => w.close())
    await w.opening()
    w.clear()
    await w.at(1)
    w.read(1)
    await w.until(() => w.kit.told && w.kit.kit.writable, '能选')
    const away = async () => { w.hide(); await sleep(150); w.show() }
    if (when === '点击前') await away()
    const first = options(w)[0]
    first.tap()
    if (when === '淡出中') await away()
    await w.until(() => w.kit.told?.token > first.token, '第二步')
    assert.equal(w.kit.told.prev.length, 1)
    options(w)[0].tap()
    if (when === '末步确认后') await away()
    await w.until(() => w.done.has(1) && w.paras().some(p => p.kind === 'stopdone'), '原站完成')
    assert.equal(w.srv.sent.filter(([op]) => op === 'action').length, 2)
    assert.equal(w.log.filter(l => l === 'POST /api/play/arrive').length, 1)
  })
}

for (const scenario of ['断网', '队长收回放行', '切换账号']) {
  test('正文选择回执到达前' + scenario + '，只在原玩家可继续时续写', async t => {
    const { options } = require('../m7-q/told.js')
    const w = await require('../q-stuck/kit.js').start({ kinds: ['story'] })
    t.after(() => w.close())
    await w.opening()
    w.clear()
    await w.at(1)
    w.read(1)
    await w.until(() => w.kit.told && w.kit.kit.writable, '能选')
    const row = options(w)[0], p = w.page
    t.after(() => p._stopLeadPoll())
    row.tap()
    if (scenario === '断网') p.setData({ netOff: true })
    else {
      w.hide()
      await sleep(100)
      if (scenario === '切换账号') p._isPlayAccountCurrent = () => false
      else p.setData({ chapterCards: [{ id: 700 }, ...p.data.chapterCards],
        lead: { exists: true, status: 2, currentChapterId: 700 } })
      w.show()
    }
    await sleep(180)
    assert.equal(w.kit.told.token, row.token)
    if (scenario === '断网') {
      p.setData({ netOff: false })
      await w.until(() => w.kit.told.token > row.token, '恢复后原选择被确认')
      assert.equal(w.kit.told.prev.length, 1)
    } else {
      row.tap()
      await sleep(150)
      assert.equal(w.kit.told.token, row.token)
      if (scenario === '队长收回放行') {
        p.setData({ 'lead.currentChapterId': p.data.chapter.id })
        await w.until(() => w.kit.told.token > row.token, '重新放行后接回已确认的原选择')
        assert.equal(w.kit.told.prev.length, 1)
        assert.ok(options(w).length)
      }
    }
    assert.equal(w.srv.sent.filter(([op]) => op === 'action').length, 1)
    assert.equal(w.done.size, 0)
  })
}
