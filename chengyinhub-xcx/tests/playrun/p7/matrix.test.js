'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { phone, FROM, KITS } = require('../feel/phone')
const { ALL } = require('../q-quick/hands')
const { KITS: extra } = require('../v-1/kits')

// 真实 WXML 的节点身份。即便组件 catch 了绘制异常，违规记录也会保留。
function instrument(p, reverse) {
  const bad = [], shots = [], nodes = [], times = {}
  const pictures = []
  const offscreen = wx.createOffscreenCanvas
  if (reverse) wx.createOffscreenCanvas = opts => {
    const cv = offscreen(opts), make = cv.createImage
    cv.createImage = () => {
      const im = make()
      return new Proxy(im, { set(o, k, v) {
        if (k === 'src' && v) {
          const ready = o.onload
          pictures.push(ready)
          setTimeout(ready, 110 - (pictures.length % 5) * 20)
        } else o[k] = v
        return true
      } })
    }
    return cv
  }
  const query = p.env.query
  p.env.query = owner => {
    const q = query(owner), exec = q.exec
    q.exec = cb => exec(rows => {
      for (const row of rows) {
        const cv = row?.node
        if (!cv) continue
        const key = p.env.find(owner, n => n.tag === 'canvas')[0]?.n.key
        const check = op => {
          if (!owner._live || !p.env.find(owner, n => n.tag === 'canvas' && n.key === key).length) {
            bad.push(cv.tag + '.' + op)
            throw Error(bad.at(-1))
          }
        }
        const get = cv.getContext, img = cv.createImage
        cv.createImage = () => { check('createImage'); return img() }
        cv.getContext = type => {
          check('getContext')
          const ctx = get(type)
          return new Proxy(ctx, { get(o, k) {
            if (k === 'getError') return () => 0
            const f = o[k]
            if (typeof f !== 'function') return f
            return (...args) => { check(k); return f.apply(o, args) }
          } })
        }
        nodes.push(cv)
      }
      if (cb) cb(rows)
    })
    return q
  }
  // 把原生导出收住。正常与迟到两档，重复的失败、成功回执倒序送到拆题以后。
  wx.canvasToTempFilePath = o => {
    assert.ok(o.canvas.width > 1)
    shots.push(o)
    setTimeout(() => o.success({ tempFilePath: 'wxfile://p7-' + shots.length + '.png' }), reverse ? 390 : 20)
  }
  const before = p.env.before
  p.env.before = (c, host) => {
    before(c, host)
    const set = c.setData
    c.setData = (patch, cb) => {
      if (c.data.entry && patch.entry === false) times.entryOff = p.now()
      if (!c.data.pets && patch.pets) times.petOn = p.now()
      set(patch, cb)
    }
  }
  return { bad, shots, nodes, times, pictures }
}

async function until(p, check, max, label) {
  for (let ms = 0; ms < max && !check(); ms += 40) await p.go(40)
  assert.ok(check(), label + ' ' + p.s._ph)
}

async function answer(p, name) {
  const k = p.kid(), q = KITS[name]
  const at = i => ({ currentTarget: { dataset: { i } } })
  if (name === 'match') {
    const m = k.r.m
    for (let i = 0; i < 4; i++) {
      m.tap(i)
      await p.go(180)
      m.tapLeft(i)
      await p.go(560)
    }
    k.submit()
  } else if (name === 'order') {
    const m = k.game.model
    for (const [i, id] of q.answer.entries()) {
      const from = m.order().indexOf(id)
      if (from !== i) { m.tap(from); m.tap(i); k.game.kick(); await p.go(500) }
    }
    k.submit()
  } else if (name === 'sorting') {
    const { cats, placement } = q.answer
    for (const bin of cats.slice(0, -1)) {
      const rows = k.data.data.items.map(i => i.id).filter(id => !k.data.data.done.placement[id])
      p.s.onAnswer({ detail: { answer: { bin, rows, in: rows.filter(id => placement[id] === bin) } } })
      p.judge()
      await p.go(500)
    }
  } else if (name === 'story') {
    k.onTap(at(0))
    await until(p, p.asked, 4000, '提交剧情')
    p.kit = { ...p.kit, version: 2, ended: true, options: [], title: '', body: '结束' }
    p.s.setProps(p.props())
    return
  } else if (name === 'table') {
    k.m.choose(extra.table.right)
    k.kick()
    await p.go(300)
    p.s.onGo()
  } else if (name === 'spell' || name === 'hangman') {
    k.play.tiles.tap(0)
    await p.go(900)
    k.play.tiles.tap(1)
    await p.go(900)
    k.submit()
  } else {
    if (p.s.data.kind === 'choice-dot') k.onTap(at(q.right.index))
    else k.onPick(at(q.right.index))
    await p.go(600)
    p.s.onGo()
  }
  let last
  for (let n = 0; n < 180 && !p.kit.passed && !p.kit.solved; n++) {
    await p.go(50)
    if (p.asked() && p.asked() !== last) {
      last = p.asked()
      p.judge()
    }
  }
  assert.ok(p.kit.passed || p.kit.solved, '必须拿到整题通过回执')
}

