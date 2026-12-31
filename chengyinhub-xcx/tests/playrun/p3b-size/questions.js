'use strict'
const assert = require('node:assert/strict')
const { contrast } = require('../../../pages/playrun/skins')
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

function moveRow(c, from, to) {
  const model = c.game.model
  const touch = (i, up = false) => {
    const t = { identifier: 1, clientX: c.rect.left + c.rect.width / 2, clientY: c.rect.top + model.at(i).y + 10 }
    return { timeStamp: Date.now(), changedTouches: [t], touches: up ? [] : [t] }
  }
  const id = model.at(from).id
  c.onDown(touch(from))
  c.onDrag(touch(to))
  if (!model.g.hold) throw new Error('没有拖起排序行')
  c.onUp(touch(to, true))
  if (model.g.hold || model.at(to).id !== id) throw new Error('排序没有落到目标行')
}

async function select(kind) {
  const P = SHOT.live, c = P.kid()
  if (kind === 'spell') {
    const t = c.play
    t.tiles.tap(t.model.tiles.findIndex(b => b.t === '渡'))
  } else if (kind === 'match') c.r.m.tap(1)
  else if (kind === 'sorting') c._e.model.tap(0)
  else if (kind === 'order') { window.moveRow(c, 0, 1) }
  else P.tapAt(0)
  await SHOT.run(420)
}

async function answer(ok) {
  const P = SHOT.live, r = window.round
  const input = ok ? r.right : r.wrong
  const c = P.kid()
  if (input.pairs) {
    for (const [a, b] of input.pairs) {
      c.r.m.tap(r.kit.right.findIndex(v => v.id === b))
      c.r.m.tapLeft(r.kit.left.findIndex(v => v.id === a))
      await SHOT.run(500)
    }
    P.s.onGo()
  } else if (input.order) {
    const ids = c.game.model.order()
    for (const [slot, id] of input.order.entries()) {
      const i = ids.indexOf(id)
      if (i === slot) continue
      window.moveRow(c, i, slot)
      ids.splice(slot, 0, ids.splice(i, 1)[0])
      await SHOT.run(500)
    }
    P.s.onGo()
  } else if (input.placement) {
    const m = c._e.model
    for (const row of m.G.L.rows) {
      const x = innerWidth / 2 + (input.placement[row.id] === r.kit.bins[0].id ? -40 : 40)
      if (!m.down([x, (row.y0 + row.y1) / 2])) throw new Error('未点到分类行')
      m.up()
    }
    await SHOT.run(900)
    P.s.onGo()
  } else if (input.picks) {
    for (const text of Object.values(input.picks)) {
      const k = c.play.model.tiles.findIndex(b => b.t === text)
      if (k < 0) throw new Error('找不到字块')
      c.play.tiles.tap(k, true)
      await SHOT.run(500)
    }
    P.s.onGo()
  } else if (r.kit.type === 'branch') P.tapAt(input.index)
  else P.answer(input)
  await SHOT.run(1300)
  const action = P.acts.find(a => a.type === 'kitaction')
  if (!action) throw new Error('没有发出整题提交 ' + P.s.data.phase)
  if (input.order && JSON.stringify(action.payload.detail.order) !== JSON.stringify(input.order)) {
    throw new Error('排序提交顺序与拖放顺序不符')
  }
  if (r.pass) P.set(ok ? r.pass : r.miss)
  else P.judge() // 图和字池没有对应的整题录制，沿用组件样例的反馈。
  await SHOT.run(r.kit.type === 'branch' ? 60 : ok ? 2300 : 850)
  return [P.s.data.phase, !!(P.kit.ended || P.kit.passed || P.kit.solved)]
}

// 只计算有实色背景的按钮。渐变、图片和半透明底色在截图复核。
async function checkInk(page) {
  const buttons = await page.evaluate(() => {
    const hex = rgb => '#' + rgb.match(/\d+/g).map(x => Number(x).toString(16).padStart(2, '0')).join('')
    const rows = []
    for (const el of document.querySelectorAll('.qs__go:not(.is-muted)')) {
      const s = getComputedStyle(el)
      if (s.opacity === '1' && s.backgroundImage === 'none' &&
          s.color.startsWith('rgb(') && s.backgroundColor.startsWith('rgb(')) {
        rows.push([hex(s.color), hex(s.backgroundColor)])
      }
    }
    return rows
  })
  for (const [fg, bg] of buttons) {
    const ratio = contrast(fg, bg)
    console.log('确认键对比度', fg, bg, ratio)
    assert.ok(ratio >= 4.5, '确认键对比度不足 ' + ratio)
  }
}

async function questions({ browser, look, w, h, shot, check }) {
  assert.ok(require('../m5-0/gen').fresh(), '题面源码和仓库生成件不同')
  const { html } = buildPage(__dirname)
  for (const [i, [kind, round]] of Object.entries(rounds).entries()) {
    const view = await openPage(browser, { w, h, scale: 1, mounts: { '/page': html } })
    const p = view.page
    const open = async () => {
      await p.goto(SITE + '/page')
      await p.evaluate('window.moveRow = ' + moveRow.toString())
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
        const clipped = await p.evaluate(() => {
          const a = document.querySelector('.qs__q')
          if (!a || !a.checkVisibility({ opacityProperty: true })) return false
          return a.scrollHeight > a.clientHeight && [a.className, a.scrollHeight, a.clientHeight]
        })
        if (clipped) console.log('题干首屏未完全显示', kind, clipped)
        const overlap = await p.evaluate(() => {
          const a = document.querySelector('.qs__q')
          const b = document.querySelector('.qs__say')
          if (!b || !a || !a.checkVisibility({ opacityProperty: true })) return 0
          const range = document.createRange()
          range.selectNodeContents(a)
          return Math.min(a.getBoundingClientRect().bottom, range.getBoundingClientRect().bottom) - b.getBoundingClientRect().top
        })
        assert.ok(overlap <= 0, '提示与题干交叠 ' + overlap)
      })
      await check([w, kind, 'selected'], async () => {
        await open()
        await p.evaluate(select, kind)
        await save('selected')
        await checkInk(p)
      })
      for (const ok of round.wrong ? [false, true] : [true]) {
        await check([w, kind, ok], async () => {
          await open()
          const [phase, result] = await p.evaluate(answer, ok)
          await save(ok ? 'right' : 'wrong')
          await checkInk(p)
          assert.equal(result, ok)
          if (kind === 'story') {
            assert.equal(await p.evaluate(async () => {
              await SHOT.run(2300)
              return !!SHOT.live.done
            }), true)
          }
          assert.ok((ok ? ['right', 'read', 'fly'] : ['wrong', 'play']).includes(phase), phase)
        })
      }
      assert.deepEqual(view.errors, [])
    } finally { await view.close() }
  }
}
module.exports = { questions, rounds, moveRow }
