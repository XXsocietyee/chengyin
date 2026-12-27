'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const { component } = require('../story-page/mount.js')
const { createHost } = require('../../../pages/playrun/story/host.js')
const dice = require('../../../pages/play/utils/dice-run.js').methods()
const plain = require('../../../pages/play/utils/dice-plain.js').methods()
const file = require.resolve('../../../pages/playrun/components/story-side/index.js').slice(0, -3)
const lines = ['甲。', '。', '3.14，……？！...', '乙。'], shown = ['甲', '', lines[2], '乙']
const side = { title: '入口。', lines, reply: '答。', gift: '赠。', ps: ['外部'],
  question: { kit: 'branch', config: { steps: [{ body: '题。', options: [{ id: 7, label: '选。' }] }] } } }
const run = { enabled: true, road: {}, zero: [], place: { afterStop: 1 }, answers: [{ stop: 1, nodeId: 1 }],
  mid: { final: true, ok: true }, echo: [{ stop: 0, text: '选。', after: ['题。'] }], side }
const before = JSON.stringify(run), items = [{ k: 0, kind: 'stopdone', nodeId: 1 }]
const texts = ps => ps.map(p => p.t)

for (const look of ['stardust', 'paper', 'survival', 'cyber']) {
  const page = { ...dice, ...plain, data: { dice: { on: true, look }, chapter: { id: 1 }, chapterParas: items },
    setData(p) { for (const k in p) this.data.dice[k.slice(5)] = p[k] } }
  test(look + '：本章、往章、重铺，保留四行与入口停顿', () => {
    let past = false
    const host = createHost({ set: p => page._diceSet(p), page: { look: () => look, who: () => null, spot: () => null,
      paras: () => past ? [] : items, prior: () => past ? [{ id: 1, items }] : [], chapterId: () => past ? 2 : 1 } })
    const d = page.data.dice, c = component(file, { show: true, look, data: side })
    c.up()
    try {
      assert.deepEqual(texts(c.data.ps), lines)
      for (past of [false, true]) {
        host.run(run)
        const data = past ? d.past.side : d.side.d
        c.setData({ data })
        assert.deepEqual(texts(c.data.ps), shown)
        assert.deepEqual(c.data.m.lines, lines)
        assert.equal(c.data.m.lines.length * 260, 1040)
        assert.deepEqual(data.said, run.echo)
        assert.equal(data.gift, side.gift)
        c.setData({ data: side })
        assert.deepEqual(texts(c.data.ps), lines)
      }
      past = false
      host.run({ ...run, side: { ...side, lines: [' ', '。', '', ' 甲。\n乙。 '] } })
      c.setData({ data: d.side.d })
      assert.deepEqual(texts(c.data.ps), ['', '甲\n乙'])
      c.open(); c.open()
      assert.deepEqual(c.sent.filter(([k]) => k === 'act').map(([, v]) => v.type), ['open-question'])
      page.data.carol = true
      host.run(run)
      c.setData({ data: d.side.d })
      assert.deepEqual(texts(c.data.ps), lines)
      page.data.carol = false
      d.on = false
      const saved = d.side
      host.run({ ...run, side: null })
      assert.equal(d.side, saved)
      assert.equal(JSON.stringify(run), before)
    } finally { c.gone() }
  })
  test(look + '：按钮版只处理叙述，保留题面、回复、标签和点击', () => {
    const p = { ...page, data: { ...page.data, carol: false, dice: { on: true, look } }, _plain: { run }, _diceSpot: () => null }
    const read = () => { p._plainPaint(); return p.data.dice.plain.find(b => b.k === 'side') }
    const b = read()
    assert.deepEqual(texts(b.ps), [...shown, '题。', side.reply, side.gift])
    assert.equal(b.head, side.title)
    let hit
    p._plainDo = value => { hit = value }
    p.onPlainTap({ currentTarget: { dataset: { b: p.data.dice.plain.indexOf(b), i: 0 } } })
    assert.deepEqual(hit, { t: '选。', op: 'side', arg: { optionId: 7 } })
    p._plain.run = { ...run, side: { ...side, lines: ['甲。\n。\n\n乙。'] } }
    assert.deepEqual(texts(read().ps).slice(0, 3), ['甲', '', '乙'])
    p._plain.run = run
    p.data.carol = true
    assert.deepEqual(texts(read().ps), [...lines, '题。', side.reply, side.gift])
    assert.equal(JSON.stringify(run), before)
  })
}
