'use strict'
// 手机上（Skyline）整批查询等不到离屏的行：做完的站要逐行量，角宠才不会坐在「已完成」上
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { component } = require('../story-page/mount')
const H = require('../../helpers/route-playthrough-page')

const petPath = path.resolve(__dirname, '../../../pages/playrun/components/run-pet/index')
test('做完的站在角宠落脚处：Skyline 整批查询不回，也要让开这一行', t => {
  H.installGlobals()
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 10000 })
  const ticks = [], asked = []
  wx.worklet = { runOnJS: fn => fn }
  wx.getWindowInfo = () => ({ windowWidth: 366, windowHeight: 814, screenHeight: 814, safeArea: { bottom: 814 } })
  wx.nextTick = fn => ticks.push(fn)
  const row = { left: 29, right: 343, top: 680, bottom: 712, width: 314, height: 32 }
  const page = {
    _sky: true, _skySeen: {}, data: { modern: true, chapterFull: true, chapter: { id: 2 }, chrome: { contentTop: 94 },
      chapterParas: [{ kind: 'text' }, { kind: 'game', nodeId: 7 }, { kind: 'game', nodeId: 8 }],
      dice: { on: true, scene: 'story', cards: { 7: { id: 7, done: true }, 8: { id: 8, done: true, covered: true }, 9: { id: 9, done: true } } } },
    createSelectorQuery() {
      const list = []
      return { select(s) { list.push(s); return this }, selectAll(s) { list.push('*' + s); return this }, boundingClientRect() { return this },
        exec(cb) { asked.push(...list); if (list.length === 1 && list[0] === '#echo-7') cb([row]) } }   // 整批查询不回
    } }
  global.getCurrentPages = () => [page]
  const pet = component(petPath, { show: true, storyCard: true, pet: 'peng', look: 'paper', reduced: true })
  t.after(() => { pet.gone(); delete global.getCurrentPages })
  pet.up(); pet.avoid()
  t.mock.timers.tick(40)
  while (ticks.length) ticks.shift()()
  assert.ok(asked.includes('#echo-7'))
  assert.ok(!asked.includes('#echo-8') && !asked.includes('#echo-9'), '收起的和别的章的不量')
  const y = Number(/translateY\((-?\d+)px\)/.exec(pet.data.clearance)?.[1])
  assert.ok(814 + y <= row.top, '角宠脚底 ' + (814 + y) + ' 应在行顶 ' + row.top + ' 以上：' + pet.data.clearance)
})