for (const look of ALL) for (const name of Object.keys(KITS)) for (const reverse of [false, true]) {
  test([look, name, reverse ? '迟到' : '正常'].join(' '), async t => {
    const p = phone(reverse ? 29 : 16)
    t.after(p.free)
    const { shots, nodes, times, bad, pictures } = instrument(p, reverse)
    p.open(name, FROM, look, { modern: true })
    await p.go(4300)
    const kid = p.kid()
    assert.ok(kid && p.s.data.pets && nodes.some(c => c.tag === '.qs__entry'))
    if (name === 'image') assert.ok(kid.st.gl)
    await answer(p, name)
    if (name !== 'story') {
      await until(p, () => p.s.data.st.read && p.s.data.st.ready && p.s.data.img, 10000, '等成品图')
      const img = p.s.data.img
      if (reverse) { p.s.onPic({ type: 'error' }); await p.go(360) }
      assert.ok(img.hold && kid._live, '图没到不能先撤')
      const at = p.now()
      p.s.onPic({ type: 'load' })
      await p.go(24)
      assert.ok(!p.s.data.img.hold)
      assert.ok(kid._live, '图到就拆画布 ' + (p.now() - at))
      await p.go(200)
      assert.ok(!kid._canvasNode)
      p.s.onNext()
    }
    await until(p, () => p.done && !p.s.data.on, 10000, '继续回故事')
    assert.ok(shots.length && p.done.image)
    p.s.detach()
    if (name === 'image' && reverse) assert.ok(pictures.length >= 4)
    pictures.reverse().forEach(ready => ready())
    for (const o of shots.reverse()) { o.fail(); o.success({ tempFilePath: 'late.png' }) }
    await p.go(500)
    assert.deepEqual(bad, [])
    assert.equal(p.gpu.size, 0)
    assert.ok(!nodes.some(cv => cv.width > 1))
    assert.ok(times.petOn > times.entryOff, '撤进场和挂题宠不能同帧')
  })
}

for (const reduced of [false, true]) test('点返回后一拍内再进同一题，不能沿用已停的画笔 ' + reduced, async t => {
  const p = phone(16)
  t.after(p.free)
  const { bad } = instrument(p, false)
  p.open('image', FROM, 'cyber', { modern: true, reduced })
  await p.go(4200)
  const kid = p.kid(), pet = p.s.selectComponent('.qs__pet')
  assert.ok(kid.st.gl && pet._cv)
  p.s.setProps({ show: false })
  await p.go(5)
  p.s.setProps(p.props())
  await p.go(10)
  assert.ok(kid._live && !kid.st && !pet._cv)
  await p.go(4200)
  assert.ok(p.kid() !== kid && p.kid().st.gl)
  assert.ok(p.s.selectComponent('.qs__pet')._cv)
  await answer(p, 'image')
  await until(p, () => p.s.data.st.read && p.s.data.st.ready && p.s.data.img, 10000, '重进后能完成')
  p.s.onPic({ type: 'load' })
  await p.go(500)
  p.s.onNext()
  await until(p, () => p.done && !p.s.data.on, 10000, '重进后回故事')
  p.s.detach()
  await p.go(500)
  assert.deepEqual(bad, [])
  assert.equal(p.gpu.size, 0)
})

