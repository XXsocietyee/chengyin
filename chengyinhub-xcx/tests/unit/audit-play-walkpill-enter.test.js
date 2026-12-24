'use strict'
/* AUDIT-PLAY 3.1:边走边听胶囊的出场(原型 walk.js:115 setTimeout(() => pill.classList.add('on'), 3200),
 * games.css:498 .walkpill{transform:translate(-50%,80px);opacity:0} → .on 0,.7s cubic-bezier(.2,.9,.25,1.1))。
 * 章节一打开胶囊不在屏上;3.2 秒后滑上来(收放同一条 .7s 曲线);章节门在时等门收起再数;慢放钩子乘到时长上。 */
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
  assert.match(read('pages/play/utils/flow-walk.js'), /const PILL_ENTER_MS = 3200 /)
})

test('新开一章:先藏,3.2 秒后 on=1(滑上来)', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const p = page({ walkPill: { min: true, on: 2, ms: '' } })
  p._walkPillArm(true)
  assert.equal(p.data.walkPill.on, 0)
  assert.equal(p.data.walkPill.min, false, '新一章从展开的胶囊开始')
  t.mock.timers.tick(3199); assert.equal(p.data.walkPill.on, 0)
  t.mock.timers.tick(1); assert.equal(p.data.walkPill.on, 1)
  t.mock.timers.tick(5000); assert.equal(p.data.walkPill.on, 1)
})

test('同一章重铺(fresh=false)不再藏一次', () => {
  const p = page({ walkPill: { min: false, on: 1, ms: '' } })
  p._walkPillArm(false)
  assert.equal(p.data.walkPill.on, 1)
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

// 2026-12-14 业主「边走边听先下滑成圆,再变成播放器」:胶囊搬进 playkit 分包的 cy-walk-player(pages/play 体积闸),
// 出场的定值不变(藏在屏底 154rpx、.7s --cy-ease-walk、.4s 淡入);减少动态效果改成时长乘 0(模板把 --ms 写成 0)。
test('样式与模板:藏在屏底 80px(154rpx)、.on 回到原位、减弱动态无过渡、只动 transform/opacity', () => {
  const css = read('pages/playkit/components/walk-player/index.wxss')
  assert.match(css, /\.wp--proto \.wp__y \{ opacity: 0; pointer-events: none; transform: translateY\(154rpx\); transition: transform calc\(\.7s \* var\(--ms, 1\)\) var\(--cy-ease-walk\), opacity calc\(\.4s \* var\(--ms, 1\)\); \}/)
  assert.match(css, /\.wp--proto\.is-on \.wp__y \{ opacity: 1; pointer-events: auto; transform: none; \}/)
  assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ''), /@keyframes|transition:[^;]*\b(width|height|left|padding|all)\b/)
  const tpl = read('pages/playkit/components/walk-player/index.wxml')
  assert.match(tpl, /class="wp [^"]*\{\{on \? 'is-on' : ''\}\}[^"]*" style="\{\{reducedMotion \? '--ms:0;' : ms\}\}"/)
  const wxml = read('pages/play/index.wxml')
  assert.match(wxml, /<cy-walk-player [^>]*on="\{\{walkPill\.on\}\}" min="\{\{walkPill\.min \|\| playKit\.kit\.type === 'compass' && !playKit\.kit\.done\}\}" ms="\{\{walkPill\.ms\}\}"/)
  assert.doesNotMatch(read('pages/play/flow.wxss'), /\.flow-pill/)
  const js = read('pages/play/index.js')
  assert.match(js, /if \(!this\._scheduleChapterEntrance\(readOnly, !freshOpen\)\) this\._orderDone\('gate'\);\n\s+this\._walkPillArm\(freshOpen\);/)
  assert.match(js, /if \(this\._walkPillPending\) this\._walkPillArm\(true\);/)
})
