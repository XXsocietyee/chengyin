'use strict'
// 同一进程反复从站卡进连线题、收题、退出。账本只模拟分配和释放，不代表驱动实占。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const wall = { now: Date.now, wait: setTimeout }
const { open, X, sleep } = require('../story-gate/kit.js')
const { component } = require('../story-page/mount.js')
const H = require('../../helpers/route-playthrough-page.js')
const { createBook, MB } = require('./book.js')
const { watch } = require('./nodes.js')
const { rest } = require('./allow.js')
const read = name => fs.readFileSync(X + '/pages/' + name + '.wxml', 'utf8')
const page = read('play/index')
const go = read('play/dice-card').match(/class="dc-go dc-action"[^>]*catchtap="(\w+)"/)[1]
const back = read('playrun/components/q-shell/index').match(/class="qs__back"[^>]*bindtap="(\w+)"/)[1]
const leave = page.match(/class="rd-back [^>]*bindtap="(\w+)"/)[1]
const confirm = page.match(/<proto-pop [^>]*leavePop\.show[^>]*bind:action="(\w+)"/)[1]
const screen = {
  getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, screenHeight: 844, pixelRatio: 3, statusBarHeight: 47, safeArea: { top: 47, bottom: 810 } }),
  getDeviceInfo: () => ({ platform: 'android', memorySize: 8192 }),
}

// 不改原账本的保守预算。单独抓实际请求的上下文参数、上传和同尺寸重置。
function observe(book) {
  const canvas = book.canvas, stats = { contexts: 0, depth: 0, draws: 0, resets: 0, textures: [] }
  book.canvas = (o, name) => {
    const cv = canvas(o, name), get = cv.getContext
    let seen = false
    cv.getContext = (type, attrs) => {
      const gl = get(type, attrs)
      if (!gl || type !== 'webgl' || seen || !['q-match', 'q-shell'].includes(name)) return gl
      seen = true
      stats.contexts++
      if (attrs.depth !== false) stats.depth += cv.width * cv.height * 4
      const tex = gl.texImage2D, draw = gl.drawArrays
      return new Proxy(gl, { get(target, k) {
        if (k === 'texImage2D') return (...a) => { stats.textures.push(a.slice(2, 5)); tex(...a) }
        if (k === 'drawArrays') return (...a) => { stats.draws++; draw(...a) }
        return target[k]
      } })
    }
    return cv
  }
  stats.phone = wx => {
    book.into(wx)
    Object.assign(wx, screen)
    const make = wx.createOffscreenCanvas
    wx.createOffscreenCanvas = o => {
      const cv = make(o)
      if (o.width !== 712 || o.height !== 1008) return cv
      return new Proxy(cv, { set(c, k, v) {
        if ((k === 'width' || k === 'height') && v > 1 && c[k] === v) stats.resets++
        c[k] = v
        return true
      } })
    }
    watch(book)
    // mount 默认给每个节点整屏高度。这里的短题面仅一行，行高用组件实际排出的值。
    const before = component.before
    component.before = (name, c) => {
      before(name, c)
      if (name !== 'q-shell') return
      const query = c.createSelectorQuery
      c.createSelectorQuery = () => {
        const q = query(), select = q.select
        q.select = s => s === '.qs__stem' ? { boundingClientRect(f) { f({ height: c.data.stem.lh }); return q } } : select(s)
        return q
      }
    }
  }
  return stats
}

