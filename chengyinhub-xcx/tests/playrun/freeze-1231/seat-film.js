'use strict'
// 在快钟里记录页面与题壳的每次切换，交给浏览器按同一时间轴回放。
const fs = require('node:fs')
const { start, sleep } = require('../q-stuck/kit')
const { HERE } = require('../story-in/kit')
const { tree, PLAY, load } = require('../story-page/film-draw')
const layout = load(PLAY)
Object.assign(layout.tpl, load(require.resolve('../../../pages/play/dice-card.wxml')).tpl)
delete layout.using['story-stop'] // 透传默认插槽
const tap = fs.readFileSync(PLAY.replace(/index$/, 'dice-card.wxml'), 'utf8').match(/class="dc-go dc-action"[^>]*catchtap="(\w+)"/)[1]

async function capture(look, kind, reduced) {
  const w = await start({ cut: true, kinds: [kind], placed: true,
    look: { style: look.toUpperCase(), palette: 'DEFAULT' }, lookClass: 'look--' + look + ' look-dice',
    wx(api) {
      api.getLocation = o => o.success({ ...HERE, accuracy: 5 })
      api.getSetting = o => o.success({ authSetting: { 'scope.userLocation': true } })
    },
    body(d) { d.nodes.forEach(n => Object.assign(n, HERE)) }
  })
  try {
    await w.opening()
    await w.door()
    const p = w.page, d = p.data, stage = w.stage.c
    d.reducedMotion = reduced
    stage.setData({ modern: d.modern, reduced })
    const frames = [], startAt = Date.now()
    let last
    function record() {
      const c = w.shell?.data, id = d.nextNode.nodeId
      const key = [d.chapterParas.map(x => x.kind), d.dice.seat?.see, d.dice.leads?.[d.chapter.id]?.covered,
        d.dice.cards[id]?.goMap, d.paraLimit, d.playKit.show, d.playKit.quiz, d.quiz.veil, d.quiz.fold, d.quiz.lo,
        d.dice.veil, d.dice.quiet, d.dice.hush, c?.on, c?.entering, c?.thin, c?.leaving, c?.go, c?.phase, w.box.top].join('|')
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
    watch(p)
    record()
    p[tap]({ type: 'tap', currentTarget: { dataset: { ch: d.chapter.id, nodeid: d.nextNode.nodeId } } })
    await w.until(() => w.ph === 'play' && p._quizNow?.up, '进题')
    await sleep(140)
    record()
    const back = Date.now() - startAt
    w.shell.onClose()
    await w.until(() => !p._quizNow && w.scene === 'story', '退题')
    await sleep(110)
    record()
    const shell = load(layout.using['run-stage']).using['q-shell']
    return { back, reduced, frames: frames.map(([ms, page, q, top]) => [ms, tree(PLAY, page, () => null),
      q ? tree(shell, q, () => null) : [], top]) }
  } finally { w.close() }
}

capture(process.argv[2], process.argv[3], process.argv[4] === 'still').then(v => process.send(v))
