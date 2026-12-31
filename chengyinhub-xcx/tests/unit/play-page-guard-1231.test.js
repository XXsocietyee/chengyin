'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')

function scene(t, renderer = 'skyline') {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 })
  const pages = [{}], hits = [], writes = []
  global.getCurrentPages = () => pages
  global.Behavior = def => def
  global.wx = { getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }) }
  global.getApp = () => ({ globalData: {} })
  const guard = require('../../utils/native-back-guard')
  guard._reset()
  t.after(() => { guard._reset(); for (const k of ['getCurrentPages', 'Behavior', 'wx', 'getApp', 'Component']) delete global[k] })
  function mount(name, props = {}, component = 'back-guard', page = 1) {
    let def
    global.Component = d => { def = d }
    const file = require.resolve('../../components/cy/' + component + '/index')
    delete require.cache[file]
    require(file)
    const data = { ...def.data }
    for (const [k, p] of Object.entries(def.properties)) data[k] = p.value
    Object.assign(data, props)
    const vm = { ...def.methods, data, renderer, getPageId: () => page,
      triggerEvent: type => hits.push([name, type]),
      setData(p, cb) {
        Object.assign(data, p)
        if ('_backGuard' in p) writes.push([name, p._backGuard])
        if (cb) cb()
      },
      show(show) { data.show = show; def.observers['show, backGuard'].call(vm, show, data.backGuard) },
      hidePage: () => def.pageLifetimes.hide.call(vm),
      showPage: () => def.pageLifetimes.show.call(vm),
      detach: () => def.lifetimes.detached.call(vm),
      back() { vm._onBackGuardBefore(); vm._onBackGuardLeave() },
    }
    def.lifetimes.attached.call(vm)
    return vm
  }
  const wait = () => { t.mock.timers.tick(65); t.mock.timers.tick(1) }
  const root = (id = 1) => mount('总' + id, { pageGuard: true }, 'back-guard', id)
  return { guard, root, mount, wait, hits, writes, pages }
}

test('进题、答对、继续、再进、退回，全程不撤挂原生容器', t => {
  const { root, mount, wait, writes } = scene(t)
  const host = root(), story = mount('正文', { show: true }), quiz = mount('题'), result = mount('判定', { priority: 1 })
  wait()
  writes.length = 0
  story.show(false); quiz.show(true); wait()
  assert.deepEqual(writes, [], '进题')
  result.show(true); wait()
  quiz.show(false); story.show(true); result.show(false); wait()
  quiz.show(true); story.show(false); wait()
  quiz.show(false); story.show(true); wait()
  assert.deepEqual(writes, [])
  assert.equal(host.data._backGuard, true)
  story.show(false); wait()
  assert.deepEqual(writes, [['总1', false]])
})

test('真实 cy-modal 和手写守卫按实时优先级收件，连续返回每次只交一次', t => {
  const { root, mount, wait, hits, writes } = scene(t)
  const host = root(), story = mount('正文', { show: true, priority: 1 })
  const modal = mount('确认', { show: true, showCancel: true }, 'modal')
  story.data.priority = 0
  wait()
  assert.deepEqual(writes, [['总1', true]])
  host.back(); host.back(); wait()
  assert.deepEqual(hits, [['确认', 'cancel']])
  modal.show(false); host.back(); wait()
  assert.deepEqual(hits, [['确认', 'cancel'], ['正文', 'back']])
  assert.deepEqual(writes.map(w => w[1]), [true, false, true, false, true])
})

test('先拆后挂，优先级调整和同一组件重开，旧的 60ms 不得投给下一题', t => {
  const { root, mount, wait, hits, writes } = scene(t)
  const host = root(), a = mount('正文', { show: true })
  a.detach()
  const b = mount('题', { show: true })
  a.show(true)
  wait()
  assert.deepEqual(writes, [['总1', true]])
  host.back()
  b.show(false); b.show(true)
  wait()
  assert.deepEqual(hits, [])
  const c = mount('高', { show: true, priority: 9 })
  host.back(); c.detach(); wait()
  assert.deepEqual(hits, [])
  host.back(); wait()
  assert.deepEqual(hits, [['题', 'back']])
})

test('选图快速往返、页面栈变深、拖动误触和 navigateBack 让路', t => {
  const { guard, root, mount, wait, hits, pages } = scene(t)
  const host = root(), a = mount('正文', { show: true })
  host.back(); host.hidePage(); a.hidePage(); host.showPage(); a.showPage(); wait()
  assert.deepEqual(hits, [])
  assert.equal(host.data._backGuard, true)
  host.back(); pages.push({}); wait()
  assert.equal(host.data._backGuard, false)
  pages.pop(); host.hidePage(); host.showPage(); wait()
  guard.holdBackWhileDragging(true); host.back(); guard.holdBackWhileDragging(false); wait()
  assert.equal(host.data._backGuard, true)
  t.mock.timers.tick(601)
  host.back()
  let navigated
  guard.releaseNativeBackGuards(() => { navigated = !host.data._backGuard })
  host._onBackGuardLeave(); wait()
  assert.equal(navigated, true)
  assert.equal(host.data._backGuard, false)
  assert.deepEqual(hits, [])
  t.mock.timers.tick(801)
  assert.equal(host.data._backGuard, true)
})

test('离页换局，旧回调不能关新页，旧组件迟拆不影响新一局', t => {
  const { root, mount, wait, hits } = scene(t)
  const old = root(), a = mount('旧', { show: true })
  old.back(); old.detach()
  const host = root(), b = mount('新', { show: true })
  a.detach(); wait()
  assert.equal(host.data._backGuard, true)
  assert.deepEqual(hits, [])
  host.back(); wait()
  assert.deepEqual(hits, [['新', 'back']])
  b.detach(); host.detach(); wait()
})

