'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { phone, FROM, KITS } = require('../feel/phone')

// 此处只模拟正常 GL 回执，资源释放按 fix2 的 detached 路径检查。
function imagePhone() {
  const p = phone(16)
  const query = p.env.query
  p.env.query = owner => {
    const q = query(owner), exec = q.exec
    q.exec = cb => exec(rows => {
      for (const { node } of rows) {
        if (!node?.getContext) continue
        const get = node.getContext
        node.getContext = type => {
          const ctx = get(type)
          if (type === 'webgl') ctx.getError = () => 0
          return ctx
        }
      }
      if (cb) cb(rows)
    })
    return q
  }
  return p
}

async function until(p, check, max, label) {
  for (let ms = 0; ms < max && !check(); ms += 40) await p.go(40)
  assert.ok(check(), label + ' ' + p.s._ph)
}

async function answer(p) {
  p.kid().onPick({ currentTarget: { dataset: { i: KITS.image.right.index } } })
  await p.go(600)
  p.s.onGo()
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

test('截图在亮光动画内跨过保护期，不能清掉已经拿到的导出结果', async t => {
  const p = imagePhone()
  t.after(p.free)
  let exportJob
  wx.canvasToTempFilePath = o => { exportJob = o }
  p.open('image', FROM, 'cyber', { modern: true })
  await p.go(4200)
  await answer(p)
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
  assert.equal(p.gpu.size, 0)
})

test('保护期先到，稍后才收截图，已亮继续的题壳也要接图并退画布', async t => {
  const p = imagePhone()
  t.after(p.free)
  let exportJob
  wx.canvasToTempFilePath = o => { exportJob = o }
  p.open('image', FROM, 'cyber', { modern: true })
  await p.go(4200)
  await answer(p)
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
  assert.equal(p.gpu.size, 0)
})
