'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')

// 只模拟传输和服务端投影。玩家数据的唯一来源是本轮发出的主题、模板请求。
module.exports = function register({
  play, playkitXml, mount, fire, fabu, app, topicXml, partial, requests, castXml, voiceXml, cases,
  author, fields, roundTrip, games, opening, checkFields, game, playXml, kindOf,
}) {
  function compose(t, dice) {
    const mark = dice ? '掷' : '普'
    const rows = games.map((id, i) => {
      const [, key, inputs, , edit] = cases.find(c => c[0] === id)
      const p = author(t, key, mark + id)
      fields(p, inputs)
      edit?.(p)
      return roundTrip(t, p, 501 + i)
    })
    const p = mount(t, fabu)
    p._bootstrapNewLocalDraft({ newDraft: 1 })
    Object.assign(p.data.formData, {
      name: mark + '合成主题', productType: 1, imgUrl: 'media-asset:31',
      look: { style: 'PAPER', palette: 'WHITE' }, chapters: [],
      themeRuntimeConfig: JSON.stringify({ schemaVersion: 1, items: [{ id: 'giftA', name: mark + '物件', kind: 'ITEM', image: 'https://example.invalid/k6.png' }] }),
    })
    const tap = (s, scope) => fire(p, topicXml, s, 'tap', {}, scope)
    const input = (s, value, scope) => fire(p, topicXml, s, 'input', { value, cursor: value.length }, scope)
    const add = kind => tap('catchtap="onStoryAdd"', { item: { kind } })
    const more = kind => { add('more'); tap('catchtap="onStoryMorePick"', { item: { kind } }) }
    const ch = () => p.data.formData.chapters.at(-1)
    const last = type => ch().blocks.findLast(b => b.type === type)
    wx.createInnerAudioContext = () => ({ duration: 8, onCanplay(f) { f() }, onError() {}, stop() {}, destroy() {} })
    let asset = 40
    app.chooseImage = done => done(['media-asset:' + (++asset)])
    for (const [i, group] of [rows.slice(0, 7), rows.slice(7)].entries()) {
      tap('aria-label="添加章节"')
      const tag = mark + (i + 1)
      input('bindinput="onStoryChapterNameInput"', tag + '章')
      input('data-cap="open"', tag + '开')
      input('data-cap="end"', tag + '尾')
      tap('bindtap="pickStoryCover"')
      tap('aria-label="章节设置"', p.data)
      input('bindinput="onChapterRewardInput"', tag + '奖')
      app.chooseDocument = done => done([{ url: 'media-asset:' + (95 + i), filename: tag + '.mp3' }])
      tap('bindtap="uploadChapterAudio"')
      fire(p, topicXml, 'accessibility-label="本章角色"', 'change', { value: true })
      tap('bindtap="addChapterCast"')
      fire(p, castXml, 'class="cast-name"', 'input', { value: tag + '人' })
      wx.chooseMedia = o => o.success({ tempFiles: [{ tempFilePath: 'synthetic.jpg', size: 42 }] })
      p._startCastUpload = (kind, path, options, cb) => cb({ ok: true, data: { assetId: 81 + i } })
      fire(p, castXml, 'bindtap="pickCastAvatar"')
      fire(p, castXml, 'aria-label="完成编辑角色"')
      tap('accessibility-label="完成章节设置"')
      add('text')
      input('bindinput="onStoryTextInput"', tag + '段', { block: last('text'), blockIndex: 0 })
      if (!i) {
        add('more')
        fire(p, topicXml, 'wx:if="{{storyPickupItems[0] && pickupParagraph}}"', 'change', { value: 0 })
      }
      more('divider')
      add('audio')
      app.chooseDocument = done => done([{ url: 'media-asset:' + (91 + i), filename: tag + '.mp3' }])
      tap('catchtap="uploadStoryAudio"', { block: last('audio') })
      for (const n of [1, 2, 3, 4, 9]) {
        if (n === 9) more('grid9')
        else {
          add('gallery')
          tap('catchtap="onStoryGalleryLayout"', { item: { n } })
        }
        const block = last('gallery')
        for (let cellIndex = 0; cellIndex < n; cellIndex++) tap('aria-label="选图"', { block, cellIndex })
        input('bindinput="onStoryGalleryCaptionInput"', tag + '图' + n, { block })
      }
      more('album')
      input('bindinput="onAlbumTitleInput"', tag + '册', { block: last('dream') })
      input('bindinput="onStoryDreamLineInput"', tag + '注', { block: last('dream'), imgIndex: 0 })
      add('line')
      tap('catchtap="onStorySpeakerPick"', { item: p.data.storySpeakers[i] })
      input('bindinput="onStoryLineInput"', tag + '说', { block: last('line') })
      add('branch')
      input('bindinput="onStoryBranchQuestion"', tag + '岔')
      for (const optIndex of [0, 1]) input('bindinput="onStoryBranchOptionText"', tag + '路' + optIndex, { optIndex })
      tap('catchtap="onStoryBranchTo"', { optIndex: 1, item: { value: 'end' } })
      tap('catchtap="closeStorySheet"')
      for (const row of group) {
        add('node')
        while (requests.length) {
          const r = requests.shift()
          assert.match(r.url, /\/api\/template\/(my-)?list$/)
          r.success({ code: 200, data: { rows: r.url.endsWith('/my-list') ? structuredClone(rows) : [], total: rows.length } })
        }
        const item = p.data.tempList.find(x => x.id === row.id)
        assert.ok(item, row.title)
        tap('data-source="mine"', { item })
        tap('bindtap="confirmTemp"')
        assert.equal(ch().nodes.at(-1)?.templateId, row.id)
      }
      tap('accessibility-label="完成故事流编辑"')
    }
    if (dice) fire(p, partial('topic-detail-sheet'), 'bind:change="onDiceRunChange"', 'change', { value: {
      enabled: true, startNeed: 11, midNeed: 16, endNeed: 22, afterStop: 1,
      win: ['掷成甲', '掷成乙'], lose: ['掷憾丙', '掷憾丁'],
    } })
    return { p, rows }
  }

  function publish(p) {
    const take = endpoint => {
      const r = requests.shift()
      assert.equal(r?.url, '/api/topic/' + endpoint, JSON.stringify(p.data.resultSheet))
      return r
    }
    wx.showLoading = wx.hideLoading = () => {}
    p._doSubmit()
    const create = take('v2/create')
    const { chapters, ...topic } = JSON.parse(create.data)
    assert.equal(topic.saveDraft, 1)
    create.success({ code: 200, data: { topicId: 71, reviewState: 'DRAFT' } })
    const detail = {
      ...topic, topic: { ...topic, id: 71, status: 0, configVersion: 1 }, isDraft: true, editScope: 'FULL',
      chapters: chapters.map(({ nodes, ...c }, i) => ({
        ...c, id: i + 1, topicId: 71,
        blocks: c.blocks.map(({ nodeIndex, ...b }) => b.type === 'node'
          ? { ...b, nodeId: 901 + 100 * i + nodeIndex } : b),
        cmsTopicNodeList: nodes.map((n, j) => ({ ...n, id: 901 + 100 * i + j, chapterId: i + 1, topicId: 71 })),
      })),
    }
    take('author-saved-detail').success({ code: 200, data: structuredClone(detail) })
    take('publish-check').success({ code: 200, data: [] })
    const submit = take('publish-draft')
    assert.equal(String(submit.data.id), '71')
    submit.success({ code: 200, data: { topicId: 71, published: true } })
    detail.isDraft = false
    detail.topic.status = 1
    take('author-saved-detail').success({ code: 200, data: structuredClone(detail) })
    assert.equal(p.data.resultSheet.kind, 'success', JSON.stringify(p.data.resultSheet))
    return detail
  }

  function active(row) {
    const cfg = JSON.parse(row.advancedConfigJson)
    const keys = Object.keys(cfg).filter(k => cfg[k]?.enabled === true)
    assert.equal(keys.length, 1, row.title)
    return { key: keys[0], cfg }
  }

  // 假定媒体解析成功的分支。只按保存的素材号换成保留域名，不请求图片或声音。
  const media = id => 'https://example.invalid/media/' + id
  const resolve = value => JSON.parse(JSON.stringify(value, (_, v) =>
    typeof v === 'string' && /^media-asset:\d+$/.test(v) ? media(v.slice(12)) : v))

  function nodesReply(saved, rows, index, at) {
    const t = saved.topic
    const chapters = saved.chapters.slice(0, index + 1).map((c, sortId) => {
      const { id, name, description, imgArr, blocks, rewardText, atmospherePreset, audioUrl } = c
      return { chapterId: id, sortId, name, description, imgArr, blocks, rewardText, atmospherePreset, audioUrl }
    })
    const nodes = saved.chapters.flatMap((c, i) => c.cmsTopicNodeList.map((n, sortId) => {
      const tpl = rows.find(r => r.id === n.templateId)
      const { key, cfg } = active(tpl)
      return { nodeId: n.id, chapterId: c.id, name: n.name, sortId, done: at == null ? i < index : n.id < at, address: n.address,
        validationMethod: tpl.validationMethod, gameTitle: tpl.title, hasTemplate: true,
        advancedConfigJson: JSON.stringify({ present: cfg.present, [key]: { enabled: true } }) }
    }))
    const currentNodeId = nodes.find(n => !n.done).nodeId
    const data = { mode: 1, topicId: t.id, topicName: t.name, productType: t.productType,
      registered: true, playable: true, chapters, nodes, look: JSON.parse(t.look),
      routeState: { routeMode: t.routeMode, status: 'ACTIVE', sessionId: 's1', version: 1, currentNodeId,
        recommendedNodeId: currentNodeId, nodeStates: Object.fromEntries(nodes.map(n => [n.nodeId,
          n.done ? 'COMPLETED' : n.nodeId === currentNodeId ? 'PLAYABLE' : 'DISCOVERED_LOCKED'])), thoughts: [] } }
    if (JSON.parse(t.journeyRules || '{}').diceRun?.enabled) data.diceRun = { enabled: true, v: 1 }
    return resolve(data)
  }

  // 以发布后主题上的绑定号查模板。开局回包只放题面，沿 advanced-game 的真实事件到玩家页。
  async function sessions(t, saved, rows) {
    const links = saved.chapters.flatMap(c => c.cmsTopicNodeList)
    const mark = saved.topic.name[0]
    assert.equal(links.length, games.length)
    for (const [i, target] of links.entries()) {
      const reply = nodesReply(saved, rows, target.chapterId - 1, target.id)
      const wire = reply.nodes.find(n => n.nodeId === reply.routeState.currentNodeId)
      assert.equal(wire.gameTitle, mark + games[i])
      const player = mount(t, play)
      const node = player.normNode(wire, i, 1)
      const g = mount(t, game)
      player.selectComponent = s => s === '#advancedGame' ? g : null
      player.startGame(node)
      assert.equal(player.data.advancedPlay.node?.nodeId, wire.nodeId)
      g.triggerEvent = (type, data) => fire(player, playXml, 'id="advancedGame"', type, data)
      g.setData({ show: true, node: player.data.advancedPlay.node, topicId: saved.topic.id, activityId: 17 })
      g.start()
      const r = requests.shift()
      assert.equal(r?.url, '/api/play/advanced/start', g.data.error)
      const cmd = typeof r.data === 'string' ? JSON.parse(r.data) : r.data
      const link = links.find(n => n.id === Number(cmd.nodeId))
      assert.ok(link, Object.keys(cmd).join(','))
      const { key, cfg } = active(rows.find(row => row.id === link.templateId))
      const state = { nodeId: link.id, sessionId: i + 1, version: 1, status: 'RUNNING',
        config: {}, playKit: { [key]: opening(key, cfg[key]) } }
      r.success({ code: 200, data: structuredClone(state) })
      await new Promise(resolve => setImmediate(resolve))
      const kit = player.data.playKit.kit
      const id = games[i]
      checkFields(kit, cases.find(c => c[0] === id)[3], id)
      if (i < 7) assert.equal(kindOf(kit, 'paper'), id)
      else assert.ok(playkitXml.includes("kit.type === '" + kit.type + "'"))
    }
  }

  function endings(saved) {
    const rules = JSON.parse(saved.topic.journeyRules).diceRun
    const fake = require('../../pages/publishkit/components/run-try/fake')
    const model = require('../../pages/playrun/components/story-ending/model')
    for (const ok of [true, false]) {
      const g = fake.create({ rules, die: () => ok ? 20 : 9 })
      fake.jump(g, 'end')
      let run = fake.act(g, 'roll', { at: 'end' })
      if (!run.end.final) run = fake.act(g, 'accept', { at: 'end' })
      assert.equal(run.ending.version, ok ? 'whole' : 'regret')
      assert.deepEqual(model.fromRun(run).lines, ok ? ['掷成甲', '掷成乙'] : ['掷憾丙', '掷憾丁'])
    }
  }

  async function read(t, saved, rows, index) {
    const reply = nodesReply(saved, rows, index)
    const { open, H } = require('../playrun/story-page/kit')
    const castXml = require('node:fs').readFileSync(require.resolve('../../pages/play/cast-play.wxml'), 'utf8')
    const profiles = []
    if (!reply.diceRun) reply.routeState.sessionId = '701'
    const w = await open({ topic: saved.topic.id, dice: !!reply.diceRun, rolls: [15], serve(r) {
      if (r.url === '/api/play/nodes') r.success({ code: 200, data: structuredClone(reply) })
      else if (r.url === '/api/topic/info-to-user') r.success({ code: 200, data: { castConfig: resolve(JSON.parse(saved.castConfig)) } })
      else if (r.url === '/api/play/run/profile') {
        const profile = typeof r.data === 'string' ? JSON.parse(r.data) : r.data
        profiles.push(profile)
        r.success({ code: 200, data: { playerProfile: profile } })
      } else return false
      return true
    } })
    const eyes = []
    w.page.createIntersectionObserver = () => ({
      relativeTo() { return this }, relativeToViewport() { return this }, disconnect() {},
      observe(selector, fn) { if (selector === '.chfull__para') eyes.push(fn) },
    })
    try {
      const page = w.page
      assert.deepEqual(wx.getStorageInfoSync().keys, [])
      if (reply.diceRun) await require('../playrun/story-page/page-helpers').opening(w)
      else if (index) await w.enter()
      else {
        page.loadData(true)
        await w.until(() => page.data.storyIntro.show && page.data.cast.on, '出发页与角色')
        fire(page, playXml, 'bindtap="startStoryIntro"')
        await w.until(() => page.data.cast.start.show, '取个名字')
        assert.equal(page.data.order, 'brief')
        assert.equal(page.data.cast.start.step, 'name')
        const name = '合成旅人'
        fire(page, castXml, 'bindinput="onCastName"', 'input', { value: name })
        assert.equal(page.data.cast.start.name, name)
        fire(page, castXml, 'bindtap="submitCastStart"')
        await w.until(() => page.data.cast.bill.show, '人物表')
        assert.deepEqual(profiles.map(p => [String(p.runId), p.name]), [[reply.routeState.sessionId, name]])
        assert.equal(page.data.cast.bill.player.name, name)
        fire(page, castXml, 'bind:close="closeCastBill"', 'close')
      }
      await w.until(() => !page.data.cast.start.show && !page.data.cast.bill.show &&
        page.data.chapterFull && page.data.chapterParas.length, '正文')
      H.readToEnd(page)
      const d = page.data
      const tag = (reply.diceRun ? '掷' : '普') + (index + 1)
      const a = d.chapterParas
      const W = require('../playrun/pet/lib/wxml')
      const mod = {}
      const src = require('node:fs').readFileSync(require.resolve('../../utils/wxs/img.wxs'), 'utf8')
      new Function('module', 'getRegExp', src)(mod, RegExp)
      const scope = { ...d, plim: H.wxmlModel().plim, img: mod.exports }
      const current = playXml.slice(playXml.indexOf('<block wx:for="{{plim.head(chapterParas'), playXml.indexOf('<!-- 2026-11-24', playXml.indexOf('plim.head(chapterParas')))
      const tree = W.expand(W.parse(current), scope)
      const text = tree.map(W.text).join('')
      for (const field of ['开', '段', '岔', '路0', '路1']) assert.ok(text.includes(tag + field), tag + field)
      assert.ok(!text.includes(tag + '尾'))
      const labels = []
      W.walk(tree, n => { if (n.at?.['data-cap']) labels.push(n.at['data-cap']) })
      assert.deepEqual(labels.filter(s => s.includes('图')), [1, 2, 3, 4].map(n => tag + '图' + n))
      assert.ok(!d.storyCue?.show)
      for (const eye of eyes) a.forEach(b => eye({ id: 'chapter-block-' + b.i, intersectionRatio: 1 }))
      const line = page._castDialogueLog.find(x => x.chapterId === String(d.chapter.id))
      assert.equal(line?.text, tag + '说')
      assert.equal(line.speakerName, tag + '人')
      page.openCastCardById({ currentTarget: { dataset: { id: line.castId } } })
      assert.equal(d.cast.card.face.url, media(81 + index))
      assert.equal(d.cast.card.name, tag + '人')
      page.closeCastCard()
      assert.equal(d.chapter.cover, media(41 + 21 * index))
      assert.equal(d.chapterCards[index].reward, tag + '奖')
      assert.equal(d.chapterCards[index].audioUrl, media(95 + index))
      assert.deepEqual(a.slice(3, 5).map(b => b.kind), ['divider', 'audio'])
      assert.equal(a[4].url, media(91 + index))
      if (!index) {
        const pickup = reply.chapters[0].blocks.find(b => b.type === 'storyPickup')
        assert.equal(pickup.item.name, tag[0] + '物件')
        assert.equal(page._moments.marks[0].id, pickup.item.id)
        assert.notEqual(d.storyCue?.kind, 'find')
        if (d.storyCue?.show) {
          assert.equal(d.storyCue.kind, 'notice')
          assert.equal(d.storyCue.text, line.text)
        }
      }
      assert.equal(d.dice.on, !!reply.diceRun)
      assert.equal(a.find(b => b.kind === 'dream').title, tag + '册')
      assert.equal(a.find(b => b.kind === 'dream').images[0].line, tag + '注')
      assert.deepEqual(a.at(-1).opts.map(o => o.t), [tag + '路0', tag + '路1'])
      assert.equal(d.chapter.name, tag + '章')
      assert.deepEqual(a.slice(0, 2).map(b => b.text), [tag + '开', tag + '段'])
      assert.deepEqual(a.filter(b => b.altText).map(b => b.altText), [1, 2, 3, 4, 9].map(n => tag + '图' + n))
      assert.equal(a.at(-1).q, tag + '岔')
      const pictures = a.filter(b => b.kind === 'image').map(b => b.url).concat(a.find(b => b.kind === 'grid').urls)
      assert.deepEqual(pictures, Array.from({ length: 19 }, (_, k) => media(42 + 21 * index + k)))
      if (index) {
        const prior = d.chapterPrior[0].items
        assert.equal(prior.at(-1).text, tag[0] + '1尾')
        const loop = playXml.slice(playXml.indexOf('<block wx:for="{{chapterPrior}}"'), playXml.indexOf('<view id="diceLead"'))
        const tree = W.expand(W.parse(loop), scope)
        const caps = []
        W.walk(tree, n => { if (n.at?.['data-cap']) caps.push(n.at['data-cap']) })
        assert.deepEqual(caps, [1, 2, 3, 4].map(n => tag[0] + '1图' + n))
      }
    } finally { w.close() }
  }

  for (const dice of [false, true]) test('K6 故事流保存发布到玩家 ' + (dice ? '掷骰' : '普通'), async t => {
    const { p, rows } = compose(t, dice)
    const saved = publish(p)
    await sessions(t, saved, rows)
    if (dice) endings(saved)
    const cast = require('../../utils/cast-config')
    const first = cast.normalizeCast(JSON.parse(saved.castConfig)).cast[0]
    assert.equal(first.avatarUrl, 'media-asset:81')
    assert.equal(cast.face(first).url, '')
    assert.equal(cast.face(first).initial, first.name[0])
    const globals = Object.fromEntries(['wx', 'Page', 'Component', 'getApp', 'getCurrentPages', 'Behavior'].map(k => [k, global[k]]))
    try {
      for (const index of [0, 1]) await read(t, saved, rows, index)
    } finally { Object.assign(global, globals) }
  })

  require('./creator-roundtrip-k7')({ compose, publish, nodesReply, resolve, active, opening, games,
    mount, fabu, fire, requests, castXml, topicXml, playXml, game, kindOf, app, checkFields, cases, partial })
}
