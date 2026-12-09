'use strict'
/* AUDIT-PLAY 3.1:边走边听胶囊的出场(原型 walk.js:115 setTimeout(() => pill.classList.add('on'), 3200),
 * games.css:498 .walkpill{transform:translate(-50%,80px);opacity:0} → .on 0,.7s cubic-bezier(.2,.9,.25,1.1))。
 * 章节一打开胶囊不在屏上;3.2 秒后滑上来;落定后收放仍是 .55s 弹簧;章节门在时等门收起再数;慢放钩子乘到时长上。 */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.resolve(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')
const flow = require('../../pages/play/utils/flow-walk.js')

function page(data) {
  const p = Object.assign({ data: JSON.parse(JSON.stringify(Object.assign({}, flow.data, { chapterFull: true, chapterGate: { show: false } }, data || {}))) }, flow.methods())
  p.setData = function (patch) {
    Object.keys(patch).forEach((k) => {
      const ks = k.split('.'); let o = this.data
      for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]] = o[ks[i]] || {}
      o[ks[ks.length - 1]] = patch[k]
    })
  }
  return p
}

test('原型定值:3.2 秒后出场、.7s 滑上来', () => {
  assert.equal(flow.PILL_ENTER_MS, 3200)
  assert.equal(flow.PILL_SLIDE_MS, 700)
})

test('新开一章:先藏,3.2 秒后 on=1(滑上来),再 .7 秒 on=2(落定)', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const p = page({ walkPill: { min: true, on: 2, ms: '' } })
  p._walkPillArm(true)
  assert.equal(p.data.walkPill.on, 0)
  assert.equal(p.data.walkPill.min, false, '新一章从展开的胶囊开始')
  t.mock.timers.tick(3199); assert.equal(p.data.walkPill.on, 0)
  t.mock.timers.tick(1); assert.equal(p.data.walkPill.on, 1)
  t.mock.timers.tick(700); assert.equal(p.data.walkPill.on, 2)
})

test('同一章重铺(fresh=false)不再藏一次', () => {
  const p = page({ walkPill: { min: false, on: 2, ms: '' } })
  p._walkPillArm(false)
  assert.equal(p.data.walkPill.on, 2)
})

test('章节门在屏上:不数;门收起后(再 arm)才开始 3.2 秒', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const p = page({ chapterGate: { show: true } })
  p._walkPillArm(true)
  t.mock.timers.tick(5000); assert.equal(p.data.walkPill.on, 0)
  assert.equal(p._walkPillPending, true)
  p.data.chapterGate.show = false
  p._walkPillArm(true)
  t.mock.timers.tick(3200); assert.equal(p.data.walkPill.on, 1)
})

test('离开页面(_stopFlow)清掉计时,不再写', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const p = page()
  p._walkPillArm(true)
  p._stopFlow()
  t.mock.timers.tick(5000); assert.equal(p.data.walkPill.on, 0)
})

test('慢放钩子:getApp().globalData.motionScale 乘到 3.2 秒上,并写 --ms 给样式', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  global.getApp = () => ({ globalData: { motionScale: 10 } })
  try {
    const p = page()
    p._walkPillArm(true)
    assert.equal(p.data.walkPill.ms, '--ms:10;')
    t.mock.timers.tick(31999); assert.equal(p.data.walkPill.on, 0)
    t.mock.timers.tick(1); assert.equal(p.data.walkPill.on, 1)
  } finally { delete global.getApp }
})

test('样式与模板:藏在屏底 80px(154rpx)、.on 回到原位、落定后 .55s 弹簧、减弱动态无过渡、只动 transform/opacity', () => {
  const css = read('pages/play/flow.wxss')
  assert.match(css, /\.flow-pill--proto\{ opacity:0; pointer-events:none; transform:translate\(-50%, 154rpx\); transition:transform calc\(\.7s \* var\(--ms, 1\)\) cubic-bezier\(\.2,\.9,\.25,1\.1\), opacity calc\(\.4s \* var\(--ms, 1\)\); \}/)
  assert.match(css, /\.flow-pill--proto\.is-on\{ opacity:1; pointer-events:auto; transform:translateX\(-50%\); \}/)
  assert.match(css, /\.flow-pill--proto\.is-on\.is-set\{ transition:transform calc\(\.55s \* var\(--ms, 1\)\) var\(--cy-spring-soft\)/)   // --cy-spring-soft = cubic-bezier(.3,1.25,.4,1)
  assert.match(css, /\.play--reduced-motion \.flow-pill\.flow-pill--proto\{ transition:none; \}/)
  const wxml = read('pages/play/index.wxml')
  assert.match(wxml, /class="flow-pill [^"]*\{\{walkPill\.on \? 'is-on' : ''\}\} \{\{walkPill\.on === 2 \? 'is-set' : ''\}\}[^"]*" style="\{\{walkPill\.ms\}\}"/)
  const js = read('pages/play/index.js')
  assert.match(js, /this\._scheduleChapterEntrance\(readOnly, !freshOpen\);\n\s+this\._walkPillArm\(freshOpen\);/)
  assert.match(js, /if \(this\._walkPillPending\) this\._walkPillArm\(true\);/)
})
