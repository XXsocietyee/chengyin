'use strict'
/* 圣诞颂歌 · 库房钥匙开门(业主已通过的原型 end-key):结局章开头一句 + 「库房的门锁着。」两个选项;
 * 选 1 读「库房里的圣诞」,选 2 照常读所选幽灵的结局;结尾第 1 页写实际读到的结局;顶栏背包数含六件。 */
const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')
global.getApp = () => ({ globalData: {} })
const XP = require('../../pages/play/utils/xmas-play.js')
const C = require('../../pages/playkit/utils/carol-items.js')

const END = { title: '库房里的圣诞', lead: '雪停了。', q: '库房的门锁着。', opts: ['用库房钥匙打开库房的门', '不进去，往书记员家走'], lines: ['门开了。', '圣诞快乐。'] }
const GHOST = [{ kind: 'text', text: '圣诞节的早上，万斯从床上跳起来。' }]

test('没有钥匙(服务端没给 end):结局章原样', () => {
  assert.equal(XP.doorParas(GHOST, null), GHOST)
  assert.equal(XP.doorParas(GHOST, { door: '', end: null }), GHOST)
})

test('带着钥匙、还没选:开头一句 + 两个选项收住,后面不露', () => {
  const out = XP.doorParas(GHOST, { door: '', end: END })
  assert.deepEqual(out.map((x) => x.kind), ['text', 'choice'])
  assert.equal(out[1].blockKey, 'carol')
  assert.equal(out[1].q, '库房的门锁着。')
  assert.deepEqual(out[1].opts, [{ n: 1, t: '用库房钥匙打开库房的门' }, { n: 2, t: '不进去，往书记员家走' }])
  assert.equal(out[1].busy, false)
  assert.equal(require('../../pages/play/utils/story-tap.js').storyEndReady(out), false)   // 点屏幕不能越过选项
})

test('选了开门:读「库房里的圣诞」;选了不进去:接着读幽灵的结局', () => {
  const open = XP.doorParas(GHOST, { door: 'open', end: END })
  assert.deepEqual(open.slice(2).map((x) => x.text), END.lines)
  assert.equal(open[1].picked, 1)
  assert.equal(open[1].busy, true)
  const pass = XP.doorParas(GHOST, { door: 'pass', end: END })
  assert.equal(pass[1].picked, 2)
  assert.deepEqual(pass.slice(2), GHOST)
})

test('carol-items.view 带上 door / keyEnd', () => {
  const v = C.view({ items: [{ id: 'key', name: '库房钥匙', kind: 'key' }], found: [{ id: 'key' }], bag: ['key'], door: 'open', keyEnd: END })
  assert.equal(v.door, 'open')
  assert.equal(v.end, END)
  assert.equal(C.view({}).door, '')
  assert.equal(C.view({}).end, null)
})

test('接线:选项点击交给 carolDoor,结局章经 _carolParas,开门走 /api/xmas-card/item act=open / pass', () => {
  assert.match(read('pages/play/utils/cast-play.js'), /if \(item\.blockKey === 'carol'\) \{ this\.carolDoor\(index\); return; \}/)
  assert.match(read('pages/play/index.js'), /this\._castParas\(this\._carolParas\(items\)\)/)
  const xp = read('pages/play/utils/xmas-play.js')
  assert.match(xp, /c\.door\(n \? 'pass' : 'open'\)/)
  assert.match(xp, /if \(b && b\.door === 'open' && b\.end\) model\.ending = model\.endingShort = b\.end\.title;/)
  assert.match(xp, /d\.carol && \(d\.chapter \|\| \{\}\)\.ending && !this\._chapterReadCursor \? doorParas\(items, d\.carolBag\) : items/)
  assert.match(read('pages/playkit/components/carol-pick/index.js'), /door\(act\) \{ return this\._post\('key', act\)/)
})

test('顶栏背包数含圣诞颂歌的六件', () => {
  const wxml = read('pages/play/index.wxml')
  const n = 'themeBag.counts.items + themeBag.counts.clues + (carolBag.used || 0)'
  assert.ok(wxml.includes('<text class="pbag-n" wx:if="{{' + n + '}}" aria-hidden="true">{{' + n + '}}</text>'))
})