test('晚挂总守卫会接管已开层，另一页和 WebView 沿用独立守卫', t => {
  const { root, mount, wait, hits } = scene(t)
  const a = mount('页', { show: true })
  assert.equal(a.data._backGuard, true)
  const host = root()
  wait()
  assert.equal(a.data._backGuard, false)
  assert.equal(host.data._backGuard, true)
  host.hidePage(); a.hidePage()
  const other = mount('别页', { show: true }, 'back-guard', 2)
  wait()
  assert.equal(other.data._backGuard, true)
  other.back(); wait()
  assert.deepEqual(hits, [['别页', 'back']])
})

test('WebView 即使遇到总守卫标记也不接管，页面只在 Skyline 放一个', t => {
  const { root, mount } = scene(t, 'webview')
  const host = root(), a = mount('页', { show: true })
  assert.equal(host.data._backGuard, false)
  assert.equal(a.data._backGuard, true)
  const xml = fs.readFileSync(require.resolve('../../pages/play/index.wxml'), 'utf8')
  assert.equal((xml.match(/<cy-back-guard wx:if="{{sky}}" page-guard="{{true}}" \/>/g) || []).length, 1)
})

test('共享 cy-sheet 最后一个收件人同步关闭，不把空容器再开一遍', t => {
  const { root, mount, wait, hits, writes } = scene(t)
  const host = root(), sheet = mount('表单', { show: true, dirty: true }, 'sheet')
  const emit = sheet.triggerEvent
  sheet.triggerEvent = name => { emit(name); sheet.show(false) }
  host.back(); wait(); wait()
  assert.deepEqual(hits, [['表单', 'requestclose']])
  assert.deepEqual(writes, [['总1', true], ['总1', false]])
})

test('系统已收走容器但页面更新回执迟到，切页后旧返回失效', t => {
  const { root, mount, wait, hits } = scene(t)
  const host = root()
  mount('正文', { show: true })
  const set = host.setData.bind(host)
  let commit
  host.setData = (patch, cb) => { set(patch); if (cb) commit = cb }
  host.back(); wait()
  host.hidePage(); host.showPage()
  commit(); wait()
  assert.deepEqual(hits, [])
  assert.equal(host.data._backGuard, true)
})

test('两层同路由页面用不同总守卫，返回上一页仍交给原收件人', t => {
  const { root, mount, wait, pages, hits } = scene(t)
  const old = root(), a = mount('一', { show: true })
  old.hidePage(); a.hidePage(); pages.push({})
  const next = root(2), b = mount('二', { show: true }, 'back-guard', 2)
  next.back(); wait()
  b.detach(); next.detach(); pages.pop(); old.showPage(); a.showPage(); wait()
  old.back(); wait()
  assert.deepEqual(hits, [['二', 'back'], ['一', 'back']])
})

test('让路必须等原生撤下回执，800ms 后不复活已经卸载的总守卫', t => {
  const { root, mount, guard, writes } = scene(t)
  const host = root(), a = mount('题', { show: true })
  const set = host.setData.bind(host)
  let commit, count = 0
  host.setData = (patch, cb) => { set(patch); commit = cb }
  guard.releaseNativeBackGuards(() => count++)
  assert.equal(count, 0)
  host._onBackGuardLeave()
  commit()
  assert.equal(count, 1)
  a.detach(); host.detach()
  t.mock.timers.tick(810)
  assert.deepEqual(writes, [['总1', true], ['总1', false]])
  assert.equal(guard._stack.length, 0)
})

test('无容器原型只作用于安卓 Skyline 游玩页，先挂共享层、题卡换顶、回前台、主动离页均无原生写', t => {
  const { guard, root, mount, wait, pages, writes } = scene(t)
  pages[0].route = 'pages/play/index'
  wx.getDeviceInfo = () => ({ platform: 'android' })
  const early = mount('确认', { show: true }, 'modal')
  const host = root(), sheet = mount('表单', { show: true }, 'sheet')
  const quiz = mount('题', { show: true })
  early.show(false); sheet.show(false); quiz.show(false)
  const map = mount('地图', { show: true })
  map.hidePage(); host.hidePage(); host.showPage(); map.showPage(); wait()
  let navigated = 0
  guard.releaseNativeBackGuards(() => navigated++)
  t.mock.timers.tick(900)
  assert.deepEqual(writes, [])
  assert.equal(navigated, 1)
  pages.push({ route: 'pages/other/index' })
  mount('别页', { show: true }, 'sheet', 2)
  wait()
  assert.deepEqual(writes, [['别页', true]])
})

for (const [platform, renderer] of [['ios', 'skyline'], ['android', 'webview']]) {
  test('无容器原型保留 ' + platform + ' ' + renderer + ' 的原守卫', t => {
    const { pages, root, mount, wait, writes } = scene(t, renderer)
    pages[0].route = 'pages/play/index'
    wx.getDeviceInfo = () => ({ platform })
    root(); mount('题', { show: true }); wait()
    assert.deepEqual(writes, [[renderer === 'skyline' ? '总1' : '题', true]])
  })
}

test('安卓 Skyline 缺 worklet 时，三个旧版直挂入口也保持关闭', t => {
  scene(t)
  wx.getDeviceInfo = () => ({ platform: 'android' })
  const data = {}
  require('../../pages/play/utils/story-sky').methods._skyBoot.call({ renderer: 'skyline', setData: d => Object.assign(data, d) })
  assert.equal(data.skipNativeBack, true)
  const xml = fs.readFileSync(require.resolve('../../pages/play/index.wxml'), 'utf8')
  assert.equal((xml.match(/<block wx:if="{{!skipNativeBack}}"><page-container wx:if="{{!sky && /g) || []).length, 3)
})
