'use strict'
// 第 84 条的先取图：上一站答完、看得见这一站的卡就取；进题直接拿，同一个地址只发一次；同时最多三张；离开这一局就停；没开掷骰的不取。
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path')
const { open, sleep, X } = require('../m7-q/kit.js'), ahead = require(path.join(X, 'pages/playrun/components/q-image/engine/ahead.js')), P = require(path.join(X, 'pages/playrun/components/q-image/engine/pics.js'))
const url = (i) => `https://x.test/${'abcd'[i]}.jpg`, tick = () => new Promise((r) => setImmediate(r))
/** 假的取图：net.asked 记地址，net.now 同时几张；done(i, ok) 让第 i 次回来 */
function net() {
  const s = { asked: [], now: 0, most: 0, jobs: [] }
  s.canvas = () => ({ width: 1, height: 1, getContext: () => null, createImage() { const im = { width: 0, height: 0 }; let src = ''; Object.defineProperty(im, 'src', { get: () => src, set(v) { src = v; if (!v) { if (im.live) { im.live = false; s.now -= 1 } return } im.live = true; s.asked.push(v); s.now += 1; s.most = Math.max(s.most, s.now); s.jobs.push((ok) => { if (!im.live) return; im.live = false; s.now -= 1; if (ok === false) { if (im.onerror) im.onerror() } else { im.width = 240; im.height = 320; if (im.onload) im.onload() } }) } }); return im } })
  return s
}
const stage = (s) => ({ make2d: () => ({ canvas: s.canvas() }) })
function lone(t) { const s = net(), was = global.wx; global.wx = Object.assign({}, was, { createOffscreenCanvas: () => s.canvas() }); t.after(() => { ahead.stop(); global.wx = was }); return s }

test('同时最多三张，回来一张再取一张；进题直接拿，不再发', async (t) => {
  const s = lone(t); ahead.want([0, 1, 2, 3].map(url)); assert.equal(s.asked.length, 3); ahead.want([0, 1, 2, 3].map(url)); assert.equal(s.asked.length, 3, '又取了一遍')
  s.jobs[0](); await tick(); await tick(); assert.equal(s.asked.length, 4); s.jobs.slice(1).forEach((f) => f()); await tick()
  const got = await Promise.all([0, 1, 2, 3].map((i) => P.take(stage(s), url(i)))); assert.ok(got.every((im) => im && im.width === 240)); assert.equal(s.asked.length, 4); assert.equal(s.most, 3)
  P.take(stage(s), url(0)); assert.equal(s.asked.length, 5, '拿走以后归题管，再开一次照旧自己取')
})
test('还在路上就进题：接着等那一次；先取没成的，题自己再取一次', async (t) => {
  const s = lone(t); ahead.want([0, 1].map(url)); const a = P.take(stage(s), url(0)), b = P.take(stage(s), url(1)); assert.equal(s.asked.length, 2); s.jobs[0](); assert.ok(await a)
  s.jobs[1](false); await tick(); await tick(); await tick(); assert.deepEqual(s.asked, [url(0), url(1), url(1)]); s.jobs[2](); assert.ok(await b)
})
test('离开这一局：没取完的放掉，排着的不取；没有离屏画布的手机不先取，题照旧', async (t) => {
  const s = lone(t); ahead.want([0, 1, 2, 3].map(url)); ahead.stop(); assert.equal(s.now, 0); s.jobs.forEach((f) => f()); await tick(); assert.equal(s.asked.length, 3)
  global.wx.createOffscreenCanvas = null; ahead.want([url(0)]); assert.equal(s.asked.length, 3); P.take(stage(s), url(0)); assert.equal(s.asked.length, 4)
})
async function game(t, o) {
  const s = net(), pics = (n) => { n.advancedConfigJson = JSON.stringify({ qa: { enabled: true, mode: 'PICK', options: ['a', 'b', 'c'].map((id) => ({ id, label: id, img: `https://x.test/${id}.jpg` })) } }) }
  const w = await open(Object.assign({ dice: true, rolls: [15], kinds: ['choice', 'image'] }, o)); t.after(() => { ahead.stop(); if (!w.page._playDisposed) w.close() })
  w.pics = () => { global.wx.createOffscreenCanvas = () => s.canvas(); w.page.data.nodes.filter((n, i) => i % 2).forEach((n) => { const x = {}; pics(x); n.advancedConfig = JSON.parse(x.advancedConfigJson) }) }; return { w, s }
}
const img = (s) => s.asked.filter((u) => /x\.test\/[abc]\.jpg/.test(u))
test('整页：第一站答完、读回复时就取下一站的三张；看得见卡再叫一次不多发；离开页面就停', async (t) => {
  const { w, s } = await game(t); await w.opening(); await w.start(1); w.pics(); assert.equal(img(s).length, 0); await w.give('choice', true); await w.until(() => w.ph === 'read', '读回复'); await sleep(20)
  assert.deepEqual(img(s), [0, 1, 2].map(url)); w.page._prefetchKit(9002); await sleep(20); assert.equal(img(s).length, 3); w.page._quizFree(); assert.equal(s.now, 0)
})
test('整页：没开掷骰的不先取', async (t) => { const { w, s } = await game(t, { dice: false }); await w.enter(); await w.start(1); w.pics(); w.page._prefetchKit(9002); await w.give('choice', true); await sleep(60); assert.equal(img(s).length, 0) })
