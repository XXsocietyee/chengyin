'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { createEnv } = require('../pet/lib/host')
const { root, names, props } = require('./cases')

function open(t, name, reduced = false) {
  const env = createEnv({ root })
  // 页面导航先装进程级窗口缓存。组件不得额外留下监听。
  env.require(root + '/utils/nav-safe-area.js').cachedWindowInfo(env.wx)
  const baseline = env.gone()
  const data = { ...props(name), reduced }
  const shell = env.make('pages/playkit/components/playkit/index', data)
  t.after(() => shell.destroy())
  const child = [...shell.kids.values()].find(x => x.tag === 'cy-playkit-' + name)
  assert.ok(child, name)
  return { env, shell, baseline, child, self: child.self }
}

for (const name of names) for (const reduced of [true, false]) {
  test(name + ' 初开、返回再进、销毁和新实例，减弱动态 ' + reduced, async t => {
    for (let i = 0; i < 2; i++) {
      const { env, shell, baseline } = open(t, name, reduced)
      await env.clock.wait(i ? 60 : 2200)
      shell.page('hide')
      shell.props({ show: false })
      shell.page('show')
      shell.props({ show: true })
      await env.clock.wait(700)
      assert.equal(shell.events.filter(e => e.n === 'kitaction' && e.d.action === 'submit').length, 0)
      shell.destroy()
      // 原生返回守卫在离开后 60ms 完成交接。
      await env.clock.tick(60)
      assert.deepEqual(env.gone(), baseline)
      assert.deepEqual(env.errors, [])
    }
  })
}

for (const name of ['photocheck', 'objectcard']) {
  test(name + ' 旧相册回调不能写到重新打开的取景框', async t => {
    const { env, child, self } = open(t, name)
    const picks = []
    env.wx.chooseMedia = o => picks.push(o)
    const pick = () => name === 'photocheck' ? self.onPickAlbum() : self.onAlbum()
    pick()
    child.props({ show: false })
    child.props({ show: true })
    pick()
    assert.equal(picks.length, 2)
    picks[0].fail({ errMsg: 'chooseMedia:fail cancel' })
    await env.clock.tick(0)
    assert.equal(self.data.busy, true)
    assert.ok(!self.data.shot && !self.data.pendingPath)
    picks[1].fail({ errMsg: 'chooseMedia:fail cancel' })
    assert.equal(self.data.busy, false)
  })
}

test('拍照超时后重拍，第一次快门的回调不能取消第二次的保护计时', async t => {
  const { env, self } = open(t, 'photocheck')
  const shots = []
  env.wx.createCameraContext = () => ({ takePhoto: o => shots.push(o) })
  self._takeLive()
  await env.clock.wait(6001)
  self._takeLive()
  assert.equal(shots.length, 2)
  shots[0].fail()
  assert.equal(self.data.busy, true)
  await env.clock.wait(6001)
  assert.equal(self.data.busy, false)
})

test('识物卡在慢图期间卸载，停止等待并释放图片，不能重启画布', async t => {
  const { env, self, shell } = open(t, 'objectcard')
  await env.clock.wait(800)
  const images = []
  self._stage = async () => ({ canvas: { createImage() { const im = {}; images.push(im); return im } } })
  self.setData({ shot: 'wxfile://shot.jpg', card: { cutoutUrl: 'wxfile://cut.png' } })
  self._playDissolve()
  await env.clock.drain()
  assert.equal(images.length, 2)
  shell.destroy()
  await env.clock.tick(0)
  assert.equal(env.clock.count(), 0)
  for (const image of images) {
    assert.equal(image.src, '')
    assert.equal(image.onload, null)
  }
  await env.clock.wait(6100)
  assert.deepEqual(env.errors, [])
})

