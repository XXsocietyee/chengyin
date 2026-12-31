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
        const shared = node.tag === '.qs__board'
        if (shared) counts.query++
        const get = node.getContext
        node.getContext = type => {
          const gl = get(type)
          if (type !== 'webgl') return gl
          gl.getError = () => 0
          if (!shared) return gl
          counts.context++
          gl.getExtension = name => extension && name === 'WEBGL_lose_context' ? { loseContext() { counts.lost++ } } : null
          gl.clear = () => counts.clear++
          return gl
        }
      }
      if (delay && rows.some(r => r.node?.tag === '.qs__board')) return delay(() => cb(rows), rows)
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
    assert.equal(p.env.find(p.s, n => n.tag === 'canvas' && n.at.class === 'qs__board').length, 1)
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
  // 第二次查询刚发出就先补回旧回调，随后在借用期限内回本轮。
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
  assert.ok(p.s._canvasNode !== node, '题壳不能再持有已释放的画布')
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

test('六种题轮换两遍，只有一个实际绘制的 WebGL 上下文，退题逐次清空', async t => {
  const { KITS, clone } = require('../m5-0/kits')
  const { p, counts } = probe(t, true)
  let node
  for (let i = 0; i < 12; i++) {
    const kind = ['choice', 'match', 'image', 'sorting', 'spell', 'story'][i % 6]
    if (i) {
      p.kit = { ...clone(KITS[kind].kit), sessionId: 'mix' + i }
      p.s.setProps(p.props())
    }
    const before = p.draws
    await p.go(3200)
    assert.equal(p.s.data.kind, kind)
    assert.ok(p.draws > before && p.gpu.size, kind + ' 必须真正画出')
    const c = p.kid()._canvasNode
    node ||= c
    assert.ok(c === node && c, kind + ' 复用原画布')
    p.s.setProps({ show: false })
    await p.go(1200)
    assert.equal(p.gpu.size, 0, kind)
    assert.equal(counts.context, 1, kind)
  }
  p.s.detach()
  assert.equal(node.width, 1)
})

test('切后台丢上下文，返回原题换节点，不触发提交', async t => {
  const { p, counts } = probe(t, true)
  await p.go(2400)
  const { canvas, gl } = p.kid().st
  const emit = name => p.s._d.page.forEach(h => h[name]?.call(p.s))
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

for (const fault of ['查询不回', '查询晚回', '尺寸为零']) test('共用画布' + fault + '，选择题在限时内用自身 WebGL 画出并可点', async t => {
  let late
  const { p, counts } = probe(t, true, (reply, rows) => {
    if (fault === '查询晚回') late = reply
    if (fault === '尺寸为零') { rows[0].width = 0; reply() }
  })
  await p.go(2200)
  const kid = p.kid()
  assert.ok(counts.query > 0)
  assert.equal(kid?.st?.canvas.tag, '.qc__cv')
  assert.ok(kid.st.gl && p.draws && p.keys().length && p.gpu.size)
  const own = kid.st.canvas
  late?.()
  await p.go(1000)
  assert.equal(kid.st.canvas, own)
  assert.equal(kid._canvasNode, own)
  assert.equal(counts.context, 0)
  assert.ok(!p.s.surface && !p.acts.some(([,a]) => a.type === 'fallback'))
  assert.equal(p.acts.filter(([,a]) => a.type === 'up').length, 1)
  p.s.setProps({ show: false })
  await p.go(1200)
  assert.equal(p.gpu.size, 0)
  assert.equal(own.width, 1)
  p.s.setProps(p.props())
  await p.go(3200)
  assert.ok(p.kid().st.gl && p.kid().st.canvas !== own)
  p.s.detach()
})

test('共用画布外层先命中同名样式，也要找到真实题组件', async t => {
  const { p } = probe(t, true)
  const select = p.s.selectComponent.bind(p.s)
  p.s.selectComponent = s => s === '.qs__kid' && p.s.data.board ? null : select(s)
  await p.go(3200)
  assert.ok(p.s._kid()?.st?.gl && p.draws > 0)
  assert.ok(p.acts.some(([,a]) => a.type === 'up'))
  assert.ok(!p.acts.some(([,a]) => a.type === 'fallback'))
  p.s.detach()
})

test('六题轮换三轮，共用板一直不回，各用本题节点绘制和释放', async t => {
  const { KITS, clone } = require('../m5-0/kits')
  const { p, counts } = probe(t, true, () => {})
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
    assert.ok(kid?.data.own && kid._canvasNode && kid._canvasNode.tag !== '.qs__board', kind)
    assert.ok(p.draws > before && p.gpu.size > 0, kind)
    assert.ok(!p.acts.some(([, a]) => a.type === 'fallback'), kind)
    p.s.setProps({ show: false })
    await p.go(1200)
    assert.equal(p.gpu.size, 0, kind)
  }
  assert.equal(counts.context, 0)
  p.s.detach()
})
