'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { phone, FROM } = require('../feel/phone')

function probe(t, extension, delay) {
  const p = phone(16)
  t.after(p.free)
  const counts = { query: 0, context: 0, lost: 0, clear: 0 }
  const query = p.env.query
  p.env.query = owner => {
    const q = query(owner), exec = q.exec
    q.exec = cb => exec(rows => {
      for (const { node } of rows) {
        if (node?.tag !== '.qc__cv') continue
        counts.query++
        const get = node.getContext
        node.getContext = type => {
          const gl = get(type)
          if (type !== 'webgl') return gl
          counts.context++
          gl.getExtension = name => extension && name === 'WEBGL_lose_context' ? { loseContext() { counts.lost++ } } : null
          gl.clear = () => counts.clear++
          return gl
        }
      }
      if (delay && rows.some(r => r.node?.tag === '.qc__cv')) return delay(() => cb(rows))
      if (cb) cb(rows)
    })
    return q
  }
  p.open('choice', FROM, 'cyber', { modern: true, resident: true })
  return { p, counts }
}

test('无释放扩展，城市与纸本选择题交替进退 40 次，同页同节点同上下文，逐题清图和释放资源', async t => {
  const { p, counts } = probe(t, false)
  let node
  for (let i = 0; i < 40; i++) {
    if (i) p.s.setProps({ ...p.props(), look: i % 2 ? 'paper' : 'cyber' })
    await p.go(2500)
    const kid = p.kid()
    assert.ok(kid?.st?.gl && kid.m && p.gpu.size > 0, '第 ' + (i + 1) + ' 次要真的画 GL')
    node ||= kid.st.canvas
    assert.equal(kid.st.canvas, node)
    const cleared = counts.clear
    p.s.setProps({ show: false })
    await p.go(1200)
    assert.equal(p.s.data.on, false)
    assert.equal(p.gpu.size, 0)
    assert.equal(p.env.find(kid, n => n.tag === 'canvas').length, 1)
    assert.equal(kid.st, null)
    assert.ok(counts.clear > cleared)
    assert.equal(counts.context, 1)
    assert.equal(counts.query, 1)
    assert.equal(counts.lost, 0)
  }
  p.s.detach()
  assert.equal(node.width, 1)
})

test('有扩展只在离页时丢上下文', async t => {
  const { p, counts } = probe(t, true)
  await p.go(2400)
  p.s.setProps({ show: false })
  await p.go(1200)
  assert.equal(counts.lost, 0)
  p.s.setProps(p.props())
  await p.go(2400)
  assert.equal(counts.context, 1)
  p.s.detach()
  await p.go(3000)
  assert.equal(p.gpu.size, 0)
  assert.equal(counts.lost, 1)
})

test('同一道题关了再开，上一轮的查询迟回不能抢画布', async t => {
  const pending = []
  const { p, counts } = probe(t, false, reply => pending.push(reply))
  await p.go(1200)
  p.s.setProps({ show: false })
  await p.go(1200)
  p.s.setProps(p.props())
  await p.go(1200)
  assert.equal(pending.length, 2)
  pending[0]()
  await p.go(50)
  assert.equal(counts.context, 0)
  pending[1]()
  await p.go(1200)
  assert.equal(counts.context, 1)
  assert.ok(p.kid().st.gl)
})

test('告警后不等卸载就能释放常驻画布，随后卸载不重复丢上下文', async t => {
  const { p, counts } = probe(t, true)
  await p.go(2400)
  const kid = p.kid(), node = kid.st.canvas
  p.s.releaseForRestart()
  assert.equal(node.width, 1)
  assert.equal(p.gpu.size, 0)
  assert.equal(counts.lost, 1)
  p.s.detach()
  await p.go(1200)
  assert.equal(counts.lost, 1)
})
