'use strict'
// 在快钟里记录页面与题壳的每次切换，交给浏览器按同一时间轴回放。
const fs = require('node:fs')
const { start, sleep } = require('../q-stuck/kit')
const { scroll, shield } = require('./route')
const { HERE } = require('../story-in/kit')
const { tree, PLAY, load } = require('../story-page/film-draw')
const layout = load(PLAY)
Object.assign(layout.tpl, load(require.resolve('../../../pages/play/dice-card.wxml')).tpl)
const stop = layout.using['story-stop']
delete layout.using['story-stop'] // 当前站透传默认插槽
const tap = fs.readFileSync(PLAY.replace(/index$/, 'dice-card.wxml'), 'utf8').match(/class="dc-go dc-action"[^>]*catchtap="(\w+)"/)[1]

async function capture(look, kind, mode, station) {
  const reduced = mode === 'still', stuck = mode === 'stuck'
  const logs = []
  const w = await start({ cut: true, kinds: [kind], placed: true,
    look: { style: look.toUpperCase(), palette: 'DEFAULT' }, lookClass: 'look--' + look + ' look-dice',
    wx(api) {
      api.getLogManager = () => ({ info(tag, line) { if (tag === '[quiz-return]') logs.push(JSON.parse(line)) } })
      api.getLocation = o => o.success({ ...HERE, accuracy: 5 })
      api.getSetting = o => o.success({ authSetting: { 'scope.userLocation': true } })
    },
    body(d) {
      d.nodes.forEach(n => Object.assign(n, HERE))
      if (station) d.chapters.forEach(c => c.blocks.unshift(...Array.from({ length: 6 }, (_, i) => ({
        type: 'text', key: 'long' + i, content: '测试正文'
      }))))
    }
  })
  try {
    await w.opening()
    await w.door()
    const p = w.page, d = p.data, stage = w.stage.c
    if (station) {
      for (let i = 1; i < station; i++) { await w.stop(kind); await w.door() }
      if (p._chapterTrailNext) { p.onStoryDone(); await sleep(100); await w.door() }
      await w.until(() => d.nextNode?.nodeId === 9000 + station && d.dice.seat?.see && !d.chEnter && w.scene === 'story', '到站')
      await sleep(160)
      w.box.swipe((station === 2 ? 266 : w.box.most() - 260) - w.box.top)
    }
    d.reducedMotion = reduced
    stage.setData({ modern: d.modern, reduced })
    const frames = [], startAt = Date.now()
    let last
    function record() {
      const c = w.shell?.data, id = d.nextNode.nodeId
      const key = [d.chapterParas.map(x => x.kind), d.dice.seat?.see, d.dice.leads?.[d.chapter.id]?.covered,
        d.dice.cards[id]?.goMap, d.paraLimit, d.playKit.show, d.playKit.quiz, d.quiz.veil, d.quiz.fold, d.quiz.lo, scroll(d),
        d.dice.veil, d.dice.quiet, d.dice.hush, c?.on, c?.kind, c?.entering, c?.thin, c?.leaving, c?.go, c?.phase, w.box.top].join('|')
      if (key === last) return
      last = key
      frames.push([Date.now() - startAt, JSON.parse(JSON.stringify(d)), c && JSON.parse(JSON.stringify(c)), w.box.top])
    }
    const watch = obj => {
      const set = obj.setData
      obj.setData = (patch, cb) => { set.call(obj, patch, cb); record() }
    }
    const { component } = require('../story-page/mount')
    component.before = (name, c) => { if (name === 'q-shell') watch(c) }
    const book = require('../mem/book').createBook()
    book.into(wx)
    require('../mem/nodes').watch(book)
    const writes = [], startTop = w.box.top
    if (station) {
      const { node } = await new Promise(ok => p._quizRects([], ok))
      const move = node.scrollTo
      node.scrollTo = o => {
        if (!scroll(d)) return
        writes.push([Date.now() - startAt, d.quiz.veil, o.top])
        if (stuck) return
        move(o)
        record()
        // 微信解锁后一拍又归零，第一次写成功也不能直接揭幕。
        if (writes.length === 1) setTimeout(() => { w.box.put(0, 'unlock'); record() }, 30)
      }
    }
    if (mode === 'timeout') {
      // 题壳初挂时总控还查不到组件。
      const find = stage.selectComponent
      const until = Date.now() + 680
      stage.selectComponent = s => s === '#q-shell' && Date.now() < until ? null : find.call(stage, s)
    }
    watch(p)
    record()
    p[tap]({ type: 'tap', currentTarget: { dataset: { ch: d.chapter.id, nodeid: d.nextNode.nodeId } } })
    await w.until(() => w.ph === 'play' && p._quizNow?.up, '进题')
    await sleep(140)
    record()
    if (station) {
      if (!scroll(d) || !shield(d)) throw Error('进题应保留滚动并挡住手势')
      w.box.put(0, 'locked')
      record()
    }
    if (mode === 'timeout') p._quizRects = () => {}
    const back = Date.now() - startAt
    w.shell.onClose()
    await w.until(() => !p._quizNow && w.scene === 'story', '退题')
    await sleep(110)
    record()
    // 已完成的纯文字站用真实折行组件。把它也当插槽会凭空占去一屏。
    const done = new Map()
    for (const data of Object.values(d.dice.cards).filter(m => m?.done)) {
      const c = component(stop, { show: true, data, reduced: true })
      c.up()
      if (c.data.compact) done.set('echo-' + data.id, tree(stop, c.data, () => null))
      c.gone()
    }
    function story(nodes) {
      for (const row of nodes) {
        const line = done.get(row[2]?.id)
        if (line) {
          row[2].class += ' wxc s-pages-playrun-components-story-stop-index'
          row[3] = line
        } else if (row[3]) story(row[3])
      }
      return nodes
    }
    const shell = load(layout.using['run-stage']).using['q-shell']
    return { back, reduced, stuck: stuck || mode === 'timeout', station, logs, chapter: d.chapter.id, startTop, writes, frames: frames.map(([ms, page, q, top]) => [ms, story(tree(PLAY, page, () => null)),
      q ? tree(shell, q, () => null) : [], top]) }
  } finally { w.close() }
}

capture(process.argv[2], process.argv[3], process.argv[4], Number(process.argv[5])).then(v => process.send(v))
