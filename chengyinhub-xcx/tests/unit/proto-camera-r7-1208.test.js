/* proto/camera-r7(2026-12-09,REVIEW-r7-paper kitsB 1):拍照审核 / 问答拍照 / 拍物成卡的取景卡里是满框实时相机,
 * 不再是黑底小相机图标。只桩微信 API,组件方法走真的。
 * ① 取景卡里挂 <camera device-position=back flash=off>,括号 / 标题 / ✕ / 取景中胶囊照旧在;
 * ② 快门走 CameraContext.takePhoto,拍下照旧进预览 → 「提交」→ 抛 shoot(上传 + 提交那条路不变);
 * ③ 开发者工具、权限已拒、相机报错:回落到占位图标,「从相册选」还在;
 * ④ 内嵌不挂相机。 */
const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.join(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')

function load(rel) {
  const p = require.resolve(path.join(ROOT, rel))
  let def
  const prev = global.Component
  global.Behavior = global.Behavior || ((b) => b)
  global.Component = (o) => { def = o }
  delete require.cache[p]
  require(p)
  global.Component = prev
  return def
}

function stubWx(opts) {
  const o = Object.assign({ platform: 'ios', camera: undefined, photo: 'wxfile://live.jpg' }, opts)
  const calls = { take: 0, media: [] }
  global.wx = {
    getDeviceInfo: () => ({ platform: o.platform }),
    getSetting: ({ success }) => success({ authSetting: o.camera === undefined ? {} : { 'scope.camera': o.camera } }),
    createCameraContext: () => ({ takePhoto: ({ success }) => { calls.take++; success({ tempImagePath: o.photo }) } }),
    chooseMedia: (a) => { calls.media.push(a.sourceType); calls.lastMedia = a },
    vibrateShort() {}, showToast() {},
  }
  return calls
}

function makePc(props) {
  const def = load('pages/playkit/components/playkit-photocheck/index.js')
  const events = []
  const inst = {
    data: Object.assign(JSON.parse(JSON.stringify(def.data)),
      { show: true, inline: false, reducedMotion: true, title: '拍一张“梧桐”', frameUrl: '', lastUrl: '', passed: false, judging: false, recordOnly: false }, props || {}),
    setData(u) { Object.assign(this.data, u) },
    triggerEvent(n, d) { events.push([n, d]) },
  }
  Object.assign(inst, def.methods)
  inst.events = events
  return inst
}

test('★取景卡里挂原生相机(后置、关闪光),整屏取景照业主 12-11 参考:没有括号 / 取景中胶囊,卡底 ‹ 快门 ⋯', () => {
  const wxml = read('pages/playkit/components/playkit-photocheck/index.wxml')
  const pv = wxml.slice(wxml.indexOf('class="pc__pop"'), wxml.indexOf('class="pc__box'))
  assert.match(pv, /<camera wx:if="\{\{liveCam && !passed\}\}" class="pc__cam" device-position="back" flash="off" binderror="onCamError"/)
  for (const k of ['pc__ttl', 'pc__ph']) assert.ok(pv.includes(k), '取景卡里少了 ' + k)
  for (const k of ['pc__c"', 'pc__tag', 'pc__x']) assert.ok(!wxml.includes(k), '业主 12-11 去掉了 ' + k)
  assert.match(wxml, /class="pc__fbar" wx:if="\{\{!inline && !fullPlay && !passed\}\}"/)
  assert.match(wxml, /bindtap="onMore"/)
  assert.match(read('pages/playkit/components/playkit-photocheck/index.wxss'), /\.pc__cam \{ position: absolute; left: 0; top: 0; display: block; width: 100%; height: 100%; \}/)   // pop-cam-1210:加 display:block(直接父层 .pc__pv 裁圆角,见 pop-cam-1210-camera-geometry)
  const oc = read('pages/playkit/components/playkit-objectcard/index.wxml')
  // 真机 z34 Q73:Skyline 下另要 camGo(玩家按过快门才挂),WebView 条件不变
  assert.match(oc, /<camera wx:if="\{\{phase === 'cam' && camOn && camReady && \(!_sky \|\| camGo\)\}\}" class="oc__live" device-position="back" flash="off"/)
  assert.match(oc, /camSoft\}\}" class="oc__live oc__live--off" aria-hidden="true"><cy-icon class="oc__ph" name="camera"/)
})

