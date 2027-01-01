'use strict'

// 让题组件自己组装整题提交，再对照服务器录制。浏览器和 Node 走同一段操作。
async function submitWrong(P, kind, wrong, advance) {
  if (!P.s.data.q.modern || P.s.data.kind !== kind) throw Error('题型或版本不符 ' + P.s.data.kind)
  const c = P.kid()
  if (kind === 'image') {
    c.onPick({ currentTarget: { dataset: { i: wrong.index } } })
  } else if (kind === 'match') {
    for (const [a, b] of wrong.pairs) {
      c.r.m.tap(P.kit.right.findIndex(v => v.id === b))
      c.r.m.tapLeft(P.kit.left.findIndex(v => v.id === a))
      await advance(500)
    }
  } else {
    const m = c._e.model
    for (const row of m.G.L.rows) {
      const x = P.s.data.f.w / 2 + (wrong.placement[row.id] === P.kit.bins[0].id ? -40 : 40)
      if (!m.down([x, (row.y0 + row.y1) / 2])) throw Error('未选中分类行')
      m.up()
    }
  }
  await advance(900)
  P.s.onGo()
  await advance(1300)
}
module.exports = { submitWrong }
