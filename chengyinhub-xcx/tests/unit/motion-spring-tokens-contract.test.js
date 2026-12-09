'use strict'

/* 弹簧三档 token 契约(2026-12-05,业主批准的 liquid-rebound 原型)
 *
 * 三处各留一份,任何一处漂移都判红:
 *   · style/tokens.wxss      --cy-spring-soft / --cy-spring / --cy-spring-bouncy + 三条 --cy-motion-spring-* 时长
 *   · docs/design/motion-tokens.json 的 springs(双端对照表)
 *   · utils/wxs/spring.wxs   逐帧积分用的 stiffness / damping / mass
 * 另锁两件事:--cy-spring 必须仍是 --cy-ease-spring 的别名(老名字照常可用);
 * 积分是真的弹簧 —— soft / standard / bouncy 的过冲依次变大,且都只弹一下。 */

const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const ROOT = path.resolve(__dirname, '../..')
const REPO = path.resolve(ROOT, '..')
const tokens = fs.readFileSync(path.join(ROOT, 'style/tokens.wxss'), 'utf8')
const spec = JSON.parse(fs.readFileSync(path.join(REPO, 'docs/design/motion-tokens.json'), 'utf8')).springs
const WXS_PATH = path.join(ROOT, 'utils/wxs/spring.wxs')

function loadSpringWxs(src) {
  const module = { exports: {} }
  vm.runInNewContext(src || fs.readFileSync(WXS_PATH, 'utf8'), { module, Math }, { filename: WXS_PATH })
  return module.exports
}

function tokenValue(css, name) {
  const m = new RegExp(name.replace(/-/g, '\\-') + ':\\s*([^;]+);').exec(css)
  assert.ok(m, 'tokens.wxss 缺 ' + name)
  return m[1].trim()
}

function bezier(value) {
  const m = /cubic-bezier\(([^)]*)\)/.exec(value)
  assert.ok(m, value + ' 不是 cubic-bezier')
  return m[1].split(',').map(Number)
}

const WXS_KEY = { soft: 'SOFT', standard: 'STANDARD', bouncy: 'BOUNCY' }

test('三档曲线 / 时长:tokens.wxss 与 motion-tokens.json 逐值一致', () => {
  assert.deepEqual(Object.keys(spec).filter((k) => k[0] !== '$'), ['soft', 'standard', 'bouncy'])
  for (const [name, s] of Object.entries(spec)) {
    if (name[0] === '$') continue
    let ease = tokenValue(tokens, s.cssEase)
    if (/^var\(/.test(ease)) ease = tokenValue(tokens, /var\((--[\w-]+)\)/.exec(ease)[1])
    assert.deepEqual(bezier(ease), s.easing, name + ' 曲线漂移')
    assert.equal(tokenValue(tokens, s.cssDuration), s.durationMs + 'ms', name + ' 时长漂移')
  }
})

test('--cy-spring 是 --cy-ease-spring 的别名,老名字继续可用', () => {
  assert.equal(tokenValue(tokens, '--cy-spring'), 'var(--cy-ease-spring)')
  assert.equal(tokenValue(tokens, '--cy-ease-spring').replace(/\s+/g, ''), 'cubic-bezier(.2,1.4,.5,1)')
})

test('spring.wxs 的 k / c / m 与 motion-tokens.json 逐值一致', () => {
  const wxs = loadSpringWxs()
  for (const [name, key] of Object.entries(WXS_KEY)) {
    const p = wxs[key]
    assert.deepEqual({ k: p.k, c: p.c, m: p.m },
      { k: spec[name].stiffness, c: spec[name].damping, m: spec[name].mass }, name)
  }
})

/** 从 0 走到 1,返回最大过冲与越过终点的次数 */
function simulate(wxs, p) {
  const s = { x: 0, v: 0, target: 1 }
  let peak = 0
  let crossings = 0
  let above = false
  for (let i = 0; i < 240; i++) {
    wxs.step(s, p, 1 / 60)
    peak = Math.max(peak, s.x - 1)
    const nowAbove = s.x > 1 + 0.002
    if (nowAbove && !above) crossings += 1
    above = nowAbove
  }
  return { peak, crossings, end: s.x, settled: wxs.settled(s, 0.001) }
}

test('积分是真弹簧:都落定;过冲 soft < standard < bouncy;每档只弹一下', () => {
  const wxs = loadSpringWxs()
  const soft = simulate(wxs, wxs.SOFT)
  const standard = simulate(wxs, wxs.STANDARD)
  const bouncy = simulate(wxs, wxs.BOUNCY)
  for (const r of [soft, standard, bouncy]) {
    assert.ok(r.settled, '4 秒内必须落定')
    assert.ok(r.crossings <= 1, '只弹一下:越过终点不超过一次')
  }
  assert.ok(soft.peak < standard.peak && standard.peak < bouncy.peak,
    `过冲必须 soft(${soft.peak.toFixed(4)}) < standard(${standard.peak.toFixed(4)}) < bouncy(${bouncy.peak.toFixed(4)})`)
})

test('积分帧率无关:30fps 与 120fps 走到同一时刻位置一致', () => {
  const wxs = loadSpringWxs()
  const at = (fps) => {
    const s = { x: 0, v: 0, target: 1 }
    for (let i = 0; i < fps * 0.2; i++) wxs.step(s, wxs.STANDARD, 1 / fps)
    return s.x
  }
  assert.ok(Math.abs(at(30) - at(120)) < 1e-9)
})

test('负控:改掉 spring.wxs 的一个常数,对表必须判红', () => {
  const src = fs.readFileSync(WXS_PATH, 'utf8')
  const mutated = src.replace('var STANDARD = { k: 400', 'var STANDARD = { k: 410')
  assert.notEqual(mutated, src, '负控注入点失效')
  const wxs = loadSpringWxs(mutated)
  assert.notEqual(wxs.STANDARD.k, spec.standard.stiffness)
})