test('同进程站卡开题退出 5/10/15 次，画面尺寸不变，旧画布和贴图不累加', async t => {
  const look = process.env.GL_LOOK || 'survival'
  const opts = { user: 'gl' + process.pid, kinds: ['match'], look: { style: look.toUpperCase(), palette: 'DEFAULT' }, lookClass: 'look--' + look + ' look-dice' }
  const first = await open({ ...opts, wx: x => Object.assign(x, screen) })
  await first.opening()
  await first.ready(1)
  let store = first.kept()
  first.close()
  first.stage.c.gone()
  // 原夹具每进一页删除分包缓存。这里只装一次，页面实例仍逐次新建。
  const load = H.loadPageConfig, old = { setInterval, clearInterval }
  // 开局夹具把时间加快十倍。真正画图和看门计时都用原速，切换时保持时间连续。
  const fast = { now: Date.now, wait: setTimeout }, offset = fast.now() - wall.now()
  Date.now = () => wall.now() + offset
  global.setTimeout = wall.wait
  t.after(() => { Date.now = fast.now; global.setTimeout = fast.wait })
  let config
  H.loadPageConfig = () => config || (config = load())
  t.after(() => { H.loadPageConfig = load; Object.assign(global, old) })
  const book = createBook(), s = observe(book)
  const rows = list => list.filter(x => x.mb).map(x => [x.by, x.size])
  for (let i = 1; i <= 15; i++) {
    Object.assign(global, old)
    book.scene('load' + i)
    const w = await open({ ...opts, store, dead: true, wx: s.phone })
    const p = w.page, d = p.data, find = p.selectComponent
    t.after(() => { if (!p._playDisposed) { p.onUnload(); w.stage.c.gone() } })
    global.getCurrentPages = () => [{}, p]
    p.selectComponent = id => {
      const c = find(id)
      if (id === '#diceStage' && c && c.data.modern !== d.modern) c.setData({ modern: d.modern })
      return c
    }
    let left = false
    wx.navigateBack = () => { left = true }
    await w.enter()
    await w.ready(1)
    await w.until(() => w.up().seat, '站卡')
    assert.equal(p._orderFlies(), false)
    assert.ok(!p._flyDrawn && !p._flyLocal, '续玩只读正文，不预烘路线底图')
    await sleep(130)
    const seat = d.dice.seat, card = d.dice.cards[seat.id]
    assert.ok(card.place && !card.done && !card.lead)
    if (i === 1) t.diagnostic(JSON.stringify({ pet: w.stage.c.kids['run-pet'].data.pet, cold: rows(book.marks.get('load1').list), story: rows(book.list()) }))
    const draws = s.draws
    book.scene('open' + i)
    p[go]({ currentTarget: { dataset: { nodeid: card.id, ch: card.ch } } })
    await w.until(() => w.can() && s.draws > draws && !w.shell.data.entry, '连线题已画出')
    await sleep(100)
    const kid = w.shell.kids['q-match'], st = kid.st
    assert.ok(st.gl)
    assert.deepEqual([st.w, st.h, st.dpr, st.canvas.width, st.canvas.height], [390, 673, 2, 780, 1346])
    assert.equal(s.textures.length, i * 3)
    assert.equal(s.contexts, i)
    assert.deepEqual(s.textures.slice(-3), [[6410, 512, 512], [6410, 712, 1008], [6410, 1024, 1]])
    assert.equal(book.list().filter(x => x.what === 'GL 贴图').length, 3)
    if (i === 1) t.diagnostic(JSON.stringify({ area: kid.data.area, peak: rows(book.marks.get('open1').list), play: rows(book.list()), textures: s.textures }))
    book.scene('return' + i)
    const shell = w.shell
    shell[back]()
    await w.until(() => !shell.data.on && !w.kit.quiz && w.scene === 'story', '回故事')
    const closed = s.draws
    await sleep(100)
    assert.equal(w.stage.c.selectComponent('#q-shell'), shell)
    assert.equal(shell._kid(), null)
    const [root] = require('../story-page/film-draw').tree(X + '/pages/playrun/components/q-shell/index', shell.data, () => null)
    assert.equal(root, undefined, '连线题退出应撤下题壳根节点')
    assert.equal(shell.data.board, false)
    assert.equal(s.draws, closed, '回故事后题面仍在画')
    assert.equal(book.list().filter(x => x.what.startsWith('GL')).length, 0, '回故事已拆题')
    if (i === 1) t.diagnostic(JSON.stringify({ back: rows(book.marks.get('return1').list), story: rows(book.list()) }))
    if (i === 15) {
      p[go]({ currentTarget: { dataset: { nodeid: card.id, ch: card.ch } } })
      await w.until(() => w.can() && s.draws > closed && !shell.data.entry, '同一页重进能画')
      assert.equal(w.shell, shell)
      assert.equal(s.contexts, i + 1, '只有选择题复用，连线重进应重建')
      shell[back]()
      await w.until(() => !shell.data.on && !w.kit.quiz && w.scene === 'story', '再回故事')
      assert.equal(book.list().filter(x => x.what.startsWith('GL')).length, 0, '再次退出同样归还 GL')
    }
    p[leave]()
    assert.ok(d.leavePop.show)
    p[confirm]({ detail: d.leavePop.acts.find(a => a.value === 1) })
    await w.until(() => left, '返回主题')
    store = w.kept()
    p.onUnload()
    w.stage.c.gone()
    await sleep(80)
    assert.deepEqual(rest(book.left()).filter(x => !x.startsWith('图 playrun/components/run-pet/pool.js:')), [])
    assert.deepEqual(book.used, [])
    const shared = book.list().map(x => x.size)
    assert.deepEqual(shared.sort(), ['idle@small.webp', 'sad@small.webp', 'walk@small.webp'], '共享动作应各留一张')
    if (i % 5 === 0) t.diagnostic(JSON.stringify({ i, contexts: s.contexts, uploads: s.textures.length, depthMiB: s.depth / MB, resets: s.resets, left: rows(book.list()) }))
  }
  assert.deepEqual({ depth: s.depth, resets: s.resets }, { depth: 0, resets: 0 })
})

test('路线图只在需要时留住高分辨率源，扩边时只需缩好的底和近景', async () => {
  const { bake } = require('../../../pages/playkit/utils/fly-land.js')
  const L = require('../../../pages/play/utils/route-fly.js').layoutFromOrder(8)
  for (const look of ['survival', 'cyber', 'stardust', 'paper']) {
    const book = createBook(), born = new Map()
    const make = (width, height) => {
      const c = book.canvas({ type: '2d', width, height })
      born.set(c, book.list().map(r => r.size))
      return c
    }
    const { canvas, near } = await bake({ L, look, view: [390, 844], seed: '1', rest: async () => {}, make })
    assert.deepEqual([canvas.width, canvas.height, near.width, near.height], [1436, 1762, 980, 2165])
    assert.deepEqual(book.used, [])
    assert.equal(book.list().length, 2)
    assert.ok(!born.get(canvas).includes('1616×2730'), '扩边时仍占用整张双倍源图')
  }
})
