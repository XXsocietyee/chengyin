'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { phone, FROM, KITS } = require('../feel/phone')
const pics = require('../../../pages/playrun/components/q-image/engine/pics')

function boot(t, fault) {
  const p = phone(16)
  t.after(() => { p.s.detach(); p.free() })
  const logs = []
  t.mock.method(console, 'warn', (...a) => logs.push(a.join(' ')))
  const query = p.env.query
  p.env.query = owner => {
    const q = query(owner), exec = q.exec
    q.exec = cb => exec(rows => {
      for (const { node } of rows) if (node?.tag === '.qi__cv--gl') {
        if (fault === 'query') return
        const gl = node.getContext('webgl')
        gl.getError = () => 0
        gl.getExtension = () => null
        if (fault === 'loop') gl.texImage2D = (...args) => {
          if (args.length === 6 && args[5].width > 48) p.sent.push([args[5].width, args[5].height])
        }
        if (fault === 'raf') node.requestAnimationFrame = () => 1
        if (fault === 'upload') gl.texImage2D = (...a) => { if (a.length === 6) throw Error('upload') }
      }
      cb?.(rows)
    })
    return q
  }
  if (fault === 'loop') {
    p.sent = []
    const old = KITS.image.kit.options
    KITS.image.kit.options = old.slice(0, 3).map((o, i) => ({ ...o, img: 'https://example.test/' + i }))
    t.after(() => { KITS.image.kit.options = old })
  }
  p.open('image', FROM, 'cyber', { modern: true, resident: true })
  p.images = () => p.env.find(p.kid(), n => n.tag === 'image').map(({ n }) => n.at.src)
  p.logs = () => logs.join('\n')
  return p
}

test('下载慢，普通图先兜住，迟到后由真实题面替换，不代交', async t => {
  const take = pics.take
  let resume
  const slow = new Promise(resolve => { resume = resolve })
  t.mock.method(pics, 'take', (...args) => slow.then(() => take(...args)))
  const p = boot(t)
  await p.go(2100)
  assert.deepEqual(p.images(), p.kit.options.map(o => o.img))
  assert.match(p.logs(), /pending/)
  assert.equal(p.kid().r.m.g.ph, 'play')
  const cells = p.kid().r.m.home().map(r => [r.x, r.y])
  p.tap(1)
  await p.go(100)
  assert.equal(p.s.data.go, '确认')
  assert.equal(p.asked(), undefined)
  resume()
  await p.go(1200)
  assert.equal(p.kid().r.m.g.ph, 'play')
  assert.equal(p.images().length, 0)
  assert.equal(p.asked(), undefined)
  assert.deepEqual(p.kid().r.m.home().map(r => [r.x, r.y]), cells)
  p.s.onGo()
  await p.go(700)
  assert.equal(p.asked()[1].payload.detail.optionId, p.kit.options[1].id)
})
test('普通图撤场后，留在数据里的上一帧图片不能再盖住画布', async t => {
  const p = boot(t)
  await p.go(2100)
  const kid = p.kid()
  kid.cover('pending')
  assert.deepEqual(p.images(), p.kit.options.map(o => o.img))
  kid.setData({ plain: false })
  assert.equal(kid.data.backup.length, p.kit.options.length)
  assert.deepEqual(p.images(), [])
  assert.equal(p.asked(), undefined)
})

test('解码不回，取消旧图，只再试一次，退出后迟到不改新题', async t => {
  const p = boot(t)
  const make = wx.createOffscreenCanvas, list = []
  t.mock.method(wx, 'createOffscreenCanvas', opts => {
    const c = make(opts), image = c.createImage
    c.createImage = () => {
      const im = image()
      return { width: 200, height: 200, set src(url) {
        if (url === p.kit.options[0].img) { list.push(this); this.saved = this.onload }
        else if (url) { im.onload = this.onload; im.src = url }
        else this.empty = true
      } }
    }
    return c
  })
  await p.go(2850)
  const n = p.kit.options.length
  assert.equal(p.images().length, n)
  assert.equal(list.length, n * 2)
  assert.ok(list.slice(0, n).every(i => i.empty))
  assert.match(p.logs(), /timeout/)
  p.s.setProps({ show: false })
  await p.go(1100)
  assert.ok(list.every(i => i.empty))
  list.forEach(i => i.saved())
  await p.go(9000)
  assert.equal(list.length, n * 2)
  assert.equal(p.gpu.size, 0)
  assert.equal(p.asked(), undefined)
})
for (const fault of ['raf', 'upload']) test('画布不画，普通图过渡，自动改用二维再画并能选 ' + fault, async t => {
  const p = boot(t, fault)
  await p.go(2850)
  assert.match(p.logs(), new RegExp(fault))
  assert.ok(p.kid()?.st?.ctx)
  assert.equal(p.keys().length, p.kit.options.length)
  assert.equal(p.images().length, 0)
  assert.ok(!p.acts.some(([, a]) => a.type === 'fallback'))
  p.tap(1)
  await p.go(300)
  assert.equal(p.asked(), undefined)
  p.s.onGo()
  await p.go(700)
  assert.equal(p.asked()[1].payload.detail.optionId, p.kit.options[1].id)
})
test('正常选图不加普通图，无扩展退题也清理贴图和画布引用', async t => {
  const p = boot(t)
  await p.go(2300)
  const k = p.kid(), cv = k.st.canvas
  assert.ok(k.st.gl && p.gpu.size > 0)
  assert.equal(p.images().length, 0)
  p.s.setProps({ show: false })
  await p.go(1000)
  assert.equal(p.gpu.size, 0)
  assert.deepEqual([cv.width, cv.height], [1, 1])
  assert.ok(!k._canvasNode)
})