test('识物卡卸载后才量到画布，不再申请像素或开始揭晓', async t => {
  const { env, self, shell } = open(t, 'objectcard')
  let measured
  self.createSelectorQuery = () => ({
    select() { return this }, fields() { return this }, boundingClientRect() { return this },
    exec(fn) { measured = fn },
  })
  self._playDissolve()
  shell.destroy()
  const node = { width: 0, height: 0, getContext: () => ({ setTransform() {} }) }
  const rect = { top: 0, left: 0, width: 320, height: 480 }
  measured([{ node, ...rect }, rect, rect])
  await env.clock.drain()
  assert.equal(node.width, 0)
  assert.equal(self._canvas, null)
})

for (const name of ['objectcard', 'photocheck']) {
  test(name + ' 前一轮快门成功不得进入新一轮预览', async t => {
    const { env, self, child } = open(t, name)
    const shots = []
    env.wx.createCameraContext = () => ({ takePhoto: o => shots.push(o) })
    if (name === 'objectcard') { self.setData({ camOn: true }); self.onShutter() }
    else self._takeLive()
    assert.equal(shots.length, 1)
    child.props({ show: false })
    child.props({ show: true })
    shots[0].success({ tempImagePath: 'wxfile://old.jpg' })
    await env.clock.wait(100)
    assert.ok(!self.data.shot && !self.data.pendingPath && !self.data.busy)
  })
}

const event = dataset => ({ currentTarget: { dataset } })
const input = value => ({ detail: { value } })
const forms = {
  mixer: ['onConfirm', c => c.onArtPick(event({ id: 'c1' }))],
  pricepair: ['onConfirm', c => c.onPick(event({ i: 0 }))],
  note: ['onSubmit', c => c.onInput(input('蓝色'))],
  profile: ['onSubmit', c => c.onPick(event({ key: 'color', opt: 'c1' }))],
  predict: ['onCommit', c => c.onPick(event({ i: 1 }))],
  qa: ['onCta', c => c.onInput(input('绿色'))],
  typein: ['onSubmit', c => c.onInput(input('蓝色'))],
  testimony: ['onConfirm', c => c.onEvidence(event({ id: 'e1' }))],
  streetseq: ['onConfirm', c => ['W', 'N', 'E'].forEach(id => c.onPad(event({ id })))],
}
const actions = (shell, kind) => shell.events.filter(e => e.n === 'kitaction' && e.d.action === kind)
for (const [name, [confirm, fill]] of Object.entries(forms)) {
  test(name + ' 未完成、编辑、连按确认只交一次，有真实动作映射', async t => {
    const { self, shell, env } = open(t, name)
    // pet 宿主只装 Behavior 的属性与方法，补分发器传入的首个观察回调。
    if (name === 'streetseq' || name === 'testimony') {
      self.selectOwnerComponent = () => shell.self
      env.require(root + '/pages/playkit/utils/deduce-kit.js').observers['show, kit'].call(self, true, self.data.kit)
    }
    if (name === 'typein') {
      self.onStart()
      assert.equal(actions(shell, 'start').length, 1)
      self.onRun()
    }
    self[confirm]()
    fill(self)
    assert.equal(actions(shell, 'submit').length, 0)
    self[confirm]()
    self[confirm]()
    const sent = actions(shell, 'submit')
    assert.equal(sent.length, 1)
    const { serverAction, serverPayload } = require('../../../pages/play/utils/playkit-view')
    const { type, action, detail } = sent[0].d
    assert.ok(serverAction(type, action))
    const payload = serverPayload(type, action, detail)
    assert.ok(Object.keys(payload).length)
    assert.ok(!('passed' in payload || 'correct' in payload))
  })
}

test('排序换位不交，连按确认只提交换位后的顺序', t => {
  const { self, shell } = open(t, 'sort')
  self.onMove(event({ i: 0, d: 'down' }))
  assert.equal(actions(shell, 'submit').length, 0)
  self.onSubmit()
  self.onSubmit()
  assert.deepEqual(actions(shell, 'submit').map(e => [...e.d.detail.order]), [['c1', 'c0', 'c2']])
})

