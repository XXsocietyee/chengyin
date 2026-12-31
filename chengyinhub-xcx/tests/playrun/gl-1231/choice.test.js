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
        if (!node) continue
        const choice = node.tag === '.qc__cv'
        if (choice) counts.query++
        const get = node.getContext
        node.getContext = type => {
          const gl = get(type)
          if (type !== 'webgl') return gl
          gl.getError = () => 0
          if (!choice) return gl
          counts.context++
          gl.getExtension = name => extension && name === 'WEBGL_lose_context' ? { loseContext() { counts.lost++ } } : null
          gl.clear = () => counts.clear++
          return gl
        }
      }
      if (delay && rows.some(r => r.node?.tag === '.qc__cv')) return delay(() => cb(rows), rows)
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
  for (let n = 0; n < 120 && pending.length < 2; n++) await p.go(10)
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

test('两题之间画笔被系统收走，下一题换节点拿新画笔', async t => {
  const { p, counts } = probe(t, true)
  await p.go(2400)
  const { gl, canvas } = p.kid().st
  p.s.setProps({ show: false })
  await p.go(1200)
  gl.isContextLost = () => true
  p.s.setProps(p.props())
  await p.go(2400)
  assert.notEqual(p.kid().st.gl, gl)
  assert.notEqual(p.kid().st.canvas, canvas)
  assert.equal(counts.context, 2)
  assert.equal(counts.lost, 0)
})

test('告警后重启失败，原页面再开题可重新画', async t => {
  const { p, counts } = probe(t, true)
  await p.go(2400)
  const node = p.kid().st.canvas
  const api = { setStorageSync() {}, getStorageSync() {}, restartMiniProgram({ fail }) { fail() } }
  require('../../../pages/playrun/story/restart').save(api, { memberId: 5, routeSessionId: 9, topicId: 7 }, 3, null, () => p.s.releaseForRestart())
  await p.go(400)
  p.s.setProps({ show: false })
  await p.go(1200)
  p.s.setProps(p.props())
  await p.go(2400)
  assert.ok(p.kid()?.st?.gl)
  assert.notEqual(p.kid().st.canvas, node)
  assert.equal(counts.context, 2)
})

test('切后台丢上下文，返回原题换节点，不触发提交', async t => {
  const { p, counts } = probe(t, true)
  await p.go(2400)
  const { canvas, gl } = p.kid().st
  const emit = name => [p.s, p.kid()].forEach(c => c._d.page.forEach(h => h[name]?.call(c)))
  emit('hide')
  gl.isContextLost = () => true
  const before = p.draws
  emit('show')
  await p.go(2400)
  assert.notEqual(p.kid().st.canvas, canvas)
  assert.equal(counts.context, 2)
  assert.equal(counts.lost, 0)
  assert.ok(p.draws > before)
  assert.ok(!p.acts.some(([,a]) => a.type === 'kitaction'))
})

for (const fault of ['查询不回', '查询晚回', '尺寸为零']) test('选择题自身画布' + fault + '，本次保留可点选项，重进重试 WebGL', async t => {
  let late
  const { p, counts } = probe(t, true, (reply, rows) => {
    if (counts.query > 1) return reply()
    if (fault === '查询晚回') late = reply
    if (fault === '尺寸为零') { rows[0].width = 0; reply() }
  })

  await p.go(3100)
  const kid = p.kid()
  assert.ok(p.keys().length && kid.m)
  late?.()
  await p.go(100)
  assert.equal(counts.context, 0)
  assert.ok(!kid._canvasNode && !p.acts.some(([,a]) => a.type === 'fallback'))
  p.s.setProps({ show: false })
  await p.go(1200)
  p.s.setProps(p.props())
  await p.go(2400)
  assert.ok(p.kid().st?.gl && counts.context === 1)
  p.s.detach()
})

test('六题轮换三轮，只有选择复用，五类分开画并释放', async t => {
  const { KITS, clone } = require('../m5-0/kits')
  const { p, counts } = probe(t, true)
  const seen = new Set()
  const kinds = ['choice', 'match', 'image', 'sorting', 'spell', 'story']
  for (let i = 0; i < 18; i++) {
    const kind = kinds[i % kinds.length]
    if (i) {
      p.kit = { ...clone(KITS[kind].kit), sessionId: 'own' + i }
      p.s.setProps(p.props())
    }
    const before = p.draws
    await p.go(3200)
    const kid = p.s._kid()
    assert.ok(kid?._canvasNode && kid._canvasNode.tag !== '.qs__board', kind)
    const canvas = kid._canvasNode
    assert.equal(seen.has(canvas), i > 0 && kind === 'choice', kind)
    seen.add(canvas)
    assert.ok(p.draws > before && p.gpu.size > 0, kind)
    assert.ok(!p.acts.some(([, a]) => a.type === 'fallback'), kind)
    p.s.setProps({ show: false })
    await p.go(1200)
    assert.equal(p.gpu.size, 0, kind)
  }
  assert.equal(counts.context, 1)
  assert.equal(seen.size, 16)
  p.s.detach()
})
