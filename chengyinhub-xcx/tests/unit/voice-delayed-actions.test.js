'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { createRequire } = require('node:module')

function pending(name, selector, xml) {
  const source = require.resolve('../../pages/play/utils/' + name)
  const own = createRequire(source)
  const load = id => own(id)
  const mod = { exports: {} }
  const requests = []
  load.async = id => new Promise(resolve => requests.push(() => resolve(own(id))))
  new Function('require', 'module', 'exports', readFileSync(source, 'utf8'))(load, mod, mod.exports)
  const tap = readFileSync(own.resolve(xml), 'utf8').match(selector)[1]
  const page = {
    ...mod.exports.methods(assert.fail),
    data: { ...structuredClone(mod.exports.data), lookOn: true, hudChar: { state: 'ok' } },
    _hudCard: { attributes: [{ stateKey: 'hp', label: '生命', percent: 60, value: 3, max: 5 }] },
    _isPlayAccountCurrent: () => true,
    setData(patch) { Object.assign(this.data, patch) },
    refreshThemeBackpack() { return true }
  }
  return { page, tap: () => page[tap](), async release() {
    await Promise.resolve()
    assert.equal(requests.length, 1)
    requests[0]()
  } }
}

for (const leave of [false, true]) {
  test('角色卡取包时连点共用一次加载，离页后不补开 ' + leave, async () => {
    const { page, tap, release } = pending('play-hud-overlays',
      /bindtap="(\w+)" aria-role="button" aria-label="我的角色"/, '../play-tools.wxml')
    const done = Promise.all([tap(), tap()])
    assert.equal(page.data.charOv.show, false)
    page._playDisposed = leave
    await release()
    await done
    assert.equal(page.data.charOv.show, !leave)
    if (!leave) assert.equal(page.data.charOv.view.pop.bars[0].v, 3)
  })

  test('背包取包时连点和同一拾取排队，离页后不补发 ' + leave, async () => {
    const { page, tap, release } = pending('theme-backpack',
      /id="storyBag"[^\n]*?bindtap="(\w+)"/, '../index.wxml')
    const gain = () => page.addPickupSurprise({ id: 'b' }, { rng: () => 0 })
    const done = Promise.all([tap(), gain(), tap(), gain()])
    assert.equal(page.data.themeBackpackOpen, false)
    page._playDisposed = leave
    await release()
    const [, first, , second] = await done
    assert.equal(page.data.themeBackpackOpen, !leave)
    assert.equal(Boolean(first), !leave)
    assert.ok(!second)
    assert.equal(page.data.themeBag.items.filter(item => item.id === 'b').length, leave ? 0 : 1)
  })
}
