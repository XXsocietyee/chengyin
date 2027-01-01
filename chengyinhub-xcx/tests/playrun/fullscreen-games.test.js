'use strict'

const assert = require('node:assert/strict')
const test = require('node:test')
const samples = require('../../../contract/dice-run/samples.json')
const { KITS } = require('./m5-0/kits.js')
const { Machine } = require('../../pages/playrun/components/q-shell/machine.js')
const layout = require('../../pages/playrun/components/q-shell/layout.js')
const flow = require('../../pages/playrun/components/run-stage/engine/flow.js')
const fields = require('../../pages/playrun/components/run-ball/engine/fields.js')
const { layout: ballLayout } = require('../../pages/playrun/components/run-ball/engine/layout.js')
const petGames = require('../../pages/playrun/components/run-pet-mode/games/index.js')
const { createGame } = require('../../pages/playrun/components/run-ball/engine/game.js')

const widths = [320, 366, 430]
const modes = [false, true]
const options = KITS.choice.kit.options
const table = {
  columns: ['编号', '选项'],
  rows: options.map(o => ({ id: o.id, cells: [o.id, o.t] })),
}

// 只取仓库已有的题面和操作。测试到发出请求为止，不产生判题回执。
const questions = {
  ...KITS,
  table: { ...KITS.choice, kit: { ...KITS.choice.kit, table } },
  multi: { ...KITS.choice, kit: { ...KITS.choice.kit, multi: true }, right: { indexes: [0, 1] } },
}

for (const [name, q] of Object.entries(questions)) {
  const kind = { hangman: 'spell', multi: 'choice' }[name] || name
  const answer = name === 'match' ? { pairs: q.answer }
    : name === 'sorting' ? { placement: q.answer.placement } : q.right

  let incomplete = {}
  if (kind === 'match') incomplete = { pairs: answer.pairs.slice(0, -1) }
  if (kind === 'order') incomplete = { order: answer.order.slice(1) }
  if (kind === 'spell') incomplete = { picks: { 0: answer.picks[0] } }
  if (kind === 'sorting') incomplete = { placement: Object.fromEntries(Object.entries(answer.placement).slice(1)) }

  test(name + ' 未做完不判，连按只发一份，关题后重进可操作', () => {
    const m = Machine()
    for (const reduced of modes) {
      const params = { kit: q.kit, look: q.look, reduced }
      assert.ok(m.open(params, 100))
      assert.equal(m.view().kind, kind)
      assert.equal(m.view().ph, reduced ? 'play' : 'enter')
      m.entered(200)
      assert.equal(m.answer(incomplete, 210), false)
      assert.equal(m.view().ph, 'play')
      assert.equal(m.view().wrongs, 0)
      assert.ok(!m.drain().some(e => e.t === 'act'))
      m.answer(answer, 220)
      m.answer(answer, 221)
      const acts = m.drain().filter(e => e.t === 'act')
      assert.equal(acts.length, 1)
      assert.equal(acts[0].type, 'kitaction')
      assert.equal(m.view().ph, 'judging')
      m.close(230)
      m.update(params, 240)
      m.tick(20000)
      assert.equal(m.view().ph, 'closed')
      assert.ok(!m.drain().some(e => e.t === 'act'))
    }
  })
}

for (const w of widths) {
  test(w + ' 宽的题壳为手势区和回复留位置', () => {
    for (const safe of [0, 34]) {
      const f = layout.frame({ w, h: 814, safe }, { contentTop: 88, actionTop: 44, actionRight: 96 })
      assert.ok(f.goTop + f.goH <= f.h - safe)
      for (const text of [KITS.choice.ok, KITS.image.no, KITS.order.ok]) {
        const h = 24 * layout.rowsOf(text, w - 2 * f.side, 16)
        const box = layout.read(f, { x: 0, y: 0, w, h: f.h / 2 }, h)
        assert.ok(box.textTop + h <= f.goTop)
        assert.ok(box.textMax >= h)
      }
    }
  })
}

for (const [name, what] of [['没心了', 'hp'], ['没体力了', 'sta']]) {
  test(name + ' 重进走恢复球，未收到回执不恢复，离场不重发', () => {
    for (const reduced of modes) {
      const run = samples[name]
      const start = flow.next(flow.create({ reduced }), { type: 'begin' })
      const scene = flow.next(start.state, { type: 'answer', id: start.ask.id, res: { ok: true, run } })
      assert.ok(scene.view.parts.some(p => p.name === 'run-ball'))
      const job = fields.job(run)
      assert.equal(job.what, what)
      for (const w of widths) {
        const lay = ballLayout(w, 814, 2, job)
        const sent = []
        const emit = (event, data) => {
          if (event === 'act') sent.push(data)
        }
        const game = createGame({ job, lay, reduced, seed: 7, emit })
        game.giveUp() // 感应不可用，改用点按
        for (let i = 0; i < 3000 && game.phase === 'play'; i++) {
          if (i % 12 === 0) game.tap()
          game.tick(16)
          if (game.now < job.wait && sent.length) assert.fail('提前发出了恢复请求')
        }
        assert.equal(game.left, 0)
        const until = Math.max(game.now + 500, job.wait)
        const frames = Math.ceil((until - game.now) / 16)
        for (let i = 0; i < frames; i++) game.tick(16)
        assert.equal(game.phase, 'wait')
        assert.equal(game.stat, null)
        assert.deepEqual(sent, [{ type: 'heal', payload: { what, seq: run.heals[what], ball: 1 } }])
        game.quit(true)
        for (let i = 0; i < 1000; i++) game.tick(16)
        assert.equal(sent.length, 1)
      }
    }
  })
}

test('宠物模式分包加载前后入口一致，首次输入与重进相互隔离', async () => {
  const sample = samples['宠物模式，走向一扇门'].leg
  const ids = petGames.list()
  const legs = ids.map(play => ({ ...sample, play }))
  for (const leg of legs) assert.ok(petGames.can(leg), leg.play)
  const games = await petGames.load()
  assert.deepEqual(games.list().slice().sort(), ids.slice().sort())

  for (const leg of legs) {
    const game = petGames.get(leg.play)
    assert.ok(petGames.can(leg), leg.play)
    for (const w of widths) {
      for (const reduced of modes) {
        const opts = { leg, seed: 3, w, h: 814, reduced }
        const start = game.start(opts)
        const before = JSON.stringify(start)
        let state = game.step(start, 2000)
        const view = game.view(state)
        const x = w / 2
        let events
        if (view.btn && view.btn.hold) events = [{ type: 'hold', on: true }, { type: 'hold', on: false }]
        else if (view.btn) events = [{ type: 'btn' }]
        else if (view.options && view.options.length) events = [{ type: 'pick', i: 0 }]
        else events = [{ type: 'down', x, y: 440 }, { type: 'move', x: x + 26, y: 386 }, { type: 'up', x: x + 26, y: 386 }]

        let changed = false
        for (const event of events) {
          const prev = JSON.stringify(state)
          state = game.input(state, event)
          if (JSON.stringify(state) !== prev) changed = true
          state = game.step(state, 160)
        }
        const label = [leg.play, w, reduced].join('/')
        assert.ok(changed, label)
        assert.equal(JSON.stringify(start), before, label)
        assert.equal(JSON.stringify(game.start(opts)), before, label)
      }
    }
  }
})
