'use strict'
const assert = require('node:assert/strict')
const { back } = require('../m5-0/back')
const { check: inspect } = require('../sizes/rules')

const canvasSelector = 'canvas.rp__cv,.rp__cv canvas'
function marks(steps) {
  return steps.flatMap((step, index) => step.shot ? [{ index, label: step.shot }] : [])
}

module.exports = async ({ check, scene, shot, look, X }) => {
  if (look === 'paper') await check('choice-result', async () => {
    const { kit, pass, modern } = require('./replay').replay()
    await scene(__dirname, 'choice-result', 'peng', async p => {
      await p.evaluate(back(look, 'default'))
      const data = await p.evaluate(async pass => {
        BACK(document.querySelector('#phone'))
        await SHOT.to(4000)
        const P = SHOT.live
        if (!P.s.data.q.modern) throw Error('未进入新版答题')
        P.kid().onPick({ currentTarget: { dataset: { i: 2 } } })
        await SHOT.to(4650)
        if (P.acts.length) throw Error('确认前已提交')
        P.s.onGo()
        await SHOT.to(6650)
        if (P.acts.length !== 1 || P.acts[0].payload.detail.optionId !== pass.lastOptionId) throw Error('提交与回执不符')
        P.set(pass)
        await SHOT.to(12050)
        if (!P.s.data.st.read || !P.s.data.view.show) throw Error('未显示结算')
        return P.measure()
      }, pass)
      const bad = inspect(data)
      await shot(p, 'choice-result', { ...data, bad })
      assert.ok(data.pet && !data.blind, '未读到宠物像素')
      const next = data.btns.find(b => b.name === '继续' && !b.off)
      assert.ok(next && next.pet === 0, JSON.stringify(next))
      assert.deepEqual(bad, [])
    }, { kit, modern })
  })
  for (const kind of ['image', 'match', 'sorting']) await check(kind + '-wrong', async () => {
    const { kit, modern, wrong, miss } = require('./replay').wrongRound(kind)
    await scene(__dirname, kind + '-wrong', 'peng', async p => {
      await p.evaluate(back(look, 'default'))
      const detail = await p.evaluate(async ({ kind, wrong }) => {
        BACK(document.querySelector('#phone'))
        const P = SHOT.live
        await P.advance(4000)
        await P.submitWrong(P, kind, wrong, P.advance)
        if (P.acts.length !== 1) throw Error('整题提交次数不符')
        return P.acts[0].payload.detail
      }, { kind, wrong })
      if (kind === 'image') assert.equal(detail.optionId, miss.lastOptionId)
      else assert.deepEqual(detail, wrong)
      const data = await p.evaluate(async miss => {
        const P = SHOT.live
        P.set(miss)
        await P.advance(1900)
        const { receipt } = P.s.data
        if (!receipt.seq || receipt.ok !== false) throw Error('未收到答错回执')
        return P.measure()
      }, miss)
      const bad = inspect(data)
      await shot(p, kind + '-wrong', { ...data, bad })
      assert.deepEqual(bad, [])
    }, { kit, modern })
  })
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
    const result = await p.evaluate(selector => {
      const el = document.querySelector('.rp__say')
      const c = document.querySelector(selector)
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
    }, canvasSelector)
    await shot(p, 'pet-' + pet, result)
    assert.ok(result.ink && !result.overlap && result.inside && !result.clipped, JSON.stringify(result))
  }))
  for (const name of ['体力归零', '摇着']) await check(name, () => scene(X + '/pages/playrun/components/run-ball', name, 'peng', async p => {
    const steps = await p.evaluate(key => SHOT.info(key).steps, name)
    const label = name === '摇着' ? '摇着' : '开场'
    assert.deepEqual(marks(steps), [{ index: steps.length - 1, label }])
    await p.evaluate(async count => {
      for (let i = 0; i < count; i++) await SHOT.step(i)
    }, steps.length - 1)
    assert.ok(await p.locator('.rb--on #ball canvas').isVisible())
    await shot(p, 'ball-' + name, { label })
  }))
}
module.exports.marks = marks
