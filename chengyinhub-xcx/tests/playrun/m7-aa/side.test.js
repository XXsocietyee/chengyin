'use strict'
// L2-025：支线题开着，正文和顶栏收起；写的那句飞回正文，落地以前正文里不先出
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { open, won, ask, shell, write, sleep, X } = require('./kit.js')

test('题画出来才收起正文和顶栏，读回复时也收着，点继续淡回来', async (t) => {
  const w = await open(); t.after(() => w.close()); await won(w); const d = () => w.page.data.dice
  assert.deepEqual([d().veil, d().fold || ''], [false, ''])
  await ask(w); await w.until(() => d().veil, '收起'); assert.equal(d().fold, 'in')
  await write(w); assert.deepEqual([d().veil, d().fold], [true, 'in'], '读回复时又露出来了')
  shell(w).onNext(); await sleep(5); assert.deepEqual([d().veil, d().fold], [false, 'out'])
  await w.until(() => w.scene === 'story', '回故事'); assert.equal(d().side.d.state, 'done'); assert.equal(d().side.d.hold, undefined, '没有图就不用等它飞')
})

test('飞回来的那一刻正文里先空着，到了才出；位置照量到的给', async (t) => {
  const w = await open(); t.after(() => w.close()); await won(w); const d = () => w.page.data.dice, find = w.page.selectComponent
  w.page.selectComponent = (s) => (s === '#diceSide' ? { where: () => Promise.resolve({ top: 156, x: 52, y: 190, w: 330 }) } : find(s))
  w.page.createSelectorQuery = () => { const q = { in: () => q, select: () => q, selectAll: () => q, fields: () => q, boundingClientRect: () => q, scrollOffset: () => q, exec: (f) => setImmediate(() => f && f([null, null])) }; return q }
  await ask(w); await write(w, true); const W = global.wx.getWindowInfo().windowWidth
  await w.until(() => shell(w).data.data.home, '量好位置'); assert.deepEqual(shell(w).data.data.home, { x: 52 - 28, y: 190 - 12, w: W })
  assert.equal(d().side.d.said[0].fs, 26, '故事里那句没按写的时候的字号摆'); assert.equal(d().side.d.hold, undefined)
  shell(w).onNext(); await sleep(5); assert.equal(d().side.d.hold, true); assert.equal(d().veil, false)
  await w.until(() => !d().side.d.hold, '落地'); await w.until(() => w.scene === 'story', '回故事')
})

test('减弱动态：不飞，正文里马上就有', async (t) => {
  const w = await open(); t.after(() => w.close()); await won(w); w.page.data.reducedMotion = true
  await ask(w); await write(w, true); shell(w).onNext(); await sleep(5)
  assert.equal(w.page.data.dice.side.d.hold, undefined); await w.until(() => w.scene === 'story', '回故事'); assert.equal(w.page.data.dice.veil, false)
})

test('题起不来、半路关掉：正文都回来', async (t) => {
  const w = await open(); t.after(() => w.close()); await won(w)
  await ask(w); await w.until(() => w.page.data.dice.veil, '收起'); shell(w).onClose(); await w.until(() => w.scene === 'story', '关掉'); assert.deepEqual([w.page.data.dice.veil, w.page.data.dice.lock, w.page.data.dice.side.d.state], [false, false, 'idle'])
  await ask(w); await w.until(() => w.page.data.dice.veil, '收起'); shell(w).fireAct('fallback'); await w.until(() => w.scene === 'story', '退回'); assert.equal(w.page.data.dice.veil, false)
})

test('页面那几行读的就是这两个字段；没开掷骰时两处样式一个字不多', () => {
  const L = fs.readFileSync(path.join(X, 'pages/play/index.wxml'), 'utf8').split('\n')
  const style = (line, dice) => { const m = /(?:style|a)="((?:[^"]*))"/.exec(line.slice(line.indexOf('style="'))); return m[1].replace(/\{\{([\s\S]*?)\}\}/g, (_, e) => new Function('d', 'with(d){return (' + e + ')}')({ dice, order: 'read', quiz: {}, playKit: {}, advancedPlay: {}, chrome: { contentTop: 90 }, sky: false, reducedMotion: false })) }
  const hd = L.find((l) => l.includes("';transition:opacity .22s'")), st = L.find((l) => l.includes("'transition:opacity .3s;'")), stage = st.slice(st.indexOf('chfull__stage'))
  assert.equal(style(hd, { on: false }), 'padding-top:90px'); assert.match(style(hd, { on: true, fold: 'in' }), /;opacity:0;transition:opacity \.22s$/); assert.match(style(hd, { on: true, fold: 'out' }), /90px;transition:opacity \.22s$/)
  assert.ok(!/transition|opacity/.test(style(stage, { on: false }))); assert.match(style(stage, { on: true, veil: true, fold: 'in' }), /opacity:0;transition:opacity \.3s;/)
})
