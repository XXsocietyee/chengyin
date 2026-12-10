'use strict'
// 数字(2026-12-05,liquid-rebound 原型 §10):角标换数弹到 1.15 再落定(transition,首次不弹);
// 通行证页积分余额用 utils/motion.js 的 countUp 滚动累加,真值 / 读屏仍读 pointBalance。
const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { createRequire } = require('node:module')
const ROOT = path.resolve(__dirname, '../..')
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8')

function loadBadge(timers) {
  const file = path.join(ROOT, 'components/cy/badge/index.js')
  let def
  vm.runInNewContext(read('components/cy/badge/index.js'), {
    Component: (d) => { def = d }, Behavior: (b) => b, require: createRequire(file), console,
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length }, clearTimeout() {},
    wx: { getStorageSync: () => '' },
  }, { filename: file })
  return def
}

test('cy-badge:同一个角标换数才弹;首次出现、数字不变都不弹;80ms 后摘 is-pop', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const timers = []
  const def = loadBadge(timers)
  assert.ok(def.behaviors.length === 2, '挂 reduced-motion 与 count-pop 两个 behavior')
  const { countPop } = require('../../behaviors/count-pop.js')
  const comp = Object.assign({}, def.methods, countPop.methods, {
    data: Object.assign({ type: 'count', count: 0, max: 99, zero: false }, def.data, countPop.data),
    sets: [], setData(v) { this.sets.push(v); Object.assign(this.data, v) },
  })
  const run = (count) => def.observers['type, count, max, zero'].call(comp, 'count', count, 99, false)
  run(3)
  assert.ok(!comp.sets.some((s) => s._pop), '首次出现不弹')
  run(3)
  assert.ok(!comp.sets.some((s) => s._pop), '数字没变不弹')
  run(4)
  assert.ok(comp.sets.some((s) => s._pop === true), '换数要弹')
  t.mock.timers.tick(79)
  assert.equal(comp.data._pop, true, '胀起那一程 80ms')
  t.mock.timers.tick(1)
  assert.equal(comp.data._pop, false)
  comp.sets.length = 0
  run(0); run(5)
  assert.ok(!comp.sets.some((s) => s._pop), '从隐藏重新出现算首次,不弹')
})

test('样式:1.15、弹跳档落回、只动 transform / opacity;减动效不缩放只淡', () => {
  const css = read('style/count-pop.wxss').replace(/\/\*[\s\S]*?\*\//g, '')
  assert.match(css, /\.cy-count-pop \{ transition: transform var\(--cy-motion-spring-bouncy\) var\(--cy-spring-bouncy\), opacity var\(--cy-motion-crossfade\) linear; \}/)
  assert.match(css, /\.cy-count-pop\.is-pop \{ transform: scale\(1\.15\);/)
  assert.match(css, /\.cy-count-pop\.cy-count-pop--reduced\.is-pop \{ transform: none; opacity: \.6; \}/)
  for (const m of css.matchAll(/transition:\s*([^;]+)/g)) for (const seg of m[1].split(',')) assert.match(seg.trim(), /^(transform|opacity)\b/)
  assert.match(read('components/cy/badge/index.wxss'), /^@import "\.\.\/\.\.\/\.\.\/style\/count-pop\.wxss";/)
  assert.match(read('components/cy/badge/index.wxml'), /\{\{type === 'count' \? 'cy-count-pop' : ''\}\} \{\{_pop \? 'is-pop' : ''\}\} \{\{reducedMotion \? 'cy-count-pop--reduced' : ''\}\}/)
  assert.equal(require('../../behaviors/count-pop.js').POP_IN_MS, Number(/--cy-motion-press:\s*(\d+)ms/.exec(read('style/tokens.wxss'))[1]), 'POP_IN_MS 是 --cy-motion-press 的镜像')
})

test('积分余额:显示走 pointShown 滚动,读屏 / 显隐仍读真值 pointBalance', () => {
  const wxml = read('subpackageMember/market/passes/index.wxml')
  assert.match(wxml, /<text class="mk-balance__v">\{\{pointShown\}\}<\/text>/)
  assert.match(wxml, /aria-label="\{\{L\.pointsLabel\|\|'积分 '\}\}\{\{pointBalance\}\}\{\{L\.viewPoints\|\|'，查看积分记录'\}\}"/)
  const js = read('subpackageMember/market/passes/index.js')
  assert.match(js, /motion\.countUp\(from, next,/)
  assert.match(js, /reducedMotion: readReducedMotion\(\)/)
})

test('积分余额 showPoints:首次从 0 滚到余额,之后从旧显示值滚到新值,末帧恒为真值;减动效一帧到位', () => {
  const file = path.join(ROOT, 'subpackageMember/market/passes/index.js')
  const src = read('subpackageMember/market/passes/index.js')
  const fn = /showPoints\(next\) \{[\s\S]*?\n  \},/.exec(src)[0]
  const motion = require('../../utils/motion.js')
  for (const reduced of [false, true]) {
    const timers = []
    const page = {
      data: { pointBalance: null, pointShown: 0 }, setData(v) { Object.assign(this.data, v) },
    }
    const showPoints = vm.runInNewContext('(function ' + fn.replace(/,$/, '') + ')', {
      motion: { countUp: (a, b, cb, o) => motion.countUp(a, b, cb, Object.assign({}, o, { setTimeout: (f, ms) => timers.push({ f, ms }) })) },
      readReducedMotion: () => reduced,
    }, { filename: file })
    showPoints.call(page, 1200)
    assert.equal(page.data.pointBalance, 1200)
    assert.equal(page.data.pointShown, 0)
    timers.sort((a, b) => a.ms - b.ms).forEach((t) => t.f())
    assert.equal(page.data.pointShown, 1200)
    assert.equal(timers.length > 1, !reduced, reduced ? '减动效一帧到位' : '逐帧滚动')
  }
})

// 2026-12-09 DevTools 实测:真机/开发者工具里 Behavior() 返回标识串,
// 旧写法 module.exports.POP_IN_MS = … 在严格模式抛「Cannot create property 'POP_IN_MS' on string」,角标组件整个加载失败。
test('count-pop 在 Behavior() 返回字符串的环境里也能加载', () => {
  const file = require.resolve('../../behaviors/count-pop.js')
  delete require.cache[file]
  global.Behavior = () => '/8/behavior-id'
  try {
    const mod = require(file)
    assert.equal(mod.countPop, '/8/behavior-id')
    assert.equal(mod.POP_IN_MS, 80)
  } finally {
    delete global.Behavior
    delete require.cache[file]
  }
})
