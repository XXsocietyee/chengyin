'use strict'
const assert = require('node:assert/strict')
const { open, sleep } = require('../story-page/kit')
const copy = o => JSON.parse(JSON.stringify(o))

// 在旧代码中打开同一份进度，把它写过的本机缓存原封带入新版。
async function upgrade(root, count) {
  const done = new Set(Array.from({ length: count }, (_, i) => i + 1))
  const opts = { dice: false, topic: 9, user: 'p6-' + count, done, body(d) {
    delete d.look
    delete d.routeState.version
  } }
  const w = await open(opts)
  let before, store, old
  try {
    let config
    global.Page = p => { config = p }
    for (const f of Object.keys(require.cache)) if (f.startsWith(root + '/')) delete require.cache[f]
    require(root + '/pages/play/index.js')
    old = w.H.makePage(config, { topicId: 9 })
    old.openFinish = config.openFinish
    old.loadData(true)
    await w.until(() => old.data.total === 8 && !old.data.loading, 'master局')
    if (old.data.storyIntro.show) old.startStoryIntro()
    if (count < 8) {
      await w.until(() => old.data.chapterGate.show || old.data.chapterFull && old.data.chapterParas.length, 'master章节')
      if (old.data.chapterGate.show) old.continueChapterGate()
      await w.until(() => !old.data.chapterGate.show && old.data.chapterFull && old.data.chapterParas.length, 'master正文')
    }
    await sleep(700)
    before = copy(old.data)
    assert.equal(before.doneCount, count)
    store = w.kept()
  } finally {
    if (old) old._playDisposed = true
    w.close()
  }
  const now = await open({ ...opts, store })
  try {
    await now.enter()
    await now.until(() => !now.page.data.loading && now.page.data.total === 8, '分支重入')
    await sleep(700)
    const d = copy(now.page.data)
    assert.ok(!before.chapterGate.show && !d.chapterGate.show, '两侧均已进入正文或结局')
    assert.equal(d.doneCount, before.doneCount)
    assert.equal(d.allDone, before.allDone)
    assert.equal(d.nextNode?.nodeId, before.nextNode?.nodeId)
    assert.equal(d.dice.on, false)
    if (count === 8) {
      assert.ok(d.pass.on)
      assert.equal(d.pass.data.trips[0].stops.length, count)
    }
    return ['old-' + count, 'pages/play/index', d, {}, before]
  } finally { now.close() }
}

exports.frames = async root => {
  const frames = []
  for (const n of [0, 2, 8]) frames.push(await upgrade(root, n))
  return frames
}

// 画已完成旧局重进的盖章跨页，限定在无 WebGL 的平页路径。
exports.passport = async (page, data) => {
  const { bundle } = require('../../../scripts/dice-shot/bundle')
  const model = require('../../../pages/playrun/components/run-passport/model')
  const faces = model.faces(data.trips).filter(f => f && ['up', 'down'].includes(f.kind))
  assert.deepEqual(faces.map(f => f.kind), ['up', 'down'])
  for (const [name, file] of Object.entries({ Paper: 'page', Seal: 'stamp', Kit: 'kit', Tone: 'skins/passport' })) {
    await page.addScriptTag({ content: bundle(require.resolve('../../../subpackagePass/run-passport/' + file), name) })
  }
  await page.evaluate(async faces => {
    const t = faces[0].trip
    const seal = document.createElement('canvas')
    seal.width = seal.height = 300
    await Seal.draw(seal, { stop: t.to || t.from, date: t.date, route: t.route, ink: Tone.text, seed: Kit.seedOf(t.serial) }, async () => {})
    const w = Math.floor(innerWidth * .92), h = Math.round(w / 1.63)
    const c = document.createElement('canvas')
    c.width = 2 * w
    c.height = 4 * h
    c.style.width = w + 'px'
    const x = c.getContext('2d')
    x.scale(2, 2)
    for (const f of faces) {
      x.save()
      Paper.paint(x, { w, h }, f, seal, [])
      x.restore()
      x.translate(0, h)
    }
    const book = document.createElement('div')
    book.style.cssText = 'position:fixed;inset:0;display:grid;place-items:center;background:black;z-index:9999'
    book.append(c)
    document.body.append(book)
  }, faces)
}
