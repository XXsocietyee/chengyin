'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { phone, FROM } = require('../feel/phone')
const { run } = require('../m5-0/kits')

for (const name of ['image', 'match', 'sorting', 'spell']) test(name + ' 取不到 GL，原生节点空出一拍才挂二维', async t => {
  const p = phone(16)
  t.after(p.free)
  const query = p.env.query
  let lost, gone, flat, old
  p.env.query = owner => {
    const q = query(owner), exec = q.exec
    q.exec = cb => exec(rows => {
      for (const row of rows) if (row?.node) {
        const cv = row.node, get = cv.getContext
        cv.getContext = type => {
          if (type === 'webgl') { lost = p.now(); old = cv; return null }
          return get(type)
        }
      }
      if (cb) cb(rows)
    })
    return q
  }
  p.open(name, FROM, 'paper', { modern: true })
  for (let n = 0; n < 400; n++) {
    await p.go(10)
    if (lost == null) continue
    const tags = p.env.find(p.kid(), n => n.tag === 'canvas').map(x => x.n.at.type)
    if (!tags.length) gone ??= p.now()
    if (tags.includes('2d')) { flat = p.now(); break }
  }
  assert.ok(lost && flat && gone, JSON.stringify({ lost, flat, gone }))
  assert.ok(gone - lost >= 32 && flat > gone)
  assert.ok(old.width <= 1)
  await p.go(500)
  assert.ok(p.kid()._canvasNode && p.kid()._canvasNode !== old)
  p.s.detach()
})

test('角落宠物进题时保留空节点，回来只启一条绘制链', async t => {
  const p = phone(16)
  t.after(p.free)
  const pet = p.env.mount('pages/playrun/components/run-pet', { mode: 'corner', show: true, pet: 'peng', run: run(), data: {} }, {})
  await p.go(100)
  const node = pet._cv
  assert.ok(node && pet._core)
  pet.setProps({ parked: true })
  await p.go(80)
  assert.ok(!pet._core && !pet._cv && node.width === 1)
  assert.equal(p.env.find(pet, n => n.tag === 'canvas').length, 1)
  pet.setProps({ parked: false })
  await p.go(100)
  assert.ok(pet._cv && pet._core)
  pet.detach()
})