for (const reduced of [false, true]) test('题中返回，先还题面和宠物再倒放 ' + reduced, async t => {
  const p = phone(16)
  t.after(p.free)
  const { bad } = instrument(p, false)
  p.open('image', FROM, 'cyber', { modern: true, reduced })
  await p.go(4200)
  const kid = p.kid(), pet = p.s.selectComponent('.qs__pet')
  assert.ok(kid.st.gl && pet._cv)
  p.s.setProps({ show: false })
  await p.go(20)
  assert.ok(pet._live && !pet._cv)
  await p.go(1200)
  assert.equal(p.s.data.on, false)
  assert.deepEqual(bad, [])
  assert.equal(p.gpu.size, 0)
  p.s.detach()
})

test('截图在亮光动画内跨过保护期，不能清掉已经拿到的导出结果', async t => {
  const p = phone(16)
  t.after(p.free)
  const { bad } = instrument(p, false)
  let exportJob
  wx.canvasToTempFilePath = o => { exportJob = o }
  p.open('image', FROM, 'cyber', { modern: true })
  await p.go(4200)
  await answer(p, 'image')
  await until(p, () => exportJob && p.s._ph === 'right', 6000, '等截图')
  await p.go(p.s._rightAt + 13800 - p.s._clk.now())
  exportJob.success({ tempFilePath: 'wxfile://shine.png' })
  await p.go(100)
  assert.ok(p.s.data.shine)
  await p.go(900)
  assert.ok(p.s.data.st.read && p.s.data.st.ready)
  assert.equal(p.s.data.img?.src, 'wxfile://shine.png')
  p.s.onPic({ type: 'load' })
  await p.go(500)
  assert.ok(!p.s.data.img.hold && !p.kid())
  p.s.onNext()
  await until(p, () => p.done && !p.s.data.on, 10000, '交还故事')
  p.s.detach()
  assert.deepEqual(bad, [])
  assert.equal(p.gpu.size, 0)
})

test('保护期先到，稍后才收截图，已亮继续的题壳也要接图并退画布', async t => {
  const p = phone(16)
  t.after(p.free)
  const { bad } = instrument(p, false)
  let exportJob
  wx.canvasToTempFilePath = o => { exportJob = o }
  p.open('image', FROM, 'cyber', { modern: true })
  await p.go(4200)
  await answer(p, 'image')
  await until(p, () => exportJob && p.s.data.st.read && p.s.data.st.ready, 15500, '原保护期先到')
  assert.ok(!p.s.data.img && p.kid().st.gl)
  exportJob.success({ tempFilePath: 'wxfile://late.png' })
  await p.go(250)
  assert.equal(p.s._m.view().image, 'wxfile://late.png')
  assert.equal(p.s.data.img?.src, 'wxfile://late.png')
  assert.equal(p.acts.filter(([, e]) => e.type === 'read').length, 1)
  p.s.onPic({ type: 'load' })
  await p.go(500)
  assert.ok(!p.s.data.img.hold && !p.kid())
  p.s.onNext()
  await until(p, () => p.done && !p.s.data.on, 10000, '迟到成品交还故事')
  p.s.detach()
  assert.deepEqual(bad, [])
  assert.equal(p.gpu.size, 0)
})

test('减弱动态，截图失败直接继续，也要在撤题以前释放', async t => {
  const p = phone(16)
  t.after(p.free)
  const { bad } = instrument(p, false)
  wx.canvasToTempFilePath = o => o.fail()
  p.open('image', FROM, 'paper', { modern: true, reduced: true })
  await p.go(4000)
  await answer(p, 'image')
  await until(p, () => p.s.data.st.read && p.s.data.st.ready, 4000, '无图仍能继续')
  p.s.onNext()
  assert.ok(p.done, '撤画布不能推迟继续回执')
  assert.ok(p.s.data.on, '回执发出时仍保留已停画的节点')
  await p.go(500)
  assert.ok(p.done)
  assert.equal(p.s.data.on, false)
  assert.deepEqual(bad, [])
  assert.equal(p.gpu.size, 0)
  p.s.detach()
})