test('★真机:打开就挂相机,快门 takePhoto → 预览 → 提交抛 shoot(上传 + 提交那条路不变)', () => {
  const calls = stubWx()
  const pc = makePc()
  pc._armCam()
  assert.equal(pc.data.liveCam, true)
  assert.equal(pc._camShown(), true)
  pc.onShoot()
  assert.equal(calls.take, 1)
  assert.deepEqual(calls.media, [], '有实时相机时不该再弹系统相机')
  assert.equal(pc.data.pendingPath, 'wxfile://live.jpg')
  assert.equal(pc._camShown(), false, '拍下后卡里应是那张照片')
  pc.onShoot()                               // 「提交」
  assert.deepEqual(pc.events[0], ['shoot', { tempFilePath: 'wxfile://live.jpg', size: undefined }])
  pc._clearSend()
})

test('重拍回到实时取景,不立刻再拍;上一张没过时先换回取景再拍', () => {
  const calls = stubWx()
  const pc = makePc()
  pc._armCam()
  pc.onShoot()
  pc.onRetake()
  assert.equal(pc.data.pendingPath, '')
  assert.equal(calls.take, 1)
  assert.equal(pc._camShown(), true)

  const pc2 = makePc({ lastUrl: 'https://c/old.jpg' })
  pc2._armCam()
  assert.equal(pc2._camShown(), false, '上一张还摆在卡里')
  pc2.onShoot()
  assert.equal(calls.take, 1, '第一下只换回取景')
  assert.equal(pc2._camShown(), true)
  pc2.onShoot()
  assert.equal(calls.take, 2)
})

test('★开发者工具 / 权限已拒 / 相机报错 / 内嵌:不挂相机,回落占位图标;快门不开整屏系统相机,相册仍可选', () => {
  // camera-r7b:开发者工具里快门开相册;真机权限被拒先要一次权限,要到了把相机挂回取景卡
  {
    const calls = stubWx({ platform: 'devtools' })
    const pc = makePc()
    pc._armCam()
    assert.equal(pc.data.liveCam, false)
    pc.onShoot()
    assert.equal(calls.take, 0)
    assert.deepEqual(calls.media, [['album']])
  }
  {
    const calls = stubWx({ camera: false })
    let asked = 0
    global.wx.authorize = (o) => { asked++; global.wx.getSetting = ({ success }) => success({ authSetting: { 'scope.camera': true } }); o.success() }
    const pc = makePc()
    pc._armCam()
    assert.equal(pc.data.liveCam, false)
    pc.onShoot()
    assert.equal(asked, 1)
    assert.deepEqual(calls.media, [], '不开整屏系统相机')
    assert.equal(pc.data.liveCam, true, '权限要到了就把相机挂回取景卡')
    pc.onPickAlbum()
    assert.deepEqual(calls.media, [['album']])
  }
  stubWx()
  const pc = makePc()
  pc._armCam()
  pc.onCamError()   // 1.06:第一次报错先等 800ms 重挂一次(上一台相机未释放)
  assert.equal(pc.data.liveCam, false)
  pc.onCamError()   // 重挂还报错才放弃
  pc._armCam()
  assert.equal(pc.data.liveCam, false, '连报两次就不再挂')
  pc._clearCam()

  const inl = makePc({ inline: true })
  inl._armCam()
  assert.equal(inl.data.liveCam, false)
})

test('拍物成卡:开发者工具里不挂相机,卡里是占位图标(不是报错那句)', () => {
  stubWx({ platform: 'devtools' })
  const def = load('pages/playkit/components/playkit-objectcard/index.js')
  const oc = { data: Object.assign(JSON.parse(JSON.stringify(def.data)), { show: true, phase: 'cam' }), setData(u) { Object.assign(this.data, u) }, _shown: true }
  Object.assign(oc, def.methods)
  oc._probeCam()
  assert.equal(oc.data.camOn, false)
  assert.equal(oc.data.camSoft, true)
})
