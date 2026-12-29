'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { createEnv } = require('./lib/host.js')
const { fake } = require('../sound-q/fake.js')
const root = require('node:path').resolve(__dirname, '../../..')

async function scene(t, state) {
  const env = createEnv({ root }), f = fake(), ctx = f.wx.createWebAudioContext()
  f.state = state
  env.wx.createWebAudioContext = () => ctx
  const audio = env.require(root + '/pages/playrun/story/quiz-sound.js')
  const page = { data: { themeBgmOn: true, dice: { look: 'stardust' } },
    toggleSound() { this.data.themeBgmOn = !this.data.themeBgmOn } }
  audio.into(page)
  const mode = 'pages/playrun/components/run-pet-mode'
  const { props } = require(root + '/' + mode + '/demo.js').make({ base: '' }).远
  const inst = env.make(mode + '/index', { ...props, pet: 'peng', look: 'stardust' })
  t.after(() => { inst.destroy(); audio.left(page); assert.deepEqual(env.errors, []) })
  await env.clock.wait(1800)
  const tap = () => inst.tap(inst.find(n => n.at.bindtouchstart === 'onDown')[0], { x: 335, y: 353 })
  return { f, ctx, tap, page, inst, audio }
}

test('iOS 首次点地恢复被拒，没排旧音，也不吞下一次有效点按', async t => {
  const { f, tap } = await scene(t, 'suspended')
  tap()
  await Promise.resolve()
  assert.equal(f.resumed, 1)
  assert.equal(f.starts.length, 0)
  f.state = 'running'
  tap()
  assert.deepEqual(f.notes().map(n => n.hz), [440])
})

for (const action of ['resume', 'mute', 'hide', 'page hidden', 'exit', 'new tap']) {
  test('iOS 音频中断后等待恢复，旧回调不能叠响 ' + action, async t => {
    const { f, ctx, tap, page, inst, audio } = await scene(t, 'interrupted')
    let done
    ctx.resume = () => new Promise(resolve => { done = resolve })
    tap()
    assert.equal(typeof done, 'function')
    assert.equal(f.starts.length, 0)
    if (action === 'mute') { page.toggleSound(); page.toggleSound() }
    if (action === 'hide') { inst.page('hide'); inst.page('show') }
    if (action === 'page hidden') page._themeHidden = true
    if (action === 'exit') audio.left(page)
    f.state = 'running'
    if (action === 'new tap') tap()
    done()
    await Promise.resolve()
    assert.deepEqual(f.notes().map(n => n.hz), ['resume', 'new tap'].includes(action) ? [440] : [])
  })
}