test('抽卡滑动不开奖，双击只抽一次', t => {
  const { self, shell } = open(t, 'random')
  self.onTouch({ touches: [{ clientX: 260, clientY: 280 }] })
  self.onSwipe({ changedTouches: [{ clientX: 50, clientY: 300 }] })
  assert.equal(actions(shell, 'draw').length, 0)
  const pick = event({ di: self.data.front.di })
  self.onPick(pick)
  self.onPick(pick)
  assert.equal(actions(shell, 'draw').length, 1)
})

test('计步未达标只申请同步或刷新，达标后只领一次', t => {
  const inline = open(t, 'steps')
  inline.self.onRefresh()
  assert.equal(actions(inline.shell, 'refresh').length, 1)
  const { self, shell } = open(t, 'walk')
  self.onCta()
  assert.equal(actions(shell, 'sync').length, 1)
  assert.equal(actions(shell, 'claim').length, 0)
  shell.props(props('walk', { todaySteps: 3000, reached: true }))
  self.onCta()
  self.onCta()
  assert.equal(actions(shell, 'claim').length, 1)
})

test('时段门禁离开时不计时，回来只通知一次到点', async t => {
  const { env, shell } = open(t, 'timewindow')
  shell.page('hide')
  await env.clock.tick(7200001)
  assert.equal(actions(shell, 'open').length, 0)
  shell.page('show')
  await env.clock.tick(3000)
  assert.equal(actions(shell, 'open').length, 1)
})

for (const ms of [1500, 5000]) test('停表 ' + ms + 'ms 只交一次本次成绩，离开停表', async t => {
  const { env, self, child, shell } = open(t, 'stopwatch')
  // 宿主把原生动画完成回调也模拟成 JS 计时器。与原生 setData 回调一样交给宿主时钟。
  const stage = self.selectComponent('#cy-play-stage')
  stage.animate = (selector, frames, duration, done) => { if (done) env.clock.own(done, duration) }
  self.onRun()
  child.props({ attemptId: 'a1' })
  await env.clock.wait(ms)
  self.onStop()
  const sent = actions(shell, 'submit')
  assert.equal(sent.length, 1)
  assert.equal(sent[0].d.detail.elapsedMs, ms)
  shell.destroy()
  await env.clock.tick(60)
  assert.equal(env.clock.count(), 0)
})
test('扫码重复帧只交一次，关闭后撤销等待，迟到帧不发事件', async t => {
  const { self, child } = open(t, 'scan')
  child.props({ kind: 'OVERLAY' })
  const frame = code => self.onScanCode({ detail: { result: code } })
  const submissions = () => child.events.filter(e => e.n === 'scanned').length
  frame('BLUE')
  frame('BLUE')
  assert.equal(submissions(), 1)
  child.props({ show: false })
  assert.equal(self._codeTimer, null)
  frame('WHITE')
  assert.equal(submissions(), 1)
})

for (const name of ['quiethold', 'shout']) test(name + ' 录音中离开，撤掉四类监听，旧录音帧不能交卷', async t => {
  const { self, env, shell } = open(t, name)
  const listeners = new Map()
  let stopped = 0
  const rec = { start() { listeners.get('Start')() }, stop() { stopped++ } }
  for (const key of ['FrameRecorded', 'Error', 'Stop', 'Start']) {
    rec['on' + key] = cb => listeners.set(key, cb)
    rec['off' + key] = cb => { if (cb === listeners.get(key)) listeners.delete(key) }
  }
  env.wx.getRecorderManager = () => rec
  self.onStart()
  assert.equal(listeners.size, 4)
  const frame = listeners.get('FrameRecorded')
  shell.page('hide')
  assert.equal(stopped, 1)
  assert.equal(listeners.size, 0)
  frame({ frameBuffer: new ArrayBuffer(512) })
  await env.clock.wait(9000)
  assert.equal(actions(shell, 'submit').length, 0)
  assert.deepEqual(env.errors, [])
})

