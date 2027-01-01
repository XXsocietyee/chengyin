'use strict'
// 独立进程使用故事页夹具的快钟。Chrome 的时钟和 CPU 降速只用于渲染。
const fs = require('node:fs')
const { component } = require('../story-page/mount')
const { open, sleep } = require('../story-page/kit')
async function resume() {
  let sessionId
  const w = await open({ rolls: [15], look: { style: 'CYBER', palette: 'DEFAULT' }, body(d) {
    d.routeState.sessionId = sessionId
    for (const ch of d.chapters) ch.blocks[0].content = ch.blocks[0].content.repeat(80)
  } })
  const first = w.call('POST', '/api/play/check/run/start', { topicId: 1, pet: 'peng' })
  sessionId = first.data.sessionId
  w.call('POST', '/api/play/check/run/points', { topicId: 1, ...first.data.suggest })
  for (const stop of [1, 2, 3, 4, 5]) {
    w.call('GET', '/dev/stop', { topicId: 1, stop, kind: 'image' })
    w.done.add(stop)
  }
  const ask = url => new Promise(success => w.app.sendRequest({ url, method: 'GET', data: { topicId: 1, pet: 'peng', sessionId }, success }))
  const record = { owner: '1', topicId: '1', at: Date.now(), epoch: '0', generation: '0', sessionId,
    nodes: ask('/api/play/nodes'), state: ask('/api/play/check/run/state') }
  await require('../../../subpackagePass/enter/ahead').prepare('CYBER', record, () => true, () => {}, () => {})
  const note = { look: 'CYBER', short: true, pic: '', go: { x: 1, y: 2, w: 3, h: 4 } }
  require('../../../subpackagePass/enter/run').give(note)
  Object.assign(w.app.globalData, { recordSoon: record, enter: { ...note, since: Date.now() } })
  const p = w.page, set = p.setData, d = p.data
  d.sky = false
  if (process.argv[2] === 'motion') d.reducedMotion = false
  const events = [], patches = [], frames = {}
  let readyBytes
  p.setData = (patch, cb) => {
    const bytes = Buffer.byteLength(JSON.stringify(patch))
    if (!frames.fade) patches.push([Object.keys(patch).join(','), bytes])
    if (patch['enterIn.ms'] || patch['dice.ready'] || patch.enterIn?.on === false) events.push([Object.keys(patch)[0], Date.now()])
    set(patch, cb)
    if (patch['enterIn.ms']) frames.fade = structuredClone(d)
    if (patch['dice.ready']) { frames.ready = structuredClone(d); readyBytes = bytes }
    if (patch.enterIn?.on === false) frames.over = structuredClone(d)
  }
  p._enterStart()
  await w.enter()
  await w.until(() => frames.over && w.scene === 'story' && !d.dice.lock, '交接')
  await sleep(100)
  frames.story = structuredClone(d)
  return { w, patches, frames, events, readyBytes }
}

// film-draw 默认只绘 390 宽，把页面 import 的站卡模板和组件的默认 slot 接回原位。
function render(width, frames, stage, page) {
  const file = require.resolve('../story-page/film-draw'), m = {}
  const src = fs.readFileSync(file, 'utf8').replace('v * 390 / 750', 'v * ' + width + ' / 750')
    .replace("if (n.tag === 'block' || n.tag === 'slot')", "if (n.tag === 'slot') { out.push(...(d.slotNodes || [])); return } if (n.tag === 'block')")
    .replace('tree(base, c.data,', "tree(base, n.kids.length ? {...c.data, slotNodes:build(n.kids,d,L,kid,key+'/')} : c.data,")
    .replace("c && n.kids.length ? build(n.kids, d, L, kid, key + '/').concat(inner) : inner", 'inner')
  new Function('module', 'require', '__dirname', src)(m, require('node:module').createRequire(file), require('node:path').dirname(file))
  const { tree, load, PLAY, BASE, style } = m.exports, L = load(PLAY)
  Object.assign(L.tpl, load(require.resolve('../../../pages/play/dice-card.wxml')).tpl)
  const bases = [L.using['run-stage'], L.using['story-die'], L.using['story-stop'], load(L.using['run-stage']).using['run-pet']]
  const draw = (d, final) => {
    const tags = []
    const rows = tree(PLAY, d, (n, scope) => {
      tags.push(n.tag)
      if (n.tag === 'run-stage' && final) return stage
      if (!['story-stop', 'story-die'].includes(n.tag)) return null
      const data = n.tag === 'story-stop' ? scope.m : d.dice.mid?.d
      const c = component(L.using[n.tag], { data, show: true, look: d.dice.look, pal: d.dice.pal, reduced: d.reducedMotion })
      c.createIntersectionObserver = page.createIntersectionObserver
      c.up()
      c.gone()
      return c
    })
    return { rows, tags }
  }
  return { first: draw(frames.fade, false), ready: draw(frames.ready, false), last: draw(frames.story, true), css: BASE + style(bases) }
}
resume().then(({ w, patches, events, frames, readyBytes }) => {
  try {
    const views = {}
    for (const width of [366, 320, 430]) views[width] = render(width, frames, w.stage.c, w.page)
    process.send({ views, patches, events, readyBytes, kids: Object.keys(w.stage.c.data.d) })
  } finally { w.close() }
})
