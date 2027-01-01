'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { open, sleep, X, KINDS } = require('../m7-q/kit.js')
const { mock } = require('../story-page/kit.js')
const card = require('node:fs').readFileSync(X + '/pages/play/dice-card.wxml', 'utf8')
const tap = card.match(/class="dc-go dc-action"[^>]*catchtap="(\w+)"/)[1]
const ids = Array.from({ length: 8 }, (_, i) => 9001 + i)
const kinds = ['choice', 'image', 'spell', 'order', 'match', 'sorting', 'story', 'choice']
const parse = r => typeof r.data === 'string' ? JSON.parse(r.data) : r.data || {}

async function roll(w, kind) {
  w.page.onDiceAct({ detail: { type: 'open-roll', payload: { kind, from: null } } })
  await w.tap('run-duel')
  await w.until(() => w.run[kind], '掷出')
  if (!w.run[kind].final) await w.tap('run-duel', 1)
  await w.tap('run-duel')
  await w.until(() => w.scene !== 'duel', '回故事')
}

// 每种故障起一局。沿用题目与骰子合同服务器，只模拟到站回执和普通背包。平台积分不随到站回执下发。
async function journey(t, dice, fault, style) {
  const topic = dice ? 1 : 9, user = 'journey-' + process.pid + '-' + fault + topic
  const ledger = new Map(), done = new Set(), writes = [], injected = new Set()
  // 服务器在首个进度写入上发奖。逐站断言到站次数、动作号、判题和回执，不能据此断言真实积分余额。
  const state = () => mock.call(user, 'GET', '/api/play/check/run/state', { topicId: '1' }).data
  const sid = () => dice ? String(state()?.sessionId || '') : '71'
  const xp = [], ops = [], pages = global.getCurrentPages
  let route, w, stamina
  const body = d => {
    d.routeState.sessionId = sid()
    route = d.routeState
    d.nodes.forEach(n => {
      const row = ledger.get(n.nodeId)
      if (row) Object.assign(n, { puzzleScore: row.puzzleScore, completionMode: 'SOLVED' })
    })
  }
  const items = () => [...ledger.values()].map(r => r.item)
  async function visit(previous) {
    const store = previous?.kept()
    if (previous) { previous.page._passClose?.(); previous.close() }
    w = await open({ user, done, store, body, dice, topic, kinds, rolls: dice && !previous ? [15, 19, 20] : null,
      look: { style: style.toUpperCase(), palette: 'DEFAULT' }, lookClass: 'look--' + style,
      ending: { id: 900, name: '尾声', blocks: [{ type: 'text', key: 'z', content: '测试终点' }] } })
    if (previous) Object.assign(w.srv, { sessions: previous.srv.sessions, seq: previous.srv.seq })
    // 合同桩默认按非首答发奖。此路线七个有判分的站全是干净首答，续写没有道具。
    const call = w.call
    w.call = (method, url, q) => call(method, url, url === '/dev/stop' ? { ...q, clean: 1 } : q)
    const p = w.page, d = p.data, send = w.app.sendRequest, own = w.H.loadPageConfig()
    for (const k of ['arrive', 'refreshRouteState', '_runSessionScope', '_sessionKey']) p[k] = own[k]
    p._playOwner = p._playMember()
    p._boundPlayOwner = () => p._playOwner
    p.data.netOff = false
    global.wx.getSetting = g => g.success({ authSetting: { 'scope.userLocation': true } })
    p._capturePlayLoginContext = () => ({ generation: '0' })
    const set = p.setData
    p.setData = (patch, cb) => {
      if (patch.flyScore) xp.push(patch.flyText)
      set(patch, cb)
    }
    const find = p.selectComponent
    p.selectComponent = q => q === '#passBook' ? { marks() {} } : find(q)
    w.app.sendRequest = r => {
      const q = parse(r)
      if (dice && r.method === 'POST' && /\/run\/(start|points|roll|heal)$/.test(r.url)) ops.push(r.url.split('/').pop())
      const reply = data => setImmediate(() => r.success({ code: 200, intentTerminal: true, data }))
      if (r.url.endsWith('/route-state')) return reply({ routeState: route })
      if (r.url.endsWith('/action-context')) return reply({ routeSessionId: sid(), expectedRouteVersion: route.version })
      if (r.url.endsWith('/theme/state')) return reply({ topicId: topic, sessionId: sid(), version: route.version, status: 'ACTIVE', inventoryEnabled: true, contents: items() })
      if (/\/(arrive|action-receipt)$/.test(r.url)) {
        const id = Number(q.nodeId)
        let row = ledger.get(id)
        if (r.method === 'POST') {
          if (fault === '到站断网' && !injected.has(id)) {
            injected.add(id)
            return setImmediate(() => r.fail({ errMsg: 'request:fail ERR_INTERNET_DISCONNECTED' }))
          }
          writes.push([id, q.routeActionId])
          if (!row) {
            const receipt = w.receive(id)
            route = receipt.routeState
            const item = { kind: 'ITEM', quantity: 1, id: 'item-' + id, name: '样品' + id }
            row = { ...receipt, puzzleScore: 5, xp: 7, item, key: q.routeActionId }
            ledger.set(id, row)
            if (fault === '到站超时') {
              injected.add(id)
              return setTimeout(() => r.fail({ errMsg: 'request:fail timeout' }), 3000)
            }
          }
        }
        if (!row || row.key !== q.routeActionId) return setImmediate(() => r.success({ code: 520, intentUnknown: true }))
        return reply(row)
      }
      const id = d.nextNode?.nodeId
      if (r.url.endsWith('/advanced/action') && !injected.has(id)) {
        if (fault === '断网') {
          injected.add(id)
          return setImmediate(() => r.fail({ errMsg: 'request:fail ERR_INTERNET_DISCONNECTED' }))
        }
        if (fault === '超时') {
          injected.add(id)
          return send({ ...r, success: () => setTimeout(() => r.fail({ errMsg: 'request:fail timeout' }), 3000) })
        }
      }
      return send(r)
    }
    if (dice && !previous) await w.opening()
    else if (!dice && !previous) {
      p.loadData(true)
      await w.until(() => d.storyIntro.show || d.chapterFull, '普通主题入场')
      if (d.storyIntro.show) p.startStoryIntro()
    } else await w.enter()
    if (!dice) p.refreshThemeBackpack = own.refreshThemeBackpack
  }
  t.after(() => { w.page._passClose?.(); w.close(); global.getCurrentPages = pages })
  await visit()
  for (const [i, id] of ids.entries()) {
    const p = w.page, d = p.data
    await sleep(200)
    if (p._chapterTrailNext) {
      p.onStoryDone()
      await w.until(() => d.chapterGate.show, '章末')
      p.continueChapterGate()
    }
    await w.until(() => {
      if (d.routeFly.show && d.routeFly.card?.leg) p.onRouteFlyGo()
      return d.order === 'read' && !d.chapterGate.show && !d.routeFly.show
    }, '进正文')
    await w.until(() => !d.chEnter && !d.quiz.veil, '章门撤下')
    await sleep(220)
    assert.equal(d.dice.look, style)
    if (dice && i) assert.equal(w.run.stat.sta, stamina, '换站或重进改变了体力')
    if (dice && w.run.zero.includes('sta')) {
      await p.openThemeBackpack()
      await p.onThemeBagAction({ detail: { operation: 'HEAL' } })
      await w.tap('run-ball')
      await w.until(() => w.scene === 'story' && !w.run.zero.includes('sta'), '恢复')
    }
    if (w.run?.canRoll === 'mid') await roll(w, 'mid')
    await w.at(i + 1)
    assert.deepEqual(d.nodes.filter(n => n.done).map(n => n.puzzleScore), Array(i).fill(5))
    if (dice) assert.deepEqual(w.run.items, state().items)
    const before = w.run?.stat.sta
    assert.equal(Number(d.nextNode.nodeId), id)
    const press = () => p[tap]({ type: 'tap', currentTarget: { dataset: { ch: d.chapter.id, nodeid: id } } })
    if (dice && fault === '交卷中断') w.stage.c.setData({ modern: d.modern })
    press()
    if (fault === '连点') { press(); injected.add(id) }
    await w.until(() => w.ph === 'play' || w.kit.told?.node === String(id) && w.kit.kit.writable, id + ' 开题')
    if (fault === '交卷中断') {
      const send = w.app.sendRequest
      let judged = 0
      w.app.sendRequest = r => r.url.endsWith('/advanced/action')
        ? send({ ...r, success() { judged++ } }) : send(r)
      const kid = w.shell._kid()
      assert.equal(kid, w.shell.selectComponent('#choice'))
      assert.equal(kid.tag.at['bind:answer'], 'onAnswer')
      await w.until(() => kid.can() && !w.shell._moving(), '选择题可点')
      kid.onPick({ currentTarget: { dataset: { i: KINDS.choice.right.index } } })
      assert.equal(w.shell.data.q.modern, true)
      await w.until(() => w.shell.data.go === '确认', '确认可点')
      assert.equal(judged, 0)
      w.shell.onGo()
      w.shell.onGo()
      await w.until(() => judged, '已判未回')
      assert.equal(writes.length, 0)
      await visit(w)
      await w.until(() => w.page.data.order === 'read' && w.paras().length, '重进')
      if (!dice) {
        await sleep(350)
        w.page[tap]({ type: 'tap', currentTarget: { dataset: { ch: w.page.data.chapter.id, nodeid: id } } })
        await w.until(() => w.ph === 'read' || done.has(1), '普通主题接回已判结果')
        await w.go()
      }
      await w.until(() => w.page.data.nodes[0].done, '中断补交')
      assert.equal(judged, 1)
      assert.equal(w.srv.sessions[id].state.choice.attempts, 1)
      assert.equal(writes.length, 1)
      assert.equal(w.page.data.nextNode.nodeId, ids[1])
      return
    }
    const k = kinds[i]
    const answer = w.answer
    if (fault === '连点') w.answer = a => {
      if (w.kit.told) {
        const option = require('../m7-q/told.js').options(w).find(row => row.index === a.index)
        option.tap()
        option.tap()
      } else {
        const shell = w.shell
        shell.onAnswer({ detail: { answer: a } })
        shell.onAnswer({ detail: { answer: a } })
      }
    }
    const retry = setInterval(() => {
      if (w.shell?.data.st?.off && !w.game.data.acting) w.shell.onRetry()
      if (k === 'story' && w.kit.told?.pick === 0 && !w.game.data.acting) w.answer(KINDS.story.wrong)
    }, 120)
    try {
      if (k === 'story') await w.give(k, false)
      await w.give(k, true)
      await w.go()
      if (fault.startsWith('到站')) {
        await w.until(() => injected.has(id), '确实拦截到站')
        await sleep(650)
        if (fault === '到站超时') {
          await visit(w)
          await w.until(() => w.page.data.nodes[0]?.done, '丢回执后重进')
        } else {
          if (!dice) {
            await w.until(() => d.sheet.show && !d.sheetOut, '普通主题到站重试面板')
            assert.equal(d.sheet.node.nodeId, id)
            const xml = require('node:fs').readFileSync(X + '/pages/play/index.wxml', 'utf8')
            p[xml.match(/bindtap="(onSheetGoTap)">{{mode==2/)[1]]()
          } else if (!done.has(1)) press()
          await w.until(() => d.nodes[0].done, '重试原站')
        }
        assert.equal(writes.length, 1)
        assert.equal(w.srv.sessions[id].state.choice.attempts, 1)
        assert.equal(w.page.data.nodes[0].puzzleScore, 5)
        assert.equal(w.page.data.nextNode.nodeId, ids[1])
        if (dice) {
          await w.until(() => w.run?.tally.act === 1, '恢复到站记录')
          assert.equal(w.run.stat.sta, before - 1)
          assert.equal(w.run.items.length, 1)
        }
        return
      }
      await w.until(() => done.has(i + 1) && d.nodes[i].done, id + ' 到站')
    } finally { clearInterval(retry); if (fault === '连点') w.answer = answer }
    assert.deepEqual([...ledger.keys()], ids.slice(0, i + 1))
    assert.equal(writes.length, i + 1)
    assert.equal(d.nodes.filter(n => n.done).length, i + 1)
    assert.deepEqual(xp, Array(i + 1).fill('+7 探索值'))
    assert.equal(writes[i][0], id)
    assert.ok(writes[i][1])
    assert.equal(new Set(writes.map(r => r[1])).size, i + 1)
    assert.equal(d.nodes[i].puzzleScore, 5)
    const session = w.srv.sessions[id]
    assert.equal(session.done[k], true)
    assert.equal(Object.keys(session.keys).length, k === 'story' ? 2 : 1)
    if (dice) {
      await w.until(() => w.run.tally.act === i + 1, '同步体力')
      assert.equal(w.run.stat.sta, before - Number(i < ids.length - 1))
      stamina = w.run.stat.sta
      assert.deepEqual(w.run.stat, state().stat)
      assert.deepEqual(w.run.items, state().items)
      assert.deepEqual(w.run.items.map(item => item.stop), ids.slice(0, i + 1)
        .map((_, j) => j + 1).filter(n => kinds[n - 1] !== 'story'))
    } else {
      assert.ok(!d.dice.on && !w.run)
      await p.openThemeBackpack()
      await w.until(() => d.themeBackpackOpen && !p._themeLoading, '确认背包')
      assert.deepEqual(d.themeBag.items.map(x => [x.id, x.quantity]), items().map(x => [x.id, 1]))
      p.closeThemeBackpack()
    }
    if (fault === '重进' && i < ids.length - 1) {
      await visit(w)
      injected.add(id)
    }
  }

  const p = w.page, d = p.data
  await sleep(450)
  if (dice) {
    await roll(w, 'end')
    if (w.scene === 'ending') await w.tap('story-ending')
  } else if (!d.chapter.ending) p.onStoryDone()
  await w.until(() => d.chapter.ending && d.chapterParas.some(x => x.text === '测试终点'), '原结局')
  await sleep(350)
  p.onStoryDone()
  if (dice) {
    await w.until(() => w.scene === 'ending', '纪念')
    await w.tap('story-ending')
  } else {
    await w.until(() => d.previewEnding?.show || d.pass?.on, '结局后')
    if (d.previewEnding?.show) p.continueLifeEnding()
  }
  const book = () => w.until(() => dice
    ? w.scene === 'passport' && w.stage.c.data.d['run-passport']?.trips?.[0].stops.length === ids.length
    : w.page.data.pass?.on && w.page.data.pass.data.road?.ok && w.page.data.pass.data.ticket, '护照')
  await book()
  const nav = []
  global.getCurrentPages = () => [{ route: 'subpackageMember/signup/index' }, { route: 'pages/play/index' }]
  wx.navigateBack = wx.redirectTo = wx.reLaunch = o => { nav.push(o.delta || o.url); o.success?.({}) }
  if (dice) w.stage.c.onDone({ currentTarget: { dataset: { part: 'run-passport' } }, detail: {} })
  else p.onPass({ type: 'done' })
  await w.until(() => nav.length, '回票夹')
  assert.deepEqual(nav, [1])
  await visit(w)
  await book()
  if (fault === '重进') injected.add(ids.at(-1))
  assert.deepEqual([...injected], ids)
  assert.ok(!w.log.some(l => /^view (ending|duel|open|points)/.test(l)))
  assert.equal(writes.length, ids.length)
  assert.deepEqual(ops, dice ? ['start', 'points', 'roll', 'heal', 'roll'] : [])
  assert.equal(xp.length, ids.length)
  if (dice) {
    assert.deepEqual(w.run.items, state().items)
    assert.equal(w.run.stat.sta, stamina)
    w.stage.c.onAct({ detail: { type: 'record' } })
    await w.until(() => w.page.data.pSheet === 'recap', '回顾')
  } else {
    w.page.onPass({ type: 'act', detail: { type: 'route' } })
    await w.until(() => w.page.data.showFinish, '路线')
    assert.equal(w.page.data.finishPuzzleScore, 5 * ids.length)
    t.diagnostic('普通回顾读到的本局探索值 ' + w.page.data.finishScore + '，本次各站回执合计 ' + xp.length * 7)
    w.page.openFinishJournal()
    await w.until(() => w.page.data.showJournal, '故事回看')
  }
  assert.deepEqual(w.page.data.nodes.filter(n => n.done).map(n => n.puzzleScore), Array(ids.length).fill(5))
}

module.exports = (fault, style) => {
  for (const dice of [false, true]) {
    test(style + (dice ? ' 掷骰 ' : ' 普通 ') + fault, t => journey(t, dice, fault, style))
  }
}