test('街道罗盘按住途中退后台，撤掉监听且不记迟来的方向', async t => {
  const { self, env, shell } = open(t, 'streetseq')
  let handler, stopped = 0
  Object.assign(env.wx, {
    startCompass() {}, onCompassChange(fn) { handler = fn },
    offCompassChange(fn) { if (handler === fn) handler = null }, stopCompass() { stopped++ },
  })
  self.selectOwnerComponent = () => shell.self
  env.require(root + '/pages/playkit/utils/deduce-kit.js').observers['show, kit'].call(self, true, self.data.kit)
  self.onCompass()
  const late = handler
  handler({ direction: 90 })
  self.onHold()
  assert.equal(self.data.holding, true)
  shell.page('hide')
  env.require(root + '/pages/playkit/utils/deduce-kit.js').pageLifetimes.hide.call(self)
  assert.equal(stopped, 1)
  assert.equal(handler, null)
  late({ direction: 180 })
  await env.clock.wait(3100)
  assert.equal(self.data.dir, '')
  assert.equal(self.data.trail.length, 0)
})

for (const ms of [220, 610]) test('反应 ' + ms + 'ms，抢跑不结算，三轮交一次', async t => {
  const { self, env, shell, child } = open(t, 'reaction')
  self.onTap()
  self.onTap()
  assert.equal(actions(shell, 'submit').length, 0)
  child.props({ attemptId: 'r1' })
  for (let i = 0; i < 3; i++) {
    if (self.data.phase !== 'wait') self.onTap()
    assert.ok(await env.clock.until(() => self.data.phase === 'go', 5000) >= 0)
    await env.clock.wait(ms)
    self.onTap()
    assert.equal(actions(shell, 'submit').length, i === 2 ? 1 : 0)
  }
})

test('拍物成卡快门不回话能重拍，旧回话不能解锁下一次', async t => {
  const { self, env, shell } = open(t, 'objectcard')
  const shots = []
  env.wx.createCameraContext = () => ({ takePhoto: o => shots.push(o) })
  self.setData({ camOn: true })
  self.onShutter()
  assert.equal(shots.length, 1)
  await env.clock.wait(6000)
  assert.equal(self.data.busy, false)
  self.onShutter()
  assert.equal(shots.length, 2)
  shots[0].fail()
  assert.equal(self.data.busy, true)
  shell.destroy()
  await env.clock.tick(60)
  assert.equal(env.clock.count(), 0)
})

test('前一次相机权限探测晚到，不能关掉新相机', t => {
  const { self, env, child } = open(t, 'objectcard')
  const probes = []
  env.wx.getDeviceInfo = () => ({ platform: 'android' })
  env.wx.getSetting = o => probes.push(o)
  self._probeCam()
  child.props({ show: false })
  child.props({ show: true })
  assert.equal(probes.length, 2)
  probes[1].success({ authSetting: { 'scope.camera': true } })
  probes[0].success({ authSetting: { 'scope.camera': false } })
  assert.equal(self.data.camOn, true)
})

test('拍照授权在退出后返回，不得重新挂相机', async t => {
  const { self, env, shell } = open(t, 'photocheck')
  let auth
  env.wx.getDeviceInfo = () => ({ platform: 'android' })
  env.wx.authorize = o => { auth = o }
  self._askCam()
  shell.destroy()
  const seq = self._camSeq
  auth.success()
  await env.clock.wait(750)
  assert.equal(self._camSeq, seq)
  assert.equal(env.clock.count(), 0)
})

