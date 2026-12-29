'use strict'
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs')
const H = require('../../helpers/route-playthrough-page.js')
const { component, sleep } = require('../story-page/mount.js')
const { createBook } = require('./book.js'), { give } = require('./nodes.js')
const memory = require('../../../pages/playkit/utils/play-memory.js')
const { createSheets } = require('../../../pages/playrun/components/run-pet/sheets.js')
const file = require.resolve('../../../pages/playrun/components/run-pet/index.js').slice(0, -3)
const tap = fs.readFileSync(file + '.wxml', 'utf8').match(/class="rp__body"[^>]*bindtap="(\w+)"/)[1]
const until = async fn => {
  const end = Date.now() + 2500
  while (!fn()) { assert.ok(Date.now() < end, '等不到画面变化'); await sleep(15) }
}

async function setup(t, quiz = false) {
  const old = { setInterval, clearInterval }
  H.installGlobals()
  const book = createBook()
  book.into(wx)
  wx.getDeviceInfo = () => ({ platform: 'android', memorySize: 8192 })
  wx.getWindowInfo = () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 3, safeArea: { bottom: 800 }, screenHeight: 844 })
  wx.nextTick = f => setImmediate(f)
  let warn
  wx.onMemoryWarning = f => { warn = f }
  assert.ok(memory.install(wx))
  const page = H.loadPageConfig(), dice = { on: true, calm: false, scene: quiz ? 'quiz' : 'story' }
  const pool = require('../../../pages/playrun/components/run-pet/pool.js')
  const ahead = require('../../../pages/playrun/components/q-image/engine/ahead.js')
  const pet = component(file, { show: true, storyCard: true, pet: 'peng', look: 'paper', mode: quiz ? 'quiz' : 'corner' })
  const shell = { selectComponent: s => s === '.qs__pet' && pet }
  const stage = { selectComponent: s => quiz ? s === '#q-shell' && shell : s === '#pet' && pet }
  Object.assign(page.data, { dice, carol: false, chapterPrior: [], storyIntro: null })
  Object.assign(page, { route: 'pages/play/index', _diceStage: stage, _diceSet: patch => Object.assign(dice, patch),
    _quizQuit: require('../../../pages/playrun/story/quiz.js').methods({})._quizQuit,
    _quizNow: quiz ? { key: 'pending' } : null })
  global.getCurrentPages = () => [page]
  give(pet, file, book)
  pet.up()
  if (quiz) await pet.enter({ from: 'bottom' })
  t.after(() => { pet.gone(); pool.forget(); ahead.stop(); memory._reset(wx); Object.assign(global, old) })
  await until(() => pet._last && pet._cv && pet._f?.st.name)
  return { book, pool, ahead, page, pet, dice, warn: level => warn({ level }) }
}

test('普通告警只清不用的贴图和预取，不清另一个持有者或在场的宠物', async t => {
  const { pool, ahead, dice, pet, warn, book } = await setup(t)
  const sheets = () => createSheets({ take: pool.take, store: { get: async p => p }, resolve: (_, n) => n, still: 'still.webp' })
  const a = sheets(), b = sheets()
  a.keep(['a.webp', 'b.webp'])
  a.still()
  ahead.want(['one.jpg', 'two.jpg'])
  await until(() => a.ready('a.webp') && a.ready('b.webp') && a.still())
  const first = a.get('a.webp'), last = a.get('b.webp'), stand = a.still()
  b.keep(['a.webp'])
  b.still()
  await until(() => b.ready('a.webp') && b.still())
  a.clear()
  warn(5)
  assert.equal(last.src, '')
  assert.equal(first.src, 'a.webp')
  assert.equal(stand.src, 'still.webp')
  assert.deepEqual(book.list().filter(x => /\.jpg$/.test(x.size)), [])
  b.clear()
  warn(10)
  assert.equal(first.src, '')
  assert.equal(stand.src, '')
  warn(undefined)
  assert.equal(pet._core.paused, false)
  assert.equal(dice.calm, false)
})

for (const quiz of [false, true]) test((quiz ? '题内' : '角落') + '宠物严重告警停在原画面，下一次点击能动，不清进度', async t => {
  const { dice, pet, warn, page } = await setup(t, quiz)
  const cv = pet._cv, frame = pet._last, open = page._quizNow
  warn(15)
  await until(() => pet._core.paused)
  assert.ok(dice.calm)
  assert.equal(pet._raf, 0)
  assert.equal(pet._nap, null)
  assert.equal(pet._cv, cv)
  assert.ok(cv.width > 1 && cv.height > 1)
  assert.equal(pet._last, frame)
  assert.equal(page._quizNow, open)
  pet[tap]()
  assert.equal(pet._core.paused, false)
  assert.ok(pet._raf)
})

test('告警不打断宠物正在等待的动作，不卸当前题已经接手的照片', async t => {
  const { pet, warn, ahead } = await setup(t, true)
  ahead.want(['held.jpg', 'next.jpg'])
  const job = ahead.take('held.jpg')
  const moving = pet.enter({ from: 'bottom' })
  assert.ok(pet._core.pending)
  warn(15)
  assert.equal(pet._core.paused, false)
  const im = await job
  assert.equal(im.src, 'held.jpg')
  im.src = ''
  await until(() => !pet._core.pending)
  await moving
  await until(() => pet._core.paused)
})

test('回看时不卸视口里的前章图，远图照常卸，旧主题不追加动作', () => {
  const far = [], images = ['near', 'far'].map(id => ({ kind: 'image', pic: { id }, url: id }))
  const p = { _picAll: [{ _id: 'near', _near: true }], data: { chapterPrior: [{ items: images }] }, _imgFar: o => far.push(o.u) }
  memory.relieve(p, 15, true)
  assert.deepEqual(far, ['far'])
  p.data.carol = true
  p._airRest = p._quizQuit = () => assert.fail('不应调用')
  memory.relieve(p, 15, true)
  assert.deepEqual(far, ['far', 'near', 'far'])
})
