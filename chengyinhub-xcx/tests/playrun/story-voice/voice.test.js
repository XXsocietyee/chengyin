'use strict'
// 声音那一行：四套 ×（三种声音、HP 3 和 1、幸运 0 和 5），读到才出、0.8 秒以内、减少动态、读过的。用真组件，钟快十倍。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { component, fast, sleep } = require('../story-page/mount.js'); fast()
const X = path.join(__dirname, '../../..'), DIR = path.join(X, 'pages/playrun/components/story-voice'), M = require(path.join(DIR, 'model.js'))
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'], WHO = { 规矩: '先敲门。', 窗外: '雨小了。', 心: '别回头。' }
function put(props, name = 'voice') {
  const c = component(path.join(X, 'pages/playrun/components/story-' + name + '/index'), Object.assign({ show: true, look: 'stardust' }, props)); let eye = null; c.eyes = 0
  c.createIntersectionObserver = () => ({ relativeToViewport() { return this }, observe(sel, f) { eye = f; c.eyes += 1 }, disconnect() { eye = null } })
  c.see = (v = 1) => eye && eye({ intersectionRatio: v }); c.up(); c.acts = () => c.sent.filter((e) => e[0] === 'act').map((e) => e[1]); return c
}
const voice = (who, more) => Object.assign({ k: 'k1|' + who, who, text: WHO[who] }, more)

for (const look of LOOKS) for (const who of Object.keys(WHO)) for (const hp of [3, 1]) for (const luck of [0, 5]) test([look, who, 'HP' + hp, '幸运' + luck].join(' '), async () => {
  const c = put({ look, data: voice(who), low: hp === 1, lit: luck >= 4 })
  assert.equal(c.data.st, 'wait'); assert.equal(c.data.v.cells.map((x) => x.t).join(''), WHO[who], '一开始字就都在，占好高度'); c.see(0); assert.equal(c.data.st, 'wait', '没看见不出')
  c.see(); assert.equal(c.data.st, 'on'); assert.equal(c.data.lk, look)
  assert.equal(c.data.v.low, who === '心' && hp === 1); assert.equal(c.data.v.lit, who === '窗外' && luck === 5)
  const jit = new Set(); for (let i = 0; i < 12; i += 1) { await sleep(4); jit.add(c.data.jit) }
  assert.equal(jit.has(1) && jit.has(2), who === '心' && hp === 1, '只有 HP 剩 1 的心在抖')
  await sleep(60); assert.equal(c.data.st, 'still'); assert.equal(c.data.jit, 0, '出完停住')
  assert.deepEqual(c.acts(), [{ type: 'heard', payload: { k: 'k1|' + who, lit: who === '窗外' && luck === 5, ms: 800 } }]); c.gone()
})
test('多长都在 0.8 秒里出完；标点不单独一格', () => {
  for (const look of LOOKS) for (const n of [1, 2, 4, 20, 200]) { const p = M.plan(look, n); assert.equal(p.length, n); assert.ok(Math.max(...p) + M.PACE[look].fade <= 800, look + n); assert.ok(p.every((x, i) => !i || x >= p[i - 1])) }
  assert.deepEqual(M.cells('他说：「走 A12 路。」').map((c) => c.t), ['他', '说：', '「走', 'A12', '路。」']); assert.equal(M.cells('').length, 0)
  assert.ok(new Set(M.plan('survival', 12)).size < 7, '末世一阵一阵地来')
})
test('减少动态：直接出，不等不抖，照样报一声', async () => {
  const c = put({ data: voice('心'), low: true, reduced: true }); c.see(); assert.equal(c.data.st, 'still'); assert.equal(c.data.jit, 0); await sleep(30); assert.equal(c.data.jit, 0); assert.equal(c.acts().length, 1); assert.equal(c.acts()[0].payload.ms, 0); c.gone()
})
test('读过的直接是出完的样子，不再报；上面盖着别的先等；正出着的不被打断', async () => {
  const old = put({ data: voice('窗外', { old: true, lit: true }) }); old.see(); assert.equal(old.data.st, 'still'); assert.equal(old.data.v.lit, true, '读的时候亮，现在还亮'); assert.equal(old.acts().length, 0); assert.equal(old.eyes, 0); old.gone()
  const c = put({ data: voice('规矩'), hold: true }); c.see(); assert.equal(c.data.st, 'wait'); c.setData({ hold: false }); assert.equal(c.data.st, 'on')
  c.setData({ data: voice('规矩', { old: true }) }); assert.equal(c.data.st, 'on', '页面记下读过了，不打断'); await sleep(110); assert.equal(c.data.st, 'still'); c.setData({ look: 'paper' }); assert.equal(c.data.st, 'still', '换主题不再出一遍'); assert.equal(c.acts().length, 1); c.gone()
})
test('读完换主题：页面还没记下读过了，也不再出一遍', async () => { const c = put({ data: voice('心') }); c.see(); await sleep(110); c.setData({ look: 'cyber' }); assert.equal(c.data.st, 'still'); assert.equal(c.data.lk, 'cyber'); c.gone() })
test('走掉的时候停下来', async () => { const c = put({ data: voice('心'), low: true }); c.see(); c.gone(); let n = 0; c.setData = () => { n += 1 }; await sleep(120); assert.equal(n, 0) })
test('念头：名字和一句话；想通了加名字；没有步数', async () => {
  for (const look of LOOKS) {
    const c = put({ look, data: { k: 'g:a', name: '门后', text: '有人来过。' } }, 'thought'); assert.equal(c.data.st, 'wait'); c.see(); assert.equal(c.data.v.label, '门后：有人来过。'); assert.deepEqual(c.acts(), [{ type: 'heard', payload: { k: 'g:a', ms: 0 } }]); await sleep(70); assert.equal(c.data.st, 'still'); c.see(); assert.equal(c.acts().length, 1); c.gone()
    const d = put({ look, reduced: true, data: { k: 'd:a', name: '门后', done: true } }, 'thought'); d.see(); assert.equal(d.data.st, 'still'); assert.equal(d.data.v.label, '想通了：门后'); d.gone()
  }
  const w = fs.readFileSync(path.join(X, 'pages/playrun/components/story-thought/index.wxml'), 'utf8'); assert.doesNotMatch(w, /步|need|progress/)
})