test('图迟到后画布又不回帧，不能因为普通图在场就漏掉重画', async t => {
  const take = pics.take
  let resume
  const late = new Promise(resolve => { resume = resolve })
  t.mock.method(pics, 'take', (...args) => late.then(() => take(...args)))
  const p = boot(t, 'raf')
  await p.go(2000)
  assert.equal(p.images().length, p.kit.options.length)
  resume()
  await p.go(1800)
  assert.match(p.logs(), /pending[\s\S]*raf/)
  assert.ok(p.kid().st.ctx)
  assert.equal(p.images().length, 0)
})
for (const stage of ['download', 'decode', 'success']) test('直接取图失败后的唯一一次重试，阶段 ' + stage, async t => {
  const url = 'https://example.test/secret.png', logs = [], images = []
  const old = wx.downloadFile
  t.after(() => { wx.downloadFile = old })
  t.mock.timers.enable({ apis: ['setTimeout'] })
  t.mock.method(console, 'warn', (...a) => logs.push(a.join(' ')))
  const st = { make2d: () => ({ canvas: { createImage() {
    const im = { width: 64, height: 32 }
    images.push(im)
    return im
  } } }) }
  let calls = 0, aborted = 0
  wx.downloadFile = o => {
    calls++
    assert.equal(o.url, url)
    if (stage !== 'download') o.success({ statusCode: 200, tempFilePath: 'wxfile://test' })
    return { abort() { aborted++ } }
  }
  const job = pics.take(st, url)
  images[0].onerror()
  await Promise.resolve()
  if (stage === 'success') images[1].onload()
  t.mock.timers.tick(8000)
  assert.equal(await job, stage === 'success' ? images[1] : null)
  assert.equal(calls, 1)
  assert.equal(aborted, Number(stage === 'download'))
  if (stage !== 'success') assert.match(logs.join(), new RegExp(stage + '.*timeout'))
  assert.doesNotMatch(logs.join(), /secret|example|wxfile/)
})
test('WebGL 节点查询不回，二维重画，仍能确认', async t => {
  const p = boot(t, 'query')
  await p.go(2850)
  assert.ok(p.kid().st.ctx)
  assert.equal(p.keys().length, 4)
  assert.ok(!p.acts.some(([, a]) => a.type === 'fallback'))
})
test('三图同题百进，无扩展，每次退题清空贴图、着色器和离屏画布', async t => {
  const p = boot(t, 'loop')
  const make = wx.createOffscreenCanvas
  let sample = 0, source = 0, large = 0
  t.mock.method(wx, 'createOffscreenCanvas', o => {
    if (o.width > 48 || o.height > 48) large++
    if (o.width === 48 && o.height === 48) sample++
    const cv = make(o), create = cv.createImage
    let n = 0
    cv.createImage = () => {
      if (++n === 3) source++
      return create()
    }
    return cv
  })
  for (let i = 1; i <= 100; i++) {
    if (i > 1) p.s.setProps(p.props())
    await p.go(2300)
    const k = p.kid(), cv = k.st.canvas
    assert.ok(k.st.gl && p.gpu.size > 0)
    assert.equal(k.data.rows.length, 3)
    const sent = p.sent.splice(0)
    assert.equal(sent.length, 3, '同一帧到齐只传三张，不重复传临时布局')
    assert.ok(sent.every(([w,h]) => w > 48 && h > 48))
    assert.equal(p.images().length, 0)
    p.s.setProps({ show: false })
    await p.go(1000)
    assert.equal(p.gpu.size, 0)
    assert.ok(!k.st && !k.r && !k._canvasNode)
    assert.deepEqual([cv.width, cv.height], [1, 1])
    assert.equal(p.live.size, 0)
    if (i % 20 === 0) t.diagnostic(JSON.stringify({ i, sample, source, large, live: p.live.size, gpu: p.gpu.size }))
    p.take()
  }
  assert.equal(sample, 100)
  assert.equal(source, 100)
  assert.equal(large, 100, "尺寸不同的三张图，逐张上传只建一块裁图画布")
})
