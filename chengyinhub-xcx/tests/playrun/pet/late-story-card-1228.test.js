'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { createEnv } = require('./lib/host.js')
const root = require('node:path').resolve(__dirname, '../../..')

test('章节数据晚到时，角宠、收起钮和点击位置与直接进故事一致', async t => {
  const env = createEnv({ root })
  const mount = storyCard => {
    const pet = env.make('pages/playrun/components/run-pet/index', { show: true, pet: 'peng', storyCard })
    t.after(() => pet.destroy())
    return pet
  }
  const late = mount(false)
  const direct = mount(true)
  await env.clock.wait(180)
  const style = pet => pet.find(n => /\brp__pet\b/.test(n.at.class))[0].at.style
  assert.notEqual(style(late), style(direct))
  late.props({ storyCard: true })
  await env.clock.wait(180)
  assert.equal(style(late), style(direct))
  assert.deepEqual(late.self.box(), direct.self.box())
  const fold = pet => pet.tap(pet.find(n => n.at.catchtap === 'onFold')[0])
  fold(late)
  fold(direct)
  await env.clock.wait(500)
  assert.equal(late.self.data.tucked, true)
  assert.equal(style(late), style(direct))
})
