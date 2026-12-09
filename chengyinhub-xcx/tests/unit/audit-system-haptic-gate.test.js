'use strict'
// AUDIT-SYSTEM(proto-parity-1208):游玩流里的触感统一走 utils/motion.js 的 haptic()——
// 减少动态效果下不震、机型不支持不抛(项目规则,motion.js:210-216)。原型 core.js:22 vibrate() 只此一个出口。
// 例外,写明原因:
//   · utils/flow-walk.js   边走边听到站 / 快到了的震动 = 手机在兜里时唯一的到站信号(原型 walk.js:101),不是装饰,减弱动态也要震;
//   · components/route-fly  路线飞越归 gates 车道(AUDIT-SYSTEM.md「交给其他车道」)。
const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.resolve(__dirname, '../..')
const ALLOW = new Set(['pages/play/utils/flow-walk.js', 'pages/play/components/route-fly/index.js'])

function walk(dir, out) {
  fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).forEach((d) => {
    const rel = dir + '/' + d.name
    if (d.isDirectory()) walk(rel, out)
    else if (d.name.endsWith('.js')) out.push(rel)
  })
  return out
}

test('pages/play 下除例外外不裸调 wx.vibrateShort', () => {
  const bad = []
  walk('pages/play', []).forEach((rel) => {
    if (ALLOW.has(rel)) return
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
    if (/\bwx\.vibrate(Short|Long)\s*\(/.test(src)) bad.push(rel)
  })
  assert.deepEqual(bad, [], '改用 motion.haptic({ type, reducedMotion })')
})

test('改过的几处都带上 reducedMotion', () => {
  const js = fs.readFileSync(path.join(ROOT, 'pages/play/index.js'), 'utf8')
  const calls = js.match(/motion\.haptic\(\{[^}]*\}\)/g) || []
  assert.ok(calls.length >= 10)
  calls.forEach((c) => assert.match(c, /reducedMotion:/, c))
  const mp = fs.readFileSync(path.join(ROOT, 'pages/play/components/map-popup/index.js'), 'utf8')
  assert.match(mp, /onNavigate\(\) \{[\s\S]{0,400}haptic\(\{ type: 'light', reducedMotion: this\.data\.reducedMotion \}\)/)
})

test('map-popup「导航去这里」:减弱动态不震、正常时轻震一下', () => {
  const buzz = []
  global.wx = { vibrateShort: (o) => buzz.push(o.type), openLocation: () => {} }
  let def = null
  global.Component = (d) => { def = d }
  global.Behavior = (b) => b
  try {
    delete require.cache[require.resolve('../../pages/play/components/map-popup/index.js')]
    require('../../pages/play/components/map-popup/index.js')
    const run = (rm) => def.methods.onNavigate.call({ data: { reducedMotion: rm, info: { stop: { lat: 31.2, lng: 121.4, gcj: true } } } })
    run(true)
    assert.deepEqual(buzz, [])
    run(false)
    assert.deepEqual(buzz, ['light'])
  } finally { delete global.wx; delete global.Component; delete global.Behavior }
})

test('触感强度照原型:提示充能每下 light(hints.js:17 vibrate(8));到站两下 medium 间隔 90ms(walk.js:101 [30,60,30])', () => {
  const help = fs.readFileSync(path.join(ROOT, 'pages/play/utils/play-help-panel.js'), 'utf8')
  assert.match(help, /motion\.haptic\(\{ type: 'light',/)
  assert.doesNotMatch(help, /progress >= 100 \? 'medium'/)
  const walk = fs.readFileSync(path.join(ROOT, 'pages/play/utils/flow-walk.js'), 'utf8')
  assert.match(walk, /wx\.vibrateShort\(\{ type: 'medium' \}\)\n\s*this\._walkTimers = [^\n]*wx\.vibrateShort\(\{ type: 'medium' \}\)[^\n]*, 90\)\)/)
})