test('扫码弹层只有最外层 fixed，安卓遮罩与取景框不能再套 fixed', () => {
  const read = ext => require('node:fs').readFileSync(root + '/pages/playkit/components/playkit-scan/index.' + ext, 'utf8')
  const sheet = read('wxml').split('class="sc__sheet ')[1]
  assert.ok(sheet)
  assert.match(sheet, /^[^>]*>\s*<view class="sc__mask" style="position:absolute"[^>]*><\/view>\s*<view class="sc__cam" style="position:absolute">/)
  assert.doesNotMatch(sheet, /position:\s*fixed/)
  assert.match(read('wxss'), /\.sc__sheet, \.sc__mask\s*\{[^}]*position:\s*fixed;[^}]*bottom:\s*0;/)
})

// 让真实页面等分包。只控制模块何时到，不提供替代的题壳或玩法。
for (const name of names) test(name + ' 首开等题壳时不双挂，包晚到沿用同一局', async () => {
  const file = require.resolve('../../../pages/play/utils/play-quiz.js')
  const own = require('node:module').createRequire(file)
  const { Clock } = require('../pet/lib/clock')
  const clock = new Clock()
  let release
  const gate = new Promise(resolve => { release = resolve })
  const requests = []
  own.async = path => {
    requests.push(path)
    return gate.then(() => own(path))
  }
  const pageModule = { exports: {} }
  const globals = clock.globals()
  const run = require('node:vm').compileFunction(require('node:fs').readFileSync(file, 'utf8'),
    ['module', 'require', 'setTimeout', 'clearTimeout'], { filename: file })
  run(pageModule, own, globals.setTimeout, globals.clearTimeout)
  const page = {
    ...pageModule.exports.methods(() => assert.fail('等包不应交题')),
    data: { dice: { on: true }, advancedPlay: { node: { nodeId: 7 }, show: true }, playKit: {} },
    setData(p, cb) { Object.assign(this.data, p); if (cb) cb() },
  }
  const state = props(name)
  page.data.playKit = page._quizTake(state)
  page.data.playKit = page._quizTake(state)
  if (name === 'qa' || name === 'sort') {
    assert.equal(page.data.playKit.quiz, 'wait')
    assert.equal(requests.filter(p => p.endsWith('/contract.js')).length, 1)
    await clock.tick(2499)
    assert.equal(page.data.playKit.quiz, 'wait')
    await clock.tick(1)
    assert.equal(page.data.playKit.quiz, undefined)
    assert.equal(page.data.playKit.show, true)
    const pending = page._quizP
    release()
    await pending
    assert.equal(page._quizC, own('../../playrun/components/q-shell/contract.js'))
    assert.equal(page.data.playKit.quiz, undefined)
  } else {
    assert.equal(requests.length, 0)
    assert.equal(page.data.playKit, state)
    release()
  }
  assert.equal(page.data.playKit.kit, state.kit)
  assert.equal(clock.count(), 0)
  assert.deepEqual(clock.errors, [])
})

test('调音台试听时切后台停声，卸载销毁，迟到的播放和错误回调无效', async t => {
  const { env, shell, child, self } = open(t, 'mixer')
  let plays = 0, stops = 0, destroyed = 0
  const ctx = {
    onPlay(fn) { this.began = fn }, onEnded(fn) { this.ended = fn },
    onStop(fn) { this.stopped = fn }, onError(fn) { this.error = fn },
    play() { plays++; this.began() }, stop() { stops++; this.stopped() }, destroy() { destroyed++ },
  }
  env.wx.createInnerAudioContext = () => ctx
  child.props({ audioBefore: 'wxfile://clip' })
  self.onPlay()
  assert.equal(plays, 1)
  assert.equal(self.data.spinning, true)
  shell.page('hide')
  assert.ok(stops >= 1)
  assert.equal(self.data.spinning, false)
  shell.destroy()
  assert.equal(destroyed, 1)
  ctx.began()
  ctx.error()
  await env.clock.tick(60)
  assert.equal(child.late || 0, 0)
  assert.equal(env.clock.count(), 0)
  assert.deepEqual(env.errors, [])
})
