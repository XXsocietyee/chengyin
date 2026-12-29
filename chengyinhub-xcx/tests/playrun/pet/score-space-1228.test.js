'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { createEnv } = require('./lib/host.js')
const root = require('node:path').resolve(__dirname, '../../..')
const mode = 'pages/playrun/components/run-pet-mode'
const C = require(root + '/' + mode + '/cam.js')
for (const seed of [1, 4]) for (const [w, h] of [[320, 568], [390, 844]]) for (const look of ['stardust', 'paper', 'survival', 'cyber']) {
  test((seed === 1 ? '宠物赢' : '玩家赢') + '比大小两边的点数、落地骰子上方留出气泡和尖角 ' + look + w, async t => {
    const env = createEnv({ root, size: { w, h } })
    const { props } = require(root + '/' + mode + '/demo.js').make({ base: 'x' }).玩_dice
    const inst = env.make(mode + '/index', { ...props, data: { ...props.data, seed }, pet: 'peng', look })
    t.after(() => { inst.destroy(); assert.deepEqual(env.errors, []) })
    const page = inst.self
    const tap = key => assert.ok(inst.tap(inst.find(n => n.at.bindtap === key)[0]))
    await env.clock.wait(1450)
    tap('tapPart')
    await env.clock.wait(400)
    tap('tapBtn')
    assert.notEqual(await env.clock.until(() => page.gs?.st === 'show', 9000), -1)
    for (const ms of [100, 420, 640]) {
      await env.clock.wait(ms)
      const s = page.gs, v = page.g.view(s), cam = page.cam()
      const { say, line } = page.selectComponent('#pet').data
      assert.equal(s.a > s.b, seed === 4)
      assert.ok(line && v.words.length === 2 && v.things.some(e => e.id === 'die'))
      const px = key => Number(say.match(new RegExp(key + ':([-.0-9]+)px'))[1])
      const bottom = h - px('bottom')
      assert.ok(bottom - px('min-height') >= page.data.top + 44)
      // words.js 的字面高 1.16u 加留边，跳起高度 hv²/(2g)。角尖再留 10 px。
      for (const q of v.words) {
        const top = C.px(cam, q.d, q.x, q.u * (1.16 + 16 / 112) + q.hv ** 2 / 68).y
        assert.ok(bottom + 10 <= top, JSON.stringify({ line, bottom, top, id: q.id }))
      }
      assert.ok(bottom + 10 < C.px(cam, -s.die.p[2], s.die.p[0], s.die.p[1] + 3).y)
    }
  })
}
