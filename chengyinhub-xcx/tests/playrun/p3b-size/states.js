'use strict'
// 页面的时钟会加速，在独立 Node 进程运行，避免改到 Playwright 自己的时钟。
const assert = require('node:assert/strict')
const { open, sleep } = require('../m7-q/kit')
const fs = require('node:fs')
const [look, output] = process.argv.slice(2)
const snapshots = {}
const copy = value => JSON.parse(JSON.stringify(value))

async function actors() {
  let enter
  const w = await open({ dice: true, rolls: [15], lookClass: 'look--' + look,
    look: { style: look.toUpperCase(), palette: 'DEFAULT' },
    body(d) {
      d.routeState.playerProfile = { name: '乙' }
      d.castConfig = { enabled: true, cast: [{ id: 'a', name: '小林' }] }
      d.chapters[0].blocks.splice(1, 0, { type: 'line', key: 'line', speaker: 'a', content: '柜台上的那张车票，可以帮我收好吗？' })
    }
  })
  const p = w.page, d = p.data, create = p.createIntersectionObserver
  p.createIntersectionObserver = options => {
    const eye = create(options), observe = eye.observe
    eye.observe = (selector, fn) => {
      if (selector === '.chfull__para') enter = () => fn({ id: 'chapter-block-0', intersectionRatio: 1 })
      else observe.call(eye, selector, fn)
    }
    return eye
  }
  try {
    await w.opening()
    await w.until(() => d.order === 'read' && !d.chEnter && !d.chapterGate.show && enter, '角色对白')
    await w.at(1)
    await sleep(220)
    p.setData({ reducedMotion: false })
    enter()
    await w.until(() => d.storyCue?.kind === 'notice', '消息条')
    snapshots.notice = copy(d)
    await w.until(() => d.storyCue?.go, '飞进背包')
    snapshots.flight = copy(d)
    await w.until(() => !d.storyCue && d.castUnread === 1, '入袋')
    p.openCastCardById({ currentTarget: { dataset: { id: 'a' } } })
    await w.until(() => d.cast.card?.in, '角色卡')
    snapshots.actor = copy(d)
  } finally { w.close() }
}

async function run() {
  const w = await open({ dice: true, rolls: [15], kinds: ['choice'], lookClass: 'look--' + look,
    look: { style: look.toUpperCase(), palette: 'DEFAULT' },
    body(d) {
      d.nodes.pop()
      d.chapters.at(-1).blocks = d.chapters.at(-1).blocks.filter(b => b.nodeId !== 9008)
      d.topicName = '最后一件失物'
      d.chapters[0].name = '失物招领处'
      d.chapters[0].blocks[0].content = '柜台上还有几张车票。灯亮着，窗边的钟慢慢走着。'
      d.nodes[0].name = '最后一趟夜班车经过的旧码头失物招领处和候船室最里面的那扇窗'
      d.nodes[1].name = '登记簿'
    }
  })
  const p = w.page, d = p.data
  try {
    await w.opening()
    await w.until(() => d.order === 'read' && !d.chapterGate.show && !d.chEnter, '首章落位')
    await w.at(1)
    await sleep(220)
    assert.equal(d.dice.look, look)
    const card = d.dice.cards[9001]
    assert.ok(card.name.length > 25 && !card.pin && !card.place && !card.img && !card.actor)
    snapshots.first = copy(d)
    for (let n = 1; n <= 2; n++) {
      w.call('GET', '/dev/stop', { topicId: 1, stop: n, kind: 'choice', clean: 1 })
      w.done.add(n)
      p.loadData()
      await w.until(() => d.nodes[n - 1].done && d.doneCount === n, '已完成')
      await sleep(250)
      if (n === 1) snapshots.done = copy(d)
    }
    p.openThemeBackpack()
    await sleep(150)
    snapshots.bag = copy(d)
    p.closeThemeBackpack()
    await sleep(150)
    p.onPassPill()
    await w.until(() => d.chapterPick.show, '章表')
    snapshots.chapters = copy(d)
  } finally { w.close() }
  await actors()
  fs.writeFileSync(output, JSON.stringify(snapshots))
}
run().catch(e => { console.error(e); process.exitCode = 1 })
