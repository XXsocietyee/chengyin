'use strict'
const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')
const { createEnv } = require('../pet/lib/host')
const { SHOTS } = require('../../../scripts/shot-matrix')
const root = path.resolve(__dirname, '../../..')
const read = file => fs.readFileSync(path.join(root, 'pages/playkit/components', file), 'utf8')

test('全屏分类最后一张仍能拿回，只有分好了才能提交，连点只交一次', async t => {
  const env = createEnv({ root })
  const kit = SHOTS.find(s => s.data?.kit?.type === 'classify').data.kit
  const shell = env.make('pages/playkit/components/playkit/index', { show: true, modern: true, kit })
  t.after(() => shell.destroy())
  const child = [...shell.kids.values()].find(c => c.tag === 'cy-playkit-classify')
  child.self.selectOwnerComponent = () => shell.self
  const buttons = name => child.find(n => (n.at.bindtap || n.at.catchtap) === name)
  const sent = () => shell.events.filter(e => e.n === 'kitaction' && e.d.action === 'submit')
  child.self.onSubmit()
  assert.equal(sent().length, 0)
  for (const item of kit.items) {
    child.tap(buttons('onDropTop')[0])
    await env.clock.wait(50)
    assert.equal(sent().length, 0, item.id)
  }
  assert.equal(buttons('onSubmit').length, 1)
  child.tap(buttons('onTakeBack')[0])
  assert.equal(buttons('onSubmit').length, 0)
  child.tap(buttons('onDropTop')[1])
  assert.equal(sent().length, 0)
  child.tap(buttons('onSubmit')[0])
  child.tap(buttons('onSubmit')[0])
  assert.equal(sent().length, 1)
  assert.equal(Object.keys(sent()[0].d.detail.placement).length, kit.items.length)
  assert.equal(child.self.data.verdict, '')
  child.tap(buttons('onTakeBack')[0])
  assert.equal(child.self.data.placed, kit.items.length, '回执未到不能改掉本次提交')
  child.props({ failureSeq: 1 })
  child.tap(buttons('onTakeBack')[0])
  assert.equal(child.self.data.placed, kit.items.length - 1)
})

test('相册全屏手势层已固定，内部台面跟着它定位', () => {
  assert.match(read('play-stage/index.wxss'), /position:\s*var\(--pk-stage-pos, fixed\)/)
  assert.match(read('playkit-album/index.wxml'), /fullPlay && _sky \? 'album__stage k--sky'/)
  assert.match(read('playkit-album/index.wxss'), /\.album__stage\.k--sky\s*\{[^}]*--pk-stage-pos:\s*absolute/)
})

test('指认整屏安卓 Skyline 的线索、确认、结论不在固定台面里再套 fixed', () => {
  const css = read('playkit-accusation/index.wxss')
  const view = read('playkit-accusation/index.wxml')
  assert.equal((view.match(/ac-cf--full/g) || []).length, 2)
  for (const part of ['.ac-cf--full.k--sky', '.ac--full.k--sky .ac__end']) {
    assert.ok(css.includes(part))
    assert.match(css.slice(css.indexOf(part)).split('}')[0], /position:\s*absolute/)
  }
})
