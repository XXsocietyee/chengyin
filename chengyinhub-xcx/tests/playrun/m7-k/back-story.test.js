'use strict'
// L5-452：宠物模式里点「回到故事」，滚到这一站；玩完从收尾那颗回来的，画布收掉后开题。没到的不开
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const X = path.join(__dirname, '../../..'), { create } = require(path.join(X, 'pages/play/utils/dice-pet.js'))
const sleep = (ms) => new Promise((f) => setTimeout(f, ms))

function rig(node, more) {
  const went = [], scrolled = [], canvas = { data: { on: true } }
  const d = { dice: { page: {}, pet: 'peng', look: 'paper' }, nextNode: { nodeId: 9001 }, nodes: [{ nodeId: 9001, hasTemplate: true, ...node }], flowCompass: { state: 'far' }, walkPill: {}, chapter: {}, chapterParas: [], ...more }
  const q = { select: () => q, fields: () => q, exec: (f) => f([{ scrollTop: 0, scrollHeight: 2000, height: 700, node: { scrollTo: (o) => scrolled.push(o.top) } }]) }
  const page = { data: d, setData() {}, goStop: (id) => went.push(id), createSelectorQuery: () => q, _diceStage: { tell() {}, selectComponent: (s) => (s === '#run-pet-mode' ? canvas : null) } }
  const pet = create(page, (p) => Object.assign(d.dice, p), new Promise(() => {}))
  pet.run({ sessionId: 's', road: { now: 3 }, deeds: [], zero: [], leg: { stop: 3 } }); pet.view({ scene: 'story' })
  return { pet, page, went, scrolled, canvas }
}
test('到了、玩完回来：先滚到底，画布收掉才开题', async () => {
  const r = rig({ arrived: true }); r.pet.page('pet-done', { go: 3, quiz: true }); assert.deepEqual(r.scrolled, [1300]); assert.deepEqual(r.went, [])
  await sleep(420); assert.deepEqual(r.went, [], '画布还在'); r.canvas.data.on = false; await sleep(150); assert.deepEqual(r.went, [9001]); r.pet.free()
})
test('人在范围里、还没点「我到了」：只滚到这一站的卡片，不开题、不记到站', async () => {
  const r = rig({}, { flowCompass: { state: 'here' } }); r.canvas.data.on = false; r.pet.page('pet-done', { go: 3, quiz: true }); await sleep(450)
  assert.deepEqual([r.scrolled, r.went], [[1300], []]); r.pet.free()
})
test('WebView 底部回故事不挪读点，玩完要开题才去站卡', () => {
  const r = rig({ arrived: true }, { sky: false })
  r.pet.page('pet-done', { go: 3 })
  assert.deepEqual(r.scrolled, [])
  r.pet.page('pet-done', { go: 3, quiz: true })
  assert.deepEqual(r.scrolled, [1300])
  r.pet.free()
})
test('Skyline 列表锁着时直接叫滚会归零、翻回第一章：滚到这一站走 _storyTo', () => {
  const r = rig({ arrived: true }, { sky: true }), went = []; r.page._storyTo = (node, o) => went.push(o.top); r.pet.page('pet-done', { go: 3 }); assert.deepEqual([went, r.scrolled], [[1300], []]); r.pet.free()
})
test('没到、做过（换了站）、归零、顶栏回来的：都不开', async () => {
  const cases = [rig({}), rig({ arrived: true }), rig({ arrived: true }), rig({ arrived: true })]; cases.forEach((r) => { r.canvas.data.on = false })
  cases[0].pet.page('pet-done', { go: 3, quiz: true }); cases[1].pet.page('pet-done', { go: 2, quiz: true })
  cases[2].pet.run({ sessionId: 's', road: { now: 3 }, deeds: [], zero: ['hp'], leg: { stop: 3 } }); cases[2].pet.page('pet-done', { go: 3, quiz: true }); cases[3].pet.page('pet-done', {})
  await sleep(450); cases.forEach((r) => { assert.deepEqual(r.went, []); r.pet.free() })
})

test('L5-053 本章没有下一站：头上的纸拿掉', async () => {
  const d = { dice: { page: {}, pet: 'peng', look: 'paper' }, nextNode: { nodeId: 1 }, nodes: [], flowCompass: { state: 'far' }, walkPill: {}, chapter: {}, chapterGate: {} }, carried = []
  const actor = { data: {}, carry: (v) => carried.push(v), enter() {}, act() {}, say() {} }
  const page = { data: d, setData() {}, _diceStage: { tell() {}, selectComponent: (s) => (s === '#pet' ? actor : null) } }
  const kit = { pets: require(path.join(X, 'pages/playrun/components/run-pet/pets.js')), things: { ON: {} }, ink: {}, art: { petArt: () => ({ url: '' }) }, paper: (p) => 'paper-' + p }
  const pet = create(page, (p) => Object.assign(d.dice, p), Promise.resolve(kit)); await sleep(5)
  pet.run({ sessionId: 's', road: { now: 1 }, deeds: [], leg: { stop: 1, paper: 'card' } }); pet.view({ scene: 'story' }); await sleep(560); assert.equal(carried.at(-1), 'paper-card')
  d.nextNode = null; pet.locate(); assert.equal(carried.at(-1), ''); pet.free()
})

test('L5-207 宠物模式里状态栏的字按地面顶上的明暗定，出来还原', async () => {
  const d = { chrome: { contentTop: 80 }, dice: { page: {}, pet: 'peng', look: 'paper', pal: 'default' }, walkPill: {}, chapter: {}, chapterGate: {}, flowCompass: {} }, got = []
  const page = { data: d, setData() {}, _diceStage: { tell() {}, selectComponent: () => null }, _syncStatusBar() { got.push(this._petLight) } }
  const kit = { pets: require(path.join(X, 'pages/playrun/components/run-pet/pets.js')), ink: require(path.join(X, 'pages/playrun/components/run-pet-mode/ink.js')), tones: (l, p) => ({ top: p === 'white' ? [240, 240, 240] : [10, 10, 10] }), art: { petArt: () => ({ url: '' }) } }
  const pet = create(page, (p) => Object.assign(d.dice, p), Promise.resolve(kit)); await sleep(5)
  pet.view({ scene: 'pet' }); assert.equal(got.at(-1), false); d.dice.pal = 'white'; await sleep(150); assert.equal(got.at(-1), true, '换配色跟着变')
  pet.view({ scene: 'story' }); assert.equal(got.at(-1), null); pet.free()
})
