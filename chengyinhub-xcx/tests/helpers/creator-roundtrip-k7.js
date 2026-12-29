'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')

// 线性主题，模拟允许 FULL 编辑的隔离版本。保留旧局站号，不把客户端回包当作编辑稿。
module.exports = function register({ compose, publish, nodesReply, resolve, active, opening, games,
  mount, fabu, fire, requests, castXml, topicXml, playXml, game, kindOf, app, checkFields, cases, partial }) {
  function edit(t, before, rows, task) {
    const p = mount(t, fabu)
    p.setData({ editingTopicId: String(before.topic.id) })
    assert.equal(p.applyEditingTopic(structuredClone(before)), true)
    const tap = (s, scope = p.data) => fire(p, topicXml, s, 'tap', {}, scope)
    const ch = () => p.data.formData.chapters[0]
    const blocks = () => ch().blocks
    const node = i => blocks().filter(b => b.type === 'node')[i]
    const gear = () => tap('aria-label="章节设置"')
    const save = () => tap('accessibility-label="完成章节设置"')
    if (task === '关掷骰') {
      fire(p, partial('topic-detail-sheet'), 'bind:change="onDiceRunChange"', 'change', { value: { enabled: false } })
    } else if (task === '减章') {
      tap('catchtap="showEditChapter"', { chapterIndex: 1 })
      wx.showModal = opts => opts.success({ confirm: true })
      tap('aria-label="删除章节"')
      assert.equal(p.data.formData.chapters.length, 1)
    } else {
      tap('class="slopes-chapter-hd"', { chapterIndex: 0 })
      if (task === '改写') {
        const block = blocks().find(b => b.type === 'text')
        fire(p, topicXml, 'bindinput="onStoryTextInput"', 'input', { value: '合成新段', cursor: 4 }, { block, blockIndex: blocks().indexOf(block) })
        gear()
        tap('bindtap="editCastMember"', { item: p.data.chapterCast[0] })
        fire(p, castXml, 'class="cast-name"', 'input', { value: '合成新名' })
        p._startCastUpload = (kind, path, options, cb) => cb({ ok: true, data: { assetId: 188 } })
        fire(p, castXml, 'bindtap="pickCastAvatar"')
        fire(p, castXml, 'aria-label="完成编辑角色"')
        save()
      } else if (task === '删已过站') {
        tap('catchtap="removeStoryNode"', { block: node(0) })
      } else if (task === '换序') {
        const block = node(1)
        const from = blocks().indexOf(block)
        wx.createSelectorQuery = () => ({
          selectAll() { return this }, select() { return this }, boundingClientRect() { return this }, scrollOffset() { return this },
          exec(fn) { fn([blocks().map((b, i) => ({ top: i * 60, height: 60 })), { top: 0, bottom: 640 }, { scrollTop: 0 }]) },
        })
        fire(p, topicXml, 'bindlongpress="onStoryDragArm"', 'longpress', { y: from * 60 }, { block, blockIndex: from })
        p.onStoryDragDrop({ key: block.key, from, to: from - 1 })
      } else if (task === '换模板') {
        tap('bindtap="editStoryNode"', { block: node(1) })
        fire(p, topicXml, 'bind:press="showTemp"', 'press')
        while (requests.length) {
          const r = requests.shift()
          assert.match(r.url, /\/api\/template\/(my-)?list$/)
          r.success({ code: 200, data: { rows: r.url.endsWith('/my-list') ? structuredClone(rows) : [], total: rows.length } })
        }
        const item = p.data.tempList.find(x => x.id === rows[0].id)
        assert.ok(item)
        tap('data-source="mine"', { item })
        tap('bindtap="confirmTemp"')
        if (p.data.popChapterNodes) tap('bindtap="confirmNode"')
      } else if (task === '关音频') {
        gear()
        tap('aria-label="移除章节音频"')
        save()
      }
      tap('accessibility-label="完成故事流编辑"')
    }
    p._doSubmit()
    const r = requests.shift()
    assert.equal(r?.url, '/api/topic/v2/update', JSON.stringify(p.data.resultSheet))
    const { chapters, ...topic } = JSON.parse(r.data)
    assert.equal(String(topic.id), String(before.topic.id))
    assert.notEqual(topic.saveDraft, 1)
    r.success({ code: 200, data: { topicId: before.topic.id, published: true } })
    assert.equal(p.data.resultSheet.kind, 'success')
    return { ...topic, isDraft: false, editScope: 'FULL',
      topic: { ...topic, id: before.topic.id, status: 1, configVersion: before.topic.configVersion + 1 },
      chapters: chapters.map(({ nodes, ...c }) => ({ ...c, topicId: before.topic.id,
        blocks: c.blocks.map(({ nodeIndex, ...b }) => b.type === 'node' ? { ...b, nodeId: nodes[nodeIndex].id } : b),
        cmsTopicNodeList: nodes.map(n => ({ ...n, chapterId: c.id, topicId: before.topic.id }))
      })) }
  }

  const cmd = r => typeof r.data === 'string' ? JSON.parse(r.data) : r.data
  // 仅模拟有个人冻结快照的局。新玩家第一次读当时发布稿，以后始终按该玩家局回读。
  async function visit(t, current, rows, user, answer, viaDetail = false) {
    if (!user.snapshot) user.snapshot = structuredClone(current)
    const saved = user.snapshot
    assert.equal(saved.topic.id, current.topic.id)
    const globals = Object.fromEntries(['wx', 'Page', 'Component', 'getApp', 'getCurrentPages', 'Behavior'].map(k => [k, global[k]]))
    const { open, H } = require('../playrun/story-page/kit')
    const { readFileSync } = require('node:fs')
    const profileXml = readFileSync(require.resolve('../../pages/play/cast-play.wxml'), 'utf8')
    const dice = !!JSON.parse(saved.topic.journeyRules || '{}').diceRun?.enabled
    const topic = saved.topic.id
    const wire = () => {
      const data = nodesReply(saved, rows, 0)
      const route = data.routeState
      if (dice && !user.sessionId) delete route.sessionId
      else if (dice) route.sessionId = user.sessionId
      else route.sessionId = '701'
      route.version = user.done.length + 1
      route.playerProfile = user.profile
      for (const node of data.nodes) node.done = user.done.includes(node.nodeId)
      const next = data.nodes.find(n => !n.done).nodeId
      route.currentNodeId = route.recommendedNodeId = next
      for (const n of data.nodes) route.nodeStates[n.nodeId] = n.done ? 'COMPLETED' : n.nodeId === next ? 'PLAYABLE' : 'DISCOVERED_LOCKED'
      return data
    }
    const w = await open({ topic, dice, user: user.user, store: structuredClone(user.store), rolls: dice && !user.done.length ? [15] : null, serve(r) {
      let data
      if (r.url === '/api/play/nodes') data = wire()
      else if (r.url === '/api/play/check/run/state') {
        // 合同桩用站序生成虚拟编号。按本局发布稿的站序换回真实提交的站章键。
        const reply = w.call(r.method, r.url, r.data)
        assert.equal(reply.code, 200)
        data = reply.data
        const ordered = saved.chapters.flatMap(c => c.cmsTopicNodeList)
        const road = ordered[data.road.now - 1]
        if (road) Object.assign(data.road, { nodeId: String(road.id), chapterId: String(road.chapterId)})
        for (const a of data.answers) a.nodeId = String(ordered[a.stop - 1].id)
      }
      else if (r.url === '/api/topic/info-to-user') data = { castConfig: resolve(JSON.parse(current.castConfig)) }
      else if (r.url === '/api/play/run/profile') {
        assert.equal(user.profile, null)
        user.profile = cmd(r)
        data = { playerProfile: user.profile }
      } else if (r.url === '/api/play/run/branch') {
        const { blockKey, optionIndex } = cmd(r)
        assert.equal(cmd(r).runId, dice ? user.sessionId : '701')
        assert.ok(!Object.hasOwn(user.choices, blockKey))
        user.choices[blockKey] = optionIndex
        data = { optionIndex }
      } else return false
      r.success({ code: 200, data: structuredClone(data)})
      return true
    }})
    const page = w.page, d = page.data
    w.app.getUserID = () => user.member
    page._playOwner = String(user.member)
    page._boundPlayOwner = () => page._playOwner
    page._runSessionScope = () => ({ memberId: String(user.member), topicId: String(topic), activityId: '',
      routeSessionId: String(page._routeState?.sessionId || page._serverRunKey || '')})
    page.createSelectorQuery = wx.createSelectorQuery
    assert.deepEqual(w.kept(), user.store)
    const send = app.sendRequest
    const starts = []
    // 续题查询与点卡开局都按原局同一站号读，只有判定正确的 action 才记进度。
    app.sendRequest = r => {
      if (r.url !== '/api/play/advanced/start') return send(r)
      const id = Number(cmd(r).nodeId)
      const link = saved.chapters[0].cmsTopicNodeList.find(n => n.id === id)
      const { key, cfg } = active(rows.find(row => row.id === link.templateId))
      const state = { nodeId: id, sessionId: user.member * 10000 + id, version: 1, status: 'RUNNING', config: {}, playKit: { [key]: opening(key, cfg[key]) } }
      starts.push(state)
      r.success({ code: 200, data: structuredClone(state)})
    }
    const g = mount(t, game)
    g.setData({ topicId: topic, activityId: 0 })
    const select = page.selectComponent
    page.selectComponent = s => s === '#advancedGame' ? g : select(s)
    const eyes = []
    page.createIntersectionObserver = () => ({
      relativeTo() { return this }, relativeToViewport() { return this }, disconnect() {},
      observe(selector, fn) { if (selector === '.chfull__para') eyes.push(fn) },
    })
    try {
      if (viaDetail) {
        // 模拟先打开详情时 pages/topic/index/index.js 的同账号缓存写入，只取接口回包。
        const info = await new Promise(success => w.app.sendRequest({ url: '/api/topic/info-to-user', method: 'POST', data: { id: topic }, success }))
        require('../../utils/cast-config').remember(topic, info.data.castConfig)
      }
      if (dice && !user.done.length) await require('../playrun/story-page/page-helpers').opening(w)
      else if (user.done.length) await w.enter()
      else {
        page.loadData(true)
        await w.until(() => d.storyIntro.show && d.cast.on, '出发页')
        fire(page, playXml, 'bindtap="startStoryIntro"')
        await w.until(() => d.cast.start.show, '起名')
        fire(page, profileXml, 'bindinput="onCastName"', 'input', { value: '合成旅人'})
        fire(page, profileXml, 'bindtap="submitCastStart"')
        await w.until(() => d.cast.bill.show, '人物表')
        fire(page, profileXml, 'bind:close="closeCastBill"', 'close')
      }
      await w.until(() => d.chapterFull && d.chapterParas.length && !d.cast.start.show && !d.cast.bill.show, '正文')
      await w.until(() => d.order === 'read' && !d.chapterGate.show, '进入可读正文')
      H.readToEnd(page)
      assert.equal(d.dice.on, dice)
      if (dice) {
        assert.ok(w.run.sessionId)
        if (user.sessionId) assert.equal(w.run.sessionId, user.sessionId)
        user.sessionId = w.run.sessionId
        assert.deepEqual(w.run.answers.map(a => Number(a.nodeId)), user.done)
      }
      const W = require('../playrun/pet/lib/wxml')
      const mod = {}
      new Function('module', 'getRegExp', readFileSync(require.resolve('../../utils/wxs/img.wxs'), 'utf8'))(mod, RegExp)
      const scope = { ...d, plim: H.wxmlModel().plim, img: mod.exports }
      const at = playXml.indexOf('<block wx:for="{{plim.head(chapterParas')
      const currentXml = playXml.slice(at, playXml.indexOf('<!-- 2026-11-24', at))
      const rendered = W.expand(W.parse(currentXml), scope).map(W.text).join('')
      const first = saved.chapters[0]
      const paragraph = first.blocks.find(b => b.type === 'text').content
      assert.ok(rendered.includes(paragraph), paragraph)
      assert.equal(d.chapterCards[0].audioUrl || '', resolve(first.audioUrl))
      const branch = d.chapterParas.find(b => b.opts?.length)
      if (user.done.length) assert.equal(branch, undefined, '已选岔路不再重选')
      if (branch) {
        assert.ok(!user.done.length)
        assert.equal(String(page._routeState?.sessionId || page._serverRunKey), dice ? user.sessionId : '701')
        fire(page, playXml, 'catchtap="pickCastChoice"', 'tap', {}, { item: branch, o: branch.opts[0]})
        await w.until(() => d.chapterParas.some(b => b.text === saved.topic.name[0]+'1路0'), '岔路')
        H.readToEnd(page)
      }
      assert.deepEqual(Object.values(user.choices), [0])
      assert.equal(w.log.filter(s => s.endsWith('/run/branch')).length, user.done.length ? 0 : 1)
      for (const eye of eyes) d.chapterParas.forEach(b => eye({ id: 'chapter-block-'+b.i, intersectionRatio: 1 }))
      const line = page._castDialogueLog[0]
      page.openCastCardById({ currentTarget: { dataset: { id: line.castId }}})
      const author = JSON.parse((viaDetail ? current : saved).castConfig).cast[0]
      assert.equal(line.speakerName, JSON.parse(saved.castConfig).cast[0].name)
      assert.equal(line.castId, author.id)
      assert.equal(page._castDialogueLog.length, 1)
      assert.equal(d.cast.card.name, author.name)
      assert.equal(d.cast.card.face.url, resolve(author.avatarUrl))
      const role = profileXml.match(/<text class="ccard__name".*?<\/text>/)[0]
      assert.equal(W.expand(W.parse(role), scope).map(W.text).join(''), author.name)
      const sid = dice ? user.sessionId : '701'
      assert.equal(page._castDlgKey, 'cast-dlg:' + user.member + ':' + topic + ':' + sid)
      assert.equal(page._castLocalKey, 'cast-run:' + user.member + ':' + sid)
      page.closeCastCard()
      const next = d.nextNode
      const links = saved.chapters[0].cmsTopicNodeList
      const link = links[user.done.length]
      const { cfg } = active(rows.find(row => row.id === link.templateId))
      assert.equal(next.nodeId, link.id)
      assert.equal(d.chapter.id, link.chapterId)
      assert.deepEqual(d.nodes.map(n => n.nodeId), saved.chapters.flatMap(c => c.cmsTopicNodeList.map(n => n.id)))
      assert.deepEqual(d.nodes.filter(n => n.done).map(n => n.nodeId), user.done)
      assert.deepEqual(d.chapterParas.filter(x => x.kind === 'game').map(x => x.nodeId), [link.id])
      const card = d.dice.cards[next.nodeId]
      assert.ok(card && card.name && card.name === link.name && !card.done && card.id === link.id && card.ch === link.chapterId)
      const cardXml = readFileSync(require.resolve('../../pages/play/dice-card.wxml'), 'utf8')
      const title = cardXml.match(/<text class="dc-title"[^>]*>.*?<\/text>/)[0]
      assert.ok(W.expand(W.parse(title), { m: card }).map(W.text).join('').includes(link.name))
      if (!d.advancedPlay.show) fire(page, cardXml, 'catchtap="onSeatGo"', 'tap', {}, { m: card })
      await w.until(() => d.advancedPlay.node, '打开站卡的玩法')
      assert.equal(d.advancedPlay.node.nodeId, link.id)
      g.triggerEvent = (type, data) => fire(page, playXml, 'id="advancedGame"', type, data)
      g.setData({ show: true, node: d.advancedPlay.node })
      g.start()
      await w.until(() => d.playKit.kit?.type, '开题')
      const state = starts[0]
      assert.ok(state && starts.every(s => s.nodeId === link.id && s.sessionId === state.sessionId))
      const kind = games[link.templateId - 501]
      assert.equal(kindOf(d.playKit.kit, 'paper'), kind)
      checkFields(d.playKit.kit, cases.find(c => c[0] === kind)[3], kind)
      if (answer) {
        const plan = H.answerPlan(cfg)
        page.onPlayKitAction({ detail: { type: plan.type, ...plan.right } })
        await w.until(() => requests.length, '作答')
        const action = requests.shift()
        assert.equal(action.url, '/api/play/advanced/action')
        const input = cmd(action)
        assert.equal(input.sessionId, state.sessionId)
        assert.equal(H.fakeServerJudge({ gameplay: cfg }, input.action, input.payload), true)
        assert.ok(!user.done.includes(link.id))
        user.done.push(link.id)
        if (dice) {
          const ack = w.call('GET', '/dev/stop', { topicId: topic, stop: user.done.length, kind, payload: JSON.stringify(input.payload)})
          assert.equal(ack.code, 200)
          assert.equal(ack.data.answers.length, user.done.length)
        }
        action.success({ code: 200, data: { ...state, version: 2, status: 'PASSED', readyForBase: true }})
        await w.until(() => !g.data.acting && g.data.state?.version === 2, '判定回执')
        assert.ok(!g.data.unknown)
      }
      await new Promise(resolve => setImmediate(resolve))
    } finally {
      try {
        w.hide()
        page.onUnload()
        user.store = structuredClone(w.kept())
      } finally {
        app.sendRequest = send
        w.close()
        Object.assign(global, globals)
      }
    }
  }

  for (const dice of [false, true]) test('K7 旧档重进 ' + (dice ? '掷骰' : '普通'), async t => {
    const originalWx = global.wx
    global.wx = { ...originalWx }
    t.after(() => { global.wx = originalWx })
    const { p, rows } = compose(t, dice)
    const frozen = publish(p)
    const mark = dice ? '掷' : '普'
    const account = n => ({ user: 'k7-' + mark + n, member: (dice ? 40 : 30) + n, done: [], store: {}, profile: null, choices: {}})
    const player = account(1)
    let latest = frozen
    await visit(t, latest, rows, player, true)
    assert.deepEqual(player.done, [901])
    const tasks = ['改写', '删已过站', '换序', '换模板', '关音频', '减章']
    for (const [i, task] of tasks.entries()) {
      latest = edit(t, latest, rows, task)
      const c = latest.chapters[0]
      const links = c.cmsTopicNodeList
      const expected = i === 0 ? [901, 902, 903] : i === 1 ? [902, 903] : [903, 902]
      assert.deepEqual(links.map(n => n.id), [...expected, 904, 905, 906, 907])
      assert.deepEqual(c.blocks.filter(b => b.type === 'node').map(b => b.nodeId), links.map(n => n.id))
      assert.equal(links.find(n => n.id === 902).templateId, i < 3 ? 502 : 501)
      assert.equal(c.blocks.find(b => b.type === 'text').content, '合成新段')
      const actor = JSON.parse(latest.castConfig).cast[0]
      assert.equal(actor.name, '合成新名')
      assert.equal(actor.avatarUrl, 'media-asset:188')
      assert.equal(actor.id, JSON.parse(frozen.castConfig).cast[0].id)
      assert.equal(c.audioUrl, i < 4 ? 'media-asset:95' : '')
      assert.equal(latest.chapters.length, i < 5 ? 2 : 1)
      await visit(t, latest, rows, player, task === '减章')
    }
    assert.deepEqual(player.done, [901, 902])
    await visit(t, latest, rows, player, false)
    const fresh = account(2)
    await visit(t, latest, rows, fresh, true)
    await visit(t, latest, rows, fresh, false)
    assert.deepEqual(fresh.done, [903])
    if (dice) {
      latest = edit(t, latest, rows, '关掷骰')
      assert.ok(!JSON.parse(latest.topic.journeyRules || '{}').diceRun?.enabled)
      await visit(t, latest, rows, player, false)
      await visit(t, latest, rows, account(3), false)
    }
    await visit(t, latest, rows, player, false, true)
    assert.deepEqual(player.done, [901, 902])
  })
}
