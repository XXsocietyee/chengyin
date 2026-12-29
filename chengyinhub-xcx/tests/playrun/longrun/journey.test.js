'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { open, sleep, X } = require('../m7-q/kit.js')
const { watch } = require('../story-page/order.js')
const card = require('node:fs').readFileSync(X + '/pages/play/dice-card.wxml', 'utf8')
const tap = card.match(/class="dc-go dc-action"[^>]*catchtap="(\w+)"/)[1]
const kinds = ['choice', 'image', 'spell', 'order', 'match', 'sorting', 'story', 'choice']

async function roll(w, kind) {
  w.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind, from: null } } })
  await w.tap('run-duel')
  await w.until(() => w.run[kind], '掷出')
  if (!w.run[kind].final) await w.tap('run-duel', 1)
  await w.tap('run-duel')
  await w.until(() => w.scene !== 'duel', '离开对决')
}

async function book(w, dice) {
  if (dice) await w.until(() => w.scene === 'passport' && w.stage.c.data.d['run-passport']?.trips?.[0].stops.length === 8, '护照八站')
  else await w.until(() => w.page.data.pass?.on && w.page.data.pass.data.road?.ok && w.page.data.pass.data.ticket, '普通护照和票')
}

function fromWallet(w, style) {
  const note = { look: style.toUpperCase(), pal: 'default', pet: 'peng', at: [195, 420], pic: '/交接.png' }
  require('../../../subpackagePass/enter/run.js').give(note)
  w.app.globalData.enter = { pic: note.pic, since: Date.now() }
  w.page._enterStart()
  assert.equal(w.page.data.enterIn.on, true)
}

function dialogue(p) {
  const create = p.createIntersectionObserver, raw = p.setData
  let enter, flights = 0
  p.createIntersectionObserver = opts => {
    const eye = create(opts), observe = eye.observe
    eye.observe = (sel, fn) => {
      if (sel === '.chfull__para') enter = () => fn({ id: 'chapter-block-0', intersectionRatio: 1 })
      else observe.call(eye, sel, fn)
    }
    return eye
  }
  p.setData = (patch, cb) => {
    if (patch['storyCue.go']) flights++
    raw(patch, cb)
  }
  return async w => {
    await w.until(() => enter && !p.data.chEnter, '读到对白')
    p.setData({ reducedMotion: false })
    enter()
    await w.until(() => p.data.storyCue?.kind === 'notice', '消息')
    enter()
    await w.until(() => !p.data.storyCue && !p.data.storyBounce && p.data.castUnread === 1, '飞进背包')
    assert.equal(flights, 1)
    assert.equal(p._castDialogueLog.length, 1)
    p.setData({ reducedMotion: true })
  }
}

function mountBook(w) {
  // 普通护照的画布不在页面桩里，只接它的就绪检查和合上回调。
  const find = w.page.selectComponent
  w.page.selectComponent = q => q === '#passBook' ? { marks() {} } : find(q)
}

