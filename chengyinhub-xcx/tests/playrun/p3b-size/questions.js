'use strict'
const assert = require('node:assert/strict')
const { pickPlayKit } = require('../../../pages/play/utils/playkit-view')
const { KITS } = require('../m5-0/kits')
const { buildPage } = require('../../../scripts/dice-shot/page')
const { openPage, SITE } = require('../../../scripts/dice-shot/browser')

// 只取合成主题回归记录中的 playKit，不下发 SQL、身份或地图数据。
const logs = [1, 2, 3].flatMap(i => require('../../../../contract/dice-run/regress/golden/kits' + i + '.json'))
function replay(name, wrong, right) {
  const read = step => {
    const row = logs.find(r => r.step.endsWith(' ' + name + ' ' + step))
    assert.ok(row?.text.startsWith('200 '))
    return pickPlayKit(JSON.parse(row.text.slice(4)).data)
  }
  return { kit: read('打开'), wrong, right, miss: wrong && read('答错'), pass: read('答对') }
}
const rounds = {
  choice: replay('qaPick', { index: 0 }, { index: 2 }),
  image: KITS.image,
  spell: KITS.spell,
  order: replay('sort', { order: ['d', 'c', 'b', 'a'] }, { order: ['a', 'c', 'b', 'd'] }),
  match: replay('match', { pairs: [['a', 'z'], ['b', 'y'], ['c', 'x']] }, { pairs: [['a', 'x'], ['b', 'y'], ['c', 'z']] }),
  sorting: replay('classify', { placement: { a: 'm', b: 'p', c: 'm', d: 'p' } }, { placement: { a: 'p', b: 'm', c: 'p', d: 'm' } }),
  story: replay('branch', null, { index: 0 })
}
const pets = ['peng', 'mian', 'mashu', 'douya', 'gudu']

async function select(kind) {
  const P = SHOT.live, c = P.kid()
  if (kind === 'spell') {
    const t = c.play
    t.tiles.tap(t.model.tiles.findIndex(b => b.t === '渡'))
  } else if (kind === 'match') c.r.m.tap(1)
  else if (kind === 'sorting') c._e.model.tap(0)
  else if (kind === 'order') { c.game.model.tap(0); c.game.model.tap(1) }
  else P.tapAt(0)
  await SHOT.run(420)
}

async function answer(ok) {
  const P = SHOT.live, r = window.round
  if (!P.acts.some(a => a.type === 'kitaction')) P.answer(ok ? r.right : r.wrong)
  await SHOT.run(160)
  const action = P.acts.find(a => a.type === 'kitaction')
  if (!action) throw new Error('没有发出整题提交 ' + P.s.data.phase)
  if (r.pass) P.set(ok ? r.pass : r.miss)
  else P.judge() // 图和字池没有对应的整题录制，沿用组件样例的反馈。
  await SHOT.run(ok ? 2300 : 850)
  return [P.s.data.phase, !!(P.kit.ended || P.kit.passed || P.kit.solved)]
}

async function questions({ browser, look, w, h, shot, check }) {
  assert.ok(require('../m5-0/gen').fresh(), '题面源码和仓库生成件不同')
  const { html } = buildPage(__dirname)
  for (const [i, [kind, round]] of Object.entries(rounds).entries()) {
    const view = await openPage(browser, { w, h, scale: 1, mounts: { '/page': html } })
    const p = view.page
    const open = async () => {
      await p.goto(SITE + '/page')
      const phase = await p.evaluate(async ({ round, ...config }) => {
        window.CHROME_BOX = { bar: 47, top: 51, safe: 34 }
        window.round = round
        await SHOT.open(config)
        await SHOT.to(3000)
        return [SHOT.live.s.data.phase, SHOT.live.s.data.kind]
      }, { look, w, h, scene: kind, round, pal: 'default', pet: pets[i % pets.length], reduced: true })
      assert.deepEqual(phase, ['play', kind === 'choice' && look === 'survival' ? 'choice-dot' : kind])
    }
    const save = suffix => shot(p, kind + '-' + suffix, '.qs', '.qs__go,.qs__back,.qs__hint,.rp__say')
    try {
      await check([w, kind, 'start'], async () => {
        await open()
        await save('open')
        const hint = await p.evaluate(async () => {
          const P = SHOT.live
          P.s.onHint()
          P.hints = ['仔细看看柜台上的标记。']
          P.put()
          await SHOT.run(500)
          return P.s.data.st.msg
        })
        await save('hint')
        assert.ok(hint)
      })
      await check([w, kind, 'selected'], async () => {
        await open()
        await p.evaluate(select, kind)
        await save('selected')
      })
      for (const ok of round.wrong ? [false, true] : [true]) {
        await check([w, kind, ok], async () => {
          await open()
          const [phase, result] = await p.evaluate(answer, ok)
          await save(ok ? 'right' : 'wrong')
          assert.equal(result, ok)
          assert.ok((ok ? ['right', 'read', 'fly'] : ['wrong', 'play']).includes(phase), phase)
        })
      }
      assert.deepEqual(view.errors, [])
    } finally { await view.close() }
  }
}
module.exports = { questions, rounds }
