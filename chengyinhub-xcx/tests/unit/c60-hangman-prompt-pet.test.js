'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { createEnv } = require('../playrun/pet/lib/host')
const { text } = require('../playrun/pet/lib/wxml')
const { pickPlayKit } = require('../../pages/play/utils/playkit-view')
const { hangmanStationText } = require('../../pages/play/utils/playkit-questo')
const { BOX } = require('../../pages/playrun/components/run-pet/core')
const { SIZE } = require('../../pages/playrun/components/run-pet/pets')

const root = path.resolve(__dirname, '../..')
const css = require('node:fs').readFileSync(path.join(root, 'pages/playkit/components/playkit-hangman/index.wxss'), 'utf8')
const seat = css.match(/\.hm__pet\s*\{([^}]+)\}/)[1]
const w = Number(seat.match(/width:\s*(\d+)px/)[1])
const h = Number(seat.match(/height:\s*(\d+)px/)[1])

function open(props = {}, segment = {}, node = {}) {
  const env = createEnv({ root })
  const hangman = { slots: [{ i: 0, kind: 'BLANK' }], ...segment }
  const kit = pickPlayKit({ version: 1, playKit: { hangman } })
  Object.assign(kit, hangmanStationText(kit, node))
  const host = env.make('pages/playkit/components/playkit/index', { modern: true, show: false, kit, ...props })
  const child = [...host.kids.values()].find(k => k.tag === 'cy-playkit-hangman')
  const c = child.self
  c.selectOwnerComponent = () => host.self
  host.props({ show: true })
  const button = name => child.find(n => n.at.bindtap === name)[0]
  const titles = () => child.find(n => n.at.class?.split(' ').includes('hm__q')).map(text)
  const miss = () => {
    c.onInput({ detail: { value: String(kit.slots.length) } })
    child.tap(button('onSubmit'))
    host.props({ kit: { ...kit, version: 2, wrongFeedback: String(kit.version) } })
  }
  return { env, host, child, c, kit, button, titles, miss }
}

test('C02 题干原句与帮助独立，站点回填不改旧版标题和完成反馈', () => {
  const prompt = Object.keys(SIZE).map((_, i) => String(i)).join('\n')
  const station = prompt.replace(/\n/g, '-')
  const howto = prompt.replace(/\n/g, ' ')
  for (const dice of [false, true]) {
    const node = { question: station, advancedConfig: { hangman: { enabled: true, prompt: dice ? prompt : station } } }
    const run = open({ dice }, { prompt: dice ? ' ' : prompt, howto }, node)
    assert.deepEqual(run.titles(), [prompt])
    assert.equal(run.kit.title, station)
    assert.ok(!run.child.text().includes(howto))
    run.child.tap(run.button('onToggleHowto'))
    assert.ok(run.child.text().includes(howto))
    assert.deepEqual(run.titles(), [prompt])
    run.host.props({ kit: { ...run.kit, solved: true, version: 2 } })
    assert.deepEqual(run.titles(), [prompt])
    run.host.destroy()
  }
  for (const props of [{ modern: false }, { carol: true }]) {
    const run = open(props, { prompt, howto }, { question: station })
    assert.deepEqual(run.titles(), [station])
    run.host.destroy()
  }
  const empty = open({}, { howto })
  assert.deepEqual(empty.titles(), [])
  empty.host.destroy()
})

test('C02 先缩到实际容器再居中，五只宠物的完整画布与脚下阴影都留在独立行内', async () => {
  assert.doesNotMatch(seat, /transform|overflow:\s*hidden/)
  assert.match(css, /\.hm__reply\s*\{[^}]*flex-direction:\s*column/)
  for (const pet of Object.keys(SIZE)) for (const reduced of [false, true]) {
    const { env, host, child, c, kit, button, miss } = open({ dice: reduced, reduced })
    host.self.selectOwnerComponent = () => ({ data: { dice: { pet } } })
    miss()
    await env.clock.tick(0)
    const actor = c.selectComponent('#missPet')
    assert.equal(actor.data.pet, pet)
    // 宿主不计算父级布局。模拟首帧以窗口建画布，随后按 WXSS 行宽高回报测量值。
    env.size = { w, h }
    await env.clock.wait(40)
    assert.deepEqual(env.clock.errors, [])
    assert.equal(actor._core.actor.want, 'sad')
    assert.equal(actor._core.actor.posed, reduced)
    const [, x, y, scale] = actor.data.move.match(/translate\(([\d.]+)px,([\d.]+)px\).*scale\(([\d.]+)\)/).map(Number)
    assert.equal(x, w / 2)
    for (const k of [scale, 1]) {
      assert.ok(x >= BOX.x * k && x + (BOX.w - BOX.x) * k <= w)
      assert.ok(y >= BOX.y * k && y + (BOX.h - BOX.y) * k <= h)
    }
    const [reply] = child.find(n => n.at.class === 'hm__reply')
    assert.deepEqual(reply.kids.map(n => n.at.class), ['hm__pet', 'hm__line'])
    assert.equal(text(reply.kids[1]), String(kit.version))
    child.tap(button('onClearAll'))
    assert.equal(child.find(n => n.tag === 'run-pet').length, 0)
    assert.equal(c.data.typedText, '')
    host.destroy()
  }
})

test('C02 判错后马上清空，不在下一帧放回宠物', async () => {
  const { env, host, child, button, miss } = open()
  miss()
  await env.clock.tick(1)
  child.tap(button('onClearAll'))
  await env.clock.wait(50)
  assert.deepEqual(env.clock.errors, [])
  assert.equal(child.find(n => n.tag === 'run-pet').length, 0)
  host.destroy()
})