for (const style of ['paper', 'cyber', 'survival', 'stardust']) for (const result of ['普通', '赢', '输']) {
  test(style + ' ' + result + ' 四章八站七种题，走完回票夹、重开回顾', async t => {
    const dice = result !== '普通'
    let world
    const opts = {
      dice, kinds, stay: !dice, look: { style: style.toUpperCase(), palette: 'DEFAULT' }, lookClass: 'look--' + style,
      rolls: dice ? [15, 19, result === '赢' ? 20 : 9] : null,
      ending: { id: 900, name: '尾声', blocks: [{ type: 'text', key: 'z', content: '测试终点' }] },
      body(d) {
        d.routeState.playerProfile = { name: '乙' }
        d.castConfig = { enabled: true, cast: [{ id: 'a', name: '甲' }] }
        d.chapters[0].blocks.splice(1, 0, { type: 'line', key: 'line', speaker: 'a', content: '合成对白' })
        // 续写题的桩有自己的局号，开掷骰时跟随实际的开局回包。
        if (dice && world) {
          const id = world.call('GET', '/api/play/check/run/state', { topicId: 1 }).data?.sessionId
          if (id) d.routeState.sessionId = id
        }
      },
    }
    const w = world = await open(opts), p = w.page, d = p.data
    const pages = global.getCurrentPages
    t.after(() => { world.page._passClose?.(); world.close(); global.getCurrentPages = pages })
    mountBook(w)
    const rows = watch(p)
    const read = dialogue(p)
    fromWallet(w, style)
    if (dice) await w.opening()
    else {
      // 普通主题先等票夹交接图撤下再点，把第一章的章门留在屏上。
      p.loadData(true)
      await w.until(() => !d.enterIn.on && (d.storyIntro.show || d.order), '票夹落地')
      if (d.storyIntro.show) p.startStoryIntro()
      await w.until(() => d.chapterGate.show || d.routeFly.show, '第一章开场')
      if (d.routeFly.show) p.onRouteFlyGo()
      await w.until(() => d.chapterGate.show, '第一章的门')
      p.continueChapterGate()
    }
    const gates = []
    let heals = 0
    for (let i = 1; i <= kinds.length; i++) {
      await sleep(180)
      if (p._chapterTrailNext) {
        gates.push(d.chapter.id)
        p.onStoryDone()
        await w.until(() => d.chapterGate.show, '章末')
        p.continueChapterGate()
      }
      await w.until(() => {
        if (d.routeFly.show && d.routeFly.card?.leg) p.onRouteFlyGo()
        return d.order === 'read' && !d.chapterGate.show && !d.routeFly.show
      }, '正文')
      await sleep(160)
      if (dice && w.run.zero.includes('sta')) {
        await p.openThemeBackpack()
        await p.onThemeBagAction({ detail: { operation: 'HEAL' } })
        await w.tap('run-ball')
        await w.until(() => w.scene === 'story' && !w.run.zero.includes('sta'), '归零恢复')
        heals++
      }
      if (w.run?.canRoll === 'mid') await roll(w, 'mid')
      await w.at(i)
      if (i === 1) await read(w)
      assert.equal(d.dice.look, style)
      assert.equal(d.dice.on, dice)
      assert.equal(Number(d.nextNode.nodeId), 9000 + i)
      p[tap]({ type: 'tap', currentTarget: { dataset: { ch: d.chapter.id, nodeid: d.nextNode.nodeId } } })
      await w.until(() => w.ph === 'play' || w.kit.told?.node === String(9000 + i) && w.kit.kit.writable, '第' + i + '站能作答')
      assert.ok(!d.chapterGate.show && !d.routeFly.show && !d.storyCue, '题面被盖住')
      const k = kinds[i - 1]
      if (k === 'story') await w.give(k, false)
      await w.give(k, true)
      await w.go()
      await w.until(() => w.done.has(i) && d.nodes[i - 1].done, '节点完成')
    }
    assert.deepEqual(w.arrived, [1, 2, 3, 4, 5, 6, 7, 8])
    assert.deepEqual(gates, [701, 702, 703])
    assert.equal(heals, dice ? 1 : 0)
    assert.equal(rows[0].layer, 'map')
    assert.equal(rows[1].layer, 'enter')
    assert.ok(rows.some(r => r.layer === 'story'))
    assert.ok(!rows.some(r => r.layer === 'story' && !r.n), '露了空白正文')
    const layers = rows.map(r => r.layer).filter((v, i, a) => v !== a[i - 1])
    assert.equal(layers.filter(l => l === 'gate').length, 4, '一章一扇门')
    await sleep(450)
    if (dice) {
      await roll(w, 'end')
      assert.equal(w.run.end.ok, result === '赢')
      if (w.scene === 'ending') await w.tap('story-ending')
    } else if (!d.chapter.ending) p.onStoryDone()
    if (result === '输') {
      assert.equal(w.run.ending.version, 'regret')
      assert.equal(w.run.ending.replace, true)
      await w.until(() => w.scene === 'ending' || d.chapter.ending && d.chapterParas.length, '替换结局')
      assert.ok(!d.chapterParas.some(x => x.text === '测试终点'))
      if (w.scene !== 'ending') p.onStoryDone()
    } else {
      await w.until(() => d.chapter.ending && d.chapterParas.some(x => x.text === '测试终点'), '原结局')
      await sleep(350)
      p.onStoryDone()
    }
    if (dice) {
      await w.until(() => w.scene === 'ending', '纪念')
      await w.tap('story-ending')
    } else {
      await w.until(() => d.previewEnding?.show || d.pass?.on, '结局后')
      if (d.previewEnding?.show) p.continueLifeEnding()
    }
    await book(w, dice)
    const nav = []
    global.getCurrentPages = () => [{ route: 'subpackageMember/signup/index' }, { route: 'pages/play/index' }]
    wx.navigateBack = wx.redirectTo = wx.reLaunch = o => { nav.push(o.delta || o.url); o.success?.({}) }
    for (let i = 0; i < 2; i++) {
      if (dice) w.stage.c.onDone({ currentTarget: { dataset: { part: 'run-passport' } }, detail: {} })
      else p.onPass({ type: 'done' })
    }
    await w.until(() => nav.length, '回票夹')
    await sleep(30)
    assert.deepEqual(nav, [1])
    const again = { ...opts, user: w.user, done: w.done, store: w.kept(), rolls: null }
    p._passClose?.()
    w.close()
    const b = world = await open(again)
    mountBook(b)
    await b.enter()
    await book(b, dice)
    assert.ok(!b.log.some(l => /^view (ending|duel|open|points)/.test(l)), '重播了开场或结局')
    if (dice) {
      b.stage.c.onAct({ detail: { type: 'record' } })
      await b.until(() => b.page.data.pSheet === 'recap', '这一趟的记录')
    } else {
      b.page.onPass({ type: 'act', detail: { type: 'route' } })
      await b.until(() => b.page.data.showFinish, '回到路线')
      b.page.openFinishJournal()
      await b.until(() => b.page.data.showJournal, '故事回看')
    }
  })
}
