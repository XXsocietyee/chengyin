'use strict'
const assert = require('node:assert/strict')
const { back } = require('../m5-0/back')
const { check: inspect } = require('../sizes/rules')

module.exports = async ({ check, scene, shot, look, X }) => {
  const pets = ['peng', 'douya', 'gudu', 'mashu', 'mian']
  const kinds = [look === 'paper' ? 'choice' : 'choice-dot', 'image', 'order', 'match', 'sorting', 'spell', 'story']
  for (const [i, kind] of kinds.entries()) {
    const pet = pets[i % pets.length]
    await check(kind, () => scene(__dirname, kind, pet, async p => {
      const issues = []
      await p.evaluate(back(look, 'default'))
      await p.evaluate(async () => {
        BACK(document.querySelector('#phone'))
        await SHOT.to(4000)
      })
      const save = async phase => {
        const data = await p.evaluate(() => SHOT.live.measure())
        const bad = inspect(data)
        if (bad.length) issues.push([phase, bad])
        await shot(p, kind + '-' + phase, { pet, ...data, bad })
      }
      await save('1-open')
      await p.exposeFunction('selected', () => save('2-pick'))
      if (kind !== 'story') {
        await p.evaluate(async () => {
          const P = SHOT.live
          const hp = P.st.run.stat.hp
          await P.tryOne(false, true)
          if (P.st.run.stat.hp >= hp) throw Error('答错没有扣心')
          await SHOT.to(SHOT.t + 1900)
        })
        await save('3-wrong')
        await p.evaluate(() => SHOT.to(SHOT.t + 3100))
      }
      await p.evaluate(() => SHOT.live.hint())
      await save('4-hint')
      await p.evaluate(async story => {
        await SHOT.to(SHOT.t + 4200)
        await SHOT.live.tryOne(true, story)
        await SHOT.live.doneReading()
        await SHOT.to(SHOT.t + 2200)
      }, kind === 'story')
      await save('5-result')
      assert.deepEqual(issues, [])
    }))
  }
  for (const pet of pets) await check(pet, () => scene(X + '/pages/playrun/components/run-pet', 'quiz-long', pet, async p => {
    await p.evaluate(async () => { await SHOT.step(0); await SHOT.to(1500) })
    const result = await p.evaluate(() => {
      const el = document.querySelector('.rp__say')
      const c = document.querySelector('.rp__cv')
      if (!el || !c) throw Error('没有宠物或气泡')
      const r = el.getBoundingClientRect(), b = c.getBoundingClientRect()
      const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
      let ink = 0, overlap = 0
      for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
        if (data[4 * (y * c.width + x) + 3] < 140) continue
        ink++
        const u = b.x + x * b.width / c.width, v = b.y + y * b.height / c.height
        if (u >= r.left && u < r.right && v >= r.top && v < r.bottom) overlap++
      }
      return { ink, overlap, inside: r.left >= 0 && r.right <= innerWidth && r.top >= 47 && r.bottom <= innerHeight - 34,
        clipped: el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1 }
    })
    await shot(p, 'pet-' + pet, result)
    assert.ok(result.ink && !result.overlap && result.inside && !result.clipped, JSON.stringify(result))
  }))
  for (const name of ['体力归零', '摇着']) await check(name, () => scene(X + '/pages/playrun/components/run-ball', name, 'peng', async p => {
    await p.evaluate(async key => {
      const steps = SHOT.info(key).steps
      for (let i = 0; i < steps.length; i++) await SHOT.step(i)
    }, name)
    await shot(p, 'ball-' + name)
  }))
}
