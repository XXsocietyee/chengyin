'use strict'
// 真页面、总控和模拟服务。把 scroll-view 的重铺归零和页面要滚的位置按顺序交给 Chromium 重放。
const test = require('node:test')
const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const { route, scroll, shield, sleep } = require('./route')
const boot = require('../../../pages/play/utils/play-boot')
const switcher = require('../../../pages/play/utils/chapter-switch')
const xml = require('node:fs').readFileSync(require.resolve('../../../pages/play/index.wxml'), 'utf8')
const title = new Function('d', "with({storyBarTitle:'',...d}){return " + /chapter: \{name: (.*?), ending: chapter.ending/.exec(xml)[1] + '}')

test('WebView 只挡原来要锁的触摸，Skyline 仍切 scroll-y', () => {
  for (const sky of [true, false]) for (let i = 0; i < 64; i++) {
    const d = { dice: { lock: i&1, slip: i&2 }, quiz: { lock: i&4, returning: i&8 }, playKit: { quiz: i&16, show: i&32 }, sky }
    const locked = !d.quiz.returning && !d.dice.slip && !!(d.dice.lock || d.quiz.lock && d.playKit.quiz && d.playKit.show)
    assert.equal(scroll(d), !sky || !locked)
    assert.equal(shield(d), !sky && locked)
  }
})

function model(w) {
  const p = w.page, d = p.data, b = w.box, set = p.setData, query = p.createSelectorQuery
  let recording, observer, prior, inject
  // 归零也会让上一章进入视口，走真章名观察器。
  function watch() {
    const io = p.createIntersectionObserver
    p.createIntersectionObserver = () => ({ relativeTo() { return this }, observe(_, f) { observer = f }, disconnect() {} })
    p._toneKey = null
    switcher.watch(p, 844)
    p.createIntersectionObserver = io
    assert.ok(observer)
    prior = p._toneIO
  }
  function paint() {
    if (!prior || prior !== p._toneIO) watch()
    const rows = b.rows()
    let offset = -b.top
    for (const c of d.chapterPrior) {
      offset += 80
      for (const item of c.items) offset += rows.find(r => r.p === item).h
      observer({ id: 'chapter-over-' + c.id, intersectionRatio: offset < 240 ? 1 : 0, boundingClientRect: { top: offset }, relativeRect: { bottom: 240 } })
    }
  }
  function reset(reason) {
    if (!recording || !inject) return
    recording.push([reason, 0])
    b.put(0, 'native')
    paint()
  }
  p.setData = function (patch, cb) {
    const before = scroll(d)
    set(patch, cb)
    if (before !== scroll(d)) reset(before ? 'lock' : 'unlock')
    if (patch.chapterParas || patch.chapterPrior) reset('layout')
  }
  p.createSelectorQuery = () => {
    const q = query(), exec = q.exec
    q.exec = cb => exec(rows => {
      for (const r of rows) if (r?.node?.scrollTo) {
        const node = r.node
        r.node = { ...node, scrollTo(o) {
          if (!scroll(d)) return
          const stop = o.top === b.top && !o.animated && (d.dice.lock || d.dice.veil || d.diceReview || !boot.noOverlayOpen(p))
          node.scrollTo(o)
          if (recording && !stop) { recording.push(['page', b.top]); paint() }
        } }
      }
      cb?.(rows)
    })
    return q
  }
  return { reset, start(fault = true, offset = 120) {
    inject = fault
    p._storyTouchAt = Date.now()
    b.swipe(b.most() - offset - b.top)
    paint()
    recording = [['before', b.top]]
    assert.ok(b.top > b.rows().cur + 1)
    return recording
  }, stop() { recording = null } }
}

async function exercise(w, name) {
  const p = w.page, d = p.data
  switch (name) {
    case '阿蓬顶部':
    case '阿蓬底部': {
      const pet = action => p.onDicePet({ currentTarget: { dataset: { do: action } } })
      pet('open')
      await w.until(() => w.scene === 'pet' && w.stage.c.kids['run-pet-mode']?.data.on, name)
      return async () => {
        if (name === '阿蓬顶部') pet('close')
        else w.stage.c.kids['run-pet-mode'].tapClose()
        await w.until(() => w.scene === 'story', name + '回故事')
      }
    }
    case '背包': await p.openThemeBackpack(); assert.ok(d.themeBackpackOpen); return () => p.closeThemeBackpack()
    case '护照': p.onDiceBook(); await w.until(() => w.scene === 'book', name); return () => w.stage.c.tell('back')
    case '暂停':
      if (d.runState === 'idle') p.onRunToggle()
      p.onRunToggle()
      assert.equal(d.runState, 'paused')
      return () => p.onRunToggle()
    case '返回确认': p.openLeaveConfirm(); assert.ok(d.leavePop.show); return () => p.closeLeaveConfirm()
    case '章节列表': p.onPassPill(); assert.ok(d.chapterPick.show); return () => p.closeChapterPick()
    case '设置': p.openPSheet('settings'); assert.equal(d.pSheet, 'settings'); return () => p.closePSheet()
    case '地图': p.openStoryMap(); assert.ok(d.storyMap); return () => p.closeStoryMap()
    case '切后台': w.hide(); return () => w.show()
    case '会话刷新': return () => p.loadData()
    case '断线重连': p.setData({ netOff: true }); return () => { p.setData({ netOff: false }); p._routeCopyBack(true); p._netBack(false) }
    // 假服务器没有历史答题凭证，按 _openDiceReview 授权后的投影挂载，关闭走原入口。
    case '回看': p.setData({ diceReview: { dice: true }, 'dice.lock': true }); return () => p.onCloseDiceReview()
    case '提示':
      p.setData({ 'game.nodeId': d.nextNode.nodeId })
      await p.openHelpPanel()
      assert.ok(d.helpPanel.show)
      return () => p.closeHelpPanel()
    case '掷骰':
      p.onDiceAct({ detail: { type: 'open-roll', payload: { kind: 'mid', from: null } } })
      await w.until(() => w.scene === 'duel', name)
      return () => w.stage.c.tell('back')
    case '弹球':
      for (let i = w.run.zero.length ? 0 : w.run.stat.hp; i > 0; i--) w.call('GET', '/dev/wrong', { stop: Math.min(d.doneCount + 1, d.nodes.length), kind: 'choice' })
      p._diceStopped()
      await w.until(() => w.scene === 'ball', name)
      return async () => { await w.tap('run-ball'); await w.until(() => w.scene === 'story' && !w.run.zero.length, '回血') }
  }
}
// 浏览器把正文按夹具每行的实测位置摆回去。用同一行的屏幕坐标读回，不能只比发出的指令。
async function check(tab, log, b) {
  const rows = b.rows(), anchor = rows.find(r => r.y >= log[0][1])
  return tab.evaluate(({ log, height, y }) => {
    const box = document.querySelector('main'), article = box.firstChild
    article.style.height = height + 'px'
    article.firstChild.style.top = y + 'px'
    let before
    for (const [kind, top] of log) {
      if (kind === 'lock' || kind === 'unlock') box.style.overflow = kind === 'lock' ? 'hidden' : 'auto'
      if (kind === 'layout') box.replaceChildren(article.cloneNode(true))
      if (box.style.overflow !== 'hidden' || top === 0) box.scrollTop = top
      if (kind === 'before') before = box.querySelector('i').getBoundingClientRect().top
    }
    return log[0][1] + before - box.querySelector('i').getBoundingClientRect().top
  }, { log, height: rows.all, y: anchor?.y ?? rows.cur })
}

test('WebView 第二、三章：盖住、重排、解锁后读点与页头一起归位', async t => {
  const chrome = await chromium.launch({ executablePath: process.env.CHROME || undefined })
  t.after(() => chrome.close())
  const tab = await chrome.newPage({ viewport: { width: 390, height: 844 } })
  await tab.setContent('<main style="overflow:auto;height:844px"><article style="position:relative"><i style="position:absolute"></i></article></main>')
  const rules = require((process.env.DICE_CONTRACT || '../../../../contract/dice-run') + '/rules.js')
  const create = rules.create
  t.mock.method(rules, 'create', cfg => create(cfg, 7))
  const finish = state => {
    delete state.nodeStates[9008]
    Object.assign(state, { status: 'COMPLETED', currentNodeId: null, recommendedNodeId: null })
  }
  const w = await route('paper', true, undefined, d => {
    // 甲组 908 局是三章七站，第七站后仍有正文和路骰。
    const last = d.chapters.pop()
    d.chapters[2].blocks.push(...last.blocks.slice(1, 3))
    d.nodes.pop()
    d.nodes[6].chapterId = 703
    delete d.routeState.nodeStates[9008]
    if (d.nodes[6].done) finish(d.routeState)
  })
  t.after(() => w.close())
  const receive = w.receive
  w.receive = id => {
    const response = receive(id)
    if (Number(id) === 9007) finish(response.routeState)
    return response
  }
  const p = w.page, d = p.data, b = w.box, errors = []
  const m = model(w)
  for (const chapter of [2, 3]) {
    if (chapter === 3) await w.station(5)
    for (const name of ['阿蓬顶部', '阿蓬底部', '背包', '章节列表', '暂停', '切后台', '地图']) {
      for (const offset of name.startsWith('阿蓬') ? [120, 180] : [120]) {
        const log = m.start(false, offset), top = b.top, bar = title(d)
        assert.equal(bar, '第' + chapter + '章')
        const close = await exercise(w, name)
        await sleep(90)
        await close()
        await sleep(140)
        m.stop()
        const read = await check(tab, log, b)
        t.diagnostic([chapter, name, '无归零', top, b.top, read, title(d), log.map(x => x[0]).join('/')].join(' '))
        if (bar !== title(d) || Math.abs(top - read) > 1 || Math.abs(top - b.top) > 1 || log.length !== 1) errors.push(chapter + name + offset)
      }
    }
    for (const name of ['阿蓬顶部', '阿蓬底部', '弹球', '掷骰', '背包', '护照', '暂停', '返回确认', '提示', '章节列表', '回看', '地图', '设置', '切后台', '会话刷新', '断线重连']) {
      const log = m.start(), top = b.top, bar = title(d)
      assert.equal(bar, '第' + chapter + '章')
      const close = await exercise(w, name)
      await sleep(30)
      p.setData({ chapterParas: d.chapterParas.slice() })
      await close()
      await sleep(160)
      m.stop()
      const read = await check(tab, log, b)
      t.diagnostic([chapter, name, top, b.top, read, title(d), log.map(x => x[0]).join('/')].join(' '))
      if (bar !== title(d) || Math.abs(top - read) > 1 || Math.abs(top - b.top) > 1) errors.push(chapter + name)
    }
    const log = m.start(), top = b.top, bar = title(d)
    await w.solve(chapter + 2)
    const station = r => !r.old && r.p.kind === 'stopdone' && Number(r.p.nodeId) === 9002 + chapter
    await w.until(() => b.top > top && b.rows().some(r => station(r) && r.y + r.h < b.top + 844), '看见本次到站新行')
    await sleep(80)
    m.stop()
    const read = await check(tab, log, b)
    const rows = b.rows(), first = rows[rows.findIndex(station) + 1]
    t.diagnostic([chapter, '续铺', top, b.top, read, title(d), '新行', first.y, log.map(x => x[0]).join('/')].join(' '))
    if (first.old || first.p.kind !== 'text' || first.y + first.h < read || first.y >= read + 844) errors.push(chapter + '新行')
    if (bar !== title(d) || read <= top || Math.abs(read - b.top) > 1) errors.push(chapter + '续铺')
  }
  for (const n of [6, 7]) { await w.station(n); await w.solve(n) }
  await sleep(500)
  assert.equal(d.doneCount, 7)
  assert.equal(d.total, 7)
  const log = m.start(), top = b.top
  assert.ok(w.run.road.over)
  assert.equal(title(d), '第3章')
  const close = await exercise(w, '弹球')
  await close()
  await sleep(120)
  m.stop()
  const read = await check(tab, log, b)
  t.diagnostic([3, '末站回血', top, b.top, read, title(d), d.doneCount, d.total, log.map(x => x[0]).join('/')].join(' '))
  if (title(d) !== '第3章' || Math.abs(top - read) > 1 || Math.abs(top - b.top) > 1 || d.doneCount !== 7) errors.push('末站回血')
  assert.deepEqual(errors, [])
})

test('重叠遮盖不补滚，只有整章重铺复量，迟回不抢手势、换局、换章、续铺或已卸载的页面', async () => {
  for (const action of ['归位', '手势', '换局', '换章', '续铺', '卸载', 'Skyline']) {
    const pending = [], writes = []
    const p = {
      data: { chapterFull: true, chapter: { id: 3 }, doneCount: 5, sky: action === 'Skyline' },
      _storyTop: 1100, _routeState: { sessionId: 'A' },
      setData(patch) { Object.assign(this.data, patch) },
      createSelectorQuery() {
        return { select() { return this }, fields() { return this }, exec(cb) { pending.push(cb) } }
      }
    }
    boot.wrapParaLimit(p)
    p.setData({ themeBackpackOpen: true })
    p.setData({ pSheet: 'settings', themeBackpackOpen: false })
    await sleep(8)
    assert.equal(pending.length, 0)
    p.setData({ pSheet: '' })
    await sleep(8)
    assert.equal(pending.length, 0, '露出后不再补滚')
    p.setData({ chapterPrior: [{ id: 1 }] })
    p._storyTop = 0
    await sleep(8)
    assert.equal(!!pending.length, !p.data.sky, action)
    if (action === '手势') p._storyTouchAt = Date.now()
    if (action === '换局') p._routeState.sessionId = 'B'
    if (action === '换章') p.setData({ chapter: { id: 4 } })
    if (action === '续铺') p.setData({ doneCount: 6 })
    if (action === '卸载') boot.left(p)
    pending[0]?.([{ height: 844, scrollTop: 0, node: { scrollTo: o => writes.push(o.top) } }])
    boot.left(p)
    assert.deepEqual(writes, action === '归位' ? [1100] : [], action)
  }
})

test('WebView 弹球、阿蓬、背包和护照期间不动旧行，回故事再接上新段，不下滚', async t => {
  const w = await route('paper', true)
  t.after(() => w.close())
  const p = w.page, d = p.data, b = w.box, m = model(w)
  for (const name of ['阿蓬顶部', '护照', '背包', '弹球']) {
    const log = m.start(false), top = b.top, close = await exercise(w, name)
    const old = d.chapterParas, tail = '续在下方' + name
    const at = d.chapter.blocks.findLastIndex(x => x.type === 'node')
    d.chapter.blocks.splice(at, 0, { type: 'text', content: tail, key: tail })
    p.openChapterFull()
    p.openChapterFull()
    await sleep(75)
    assert.equal(d.chapterParas === old, true, name + ' 遮盖时不重铺')
    await close()
    await w.until(() => d.chapterParas !== old, '回到故事才续铺')
    await sleep(120)
    m.stop()
    assert.equal(d.dice.scene, 'story')
    const lines = ps => ps.filter(x => x.kind === 'text').map(x => x.text)
    assert.deepEqual(lines(d.chapterParas), [...lines(old), tail])
    assert.deepEqual(log, [['before', top]], name + ' 不主动写滚动')
    assert.equal(b.top, top)
  }
})

test('WebView 惯性中开包只在打开时原地停一次，读回停点，关包及迟回不写', () => {
  for (const action of ['开包', '关包', '重开', '换章', '换局', '卸载', 'Skyline']) {
    const pending = [], writes = []
    const p = {
      data: { chapterFull: true, chapter: { id: 3 }, sky: action === 'Skyline', dice: { on: true, scene: 'story' } },
      _storyAt: Date.now(), _storyTop: 963, _routeState: { sessionId: 'A' },
      setData(patch) { Object.assign(this.data, patch) },
      createSelectorQuery() {
        return { select() { return this }, fields() { return this }, exec(cb) { pending.push(cb) } }
      }
    }
    const read = top => pending.shift()?.([{ height: 904, scrollTop: top, node: { scrollTo: o => writes.push(o) } }])
    boot.wrapParaLimit(p)
    p.setData({ themeBackpackOpen: true })
    p.setData({ themeBackpackTab: 'game' })
    if (action === '关包' || action === '重开') p.setData({ themeBackpackOpen: false })
    if (action === '重开') p.setData({ themeBackpackOpen: true })
    if (action === '换章') p.setData({ chapter: { id: 4 } })
    if (action === '换局') p._routeState.sessionId = 'B'
    if (action === '卸载') boot.left(p)
    read(874.25)
    if (action === '开包') {
      assert.deepEqual(writes, [{ top: 874.25, animated: false }])
      read(874)
      assert.equal(p._storyTop, 874)
      p.setData({ themeBackpackOpen: false })
      assert.equal(pending.length, 0)
      assert.equal(writes.length, 1)
    } else assert.deepEqual(writes, [], action)
    boot.left(p)
  }
})
