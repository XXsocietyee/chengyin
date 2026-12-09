/* 拍照审核 · 取景轮廓(S1，2026-09-22 现场感三件套)
 *
 * 契约口径三条，各钉一条断言：
 *   ① 轮廓是**题面不是答案** —— 开局就随 requirement 下发，不等 passed；
 *   ② 轮廓是**取景辅助不是判定条件** —— 没配 frameUrl 时玩家行为与今天逐字相同，
 *      取景器起不来 / 轮廓图没加载出来，都必须还能把这一张拍完；
 *   ③ 判定仍然只在服务端按 requirement 判 —— 客户端不算「对齐度」，也不把对齐塞进 shoot。
 * 每条都配一个「构造坏版本必须真红」的负控：绿是廉价的。
 */
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const test = require('node:test')

const ROOT = path.resolve(__dirname, '../..')
const VIEW_REL = 'pages/play/utils/playkit-view.js'
const COMPONENT_REL = 'pages/playkit/components/playkit-photocheck/index.js'
const COMPONENT_WXML = 'pages/playkit/components/playkit-photocheck/index.wxml'
const DISPATCH_REL = 'pages/playkit/components/playkit/index.wxml'
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')

/** 只喂一个 photoCheck 段，拿玩家端视图。 */
function photoCheckView(seg) {
  const { pickPlayKit } = require(path.join(ROOT, VIEW_REL))
  return pickPlayKit({ sessionId: 's1', version: 1, playKit: { photoCheck: seg } }, new Date(2026, 8, 22, 12))
}

// ==================== ① 视图层透传 ====================

test('★配了取景轮廓就透传到玩家端视图，不透明度缺省四成', () => {
  const out = photoCheckView({
    title: 't', requirement: 'r', frameUrl: '/profile/upload/school_gate.png',
  }).frameUrl
  assert.equal(out, '/profile/upload/school_gate.png')
  const kit = photoCheckView({ title: 't', requirement: 'r', frameUrl: '/profile/a.png' })
  assert.equal(kit.frameOpacity, 40, '商家没填不透明度时按四成，别把 undefined 丢给 style 去乘')
})

test('★不透明度越界夹回 0 至 100，与后端同一口径', () => {
  assert.equal(photoCheckView({ frameUrl: '/a.png', frameOpacity: 999 }).frameOpacity, 100)
  assert.equal(photoCheckView({ frameUrl: '/a.png', frameOpacity: -5 }).frameOpacity, 0)
  assert.equal(photoCheckView({ frameUrl: '/a.png', frameOpacity: '60' }).frameOpacity, 60)
  assert.equal(photoCheckView({ frameUrl: '/a.png', frameOpacity: 'abc' }).frameOpacity, 40)
})

test('★两个键恒产出 —— 分发器绑了 kit.frameUrl，缺一个就是那行绑定静默失效', () => {
  const kit = photoCheckView({ title: 't', requirement: 'r' })
  assert.ok('frameUrl' in kit && 'frameOpacity' in kit, '没配时也要有默认形状:' + Object.keys(kit))
  assert.equal(kit.frameUrl, '', '没配 = 空串，组件靠它判断走不走取景分支')
})

// ==================== ② 组件分支：没配 = 与今天逐字相同 ====================

/** 载入组件定义（stub Component / Behavior），并造一个带 methods 的实例。 */
function loadComponent(abs) {
  const prevComponent = global.Component
  const prevBehavior = global.Behavior
  let captured = null
  global.Component = (o) => { captured = o }
  global.Behavior = (config) => config
  try {
    delete require.cache[require.resolve(abs)]
    require(abs)
  } finally {
    global.Component = prevComponent
    global.Behavior = prevBehavior
  }
  assert.ok(captured, abs + ' 必须导出组件定义')
  return captured
}

function instanceOf(component, props) {
  const inst = {
    data: Object.assign({}, component.data, props || {}),
    setData(patch) { Object.assign(this.data, patch) },
  }
  for (const [name, fn] of Object.entries(component.methods || {})) {
    if (typeof fn === 'function') inst[name] = fn.bind(inst)
  }
  return inst
}

/** 装一台只有 chooseMedia 的假 wx，记下都被调了什么。 */
function fakeWx(overrides) {
  const calls = []
  const toasts = []
  const prev = global.wx
  global.wx = Object.assign({
    chooseMedia: (opts) => {
      calls.push('chooseMedia')
      opts.success({ tempFiles: [{ tempFilePath: 'wxfile://picked.jpg', size: 456 }] })
    },
    createCameraContext: () => ({
      takePhoto: (opts) => {
        calls.push('takePhoto')
        opts.success({ tempImagePath: 'wxfile://framed.jpg' })
      },
    }),
    vibrateShort: () => {},
    // 降级路径都要给玩家一句话，假 wx 没有原生 toast 会直接抛，把「该说话」这件事记下来即可
    showToast: (opts) => { toasts.push(opts && opts.title) },
    hideToast: () => {},
  }, overrides || {})
  return { calls, toasts, restore: () => { global.wx = prev } }
}

const COMPONENT_ABS = path.join(ROOT, COMPONENT_REL)

/* 2026-12-09 proto/camera-r7b(业主「拍照格式还不对,原格式是上半屏取景框」):整屏取景层(.pcv / framing / onFrame*)退场。
 * 拍照只剩原型 .pvpop 上半屏取景卡:卡里是实时相机,作者配的轮廓直接浮在卡里的实时画面上;快门恒从这台相机拍,
 * 不再开整屏系统相机。下面几条把原来「取景层」的契约逐条改成取景卡里的同一件事。 */
test('★没配 frameUrl 时快门从取景卡的实时相机拍,shoot 载荷形状不变', () => {
  const inst = instanceOf(loadComponent(COMPONENT_ABS), { frameUrl: '', liveCam: true })
  inst.triggerEvent = (name, detail) => { inst.emitted = { name, detail } }
  const wx = fakeWx()
  try {
    inst.onShoot()
    inst.onShoot()   // CG-ALL-29:预览后点「提交这张」才抛 shoot
    inst._clearSend()
  } finally {
    wx.restore()
  }
  assert.deepEqual(wx.calls, ['takePhoto'], '有实时相机却动了别的调用:' + wx.calls)
  assert.equal(inst.emitted.name, 'shoot')
  assert.deepEqual(Object.keys(inst.emitted.detail).sort(), ['size', 'tempFilePath'], 'shoot 的载荷形状必须与今天逐字相同')
})

test('★配了 frameUrl 时同样在取景卡里拍,不进整屏层、不调 chooseMedia', () => {
  const inst = instanceOf(loadComponent(COMPONENT_ABS), { frameUrl: '/profile/a.png', liveCam: true })
  inst.triggerEvent = (name, detail) => { inst.emitted = { name, detail } }
  const wx = fakeWx()
  try {
    inst.onShoot()
    assert.equal(inst.emitted, undefined, 'CG-ALL-29:拍完先预览,不上传')
    inst.onShoot()
    inst._clearSend()
  } finally {
    wx.restore()
  }
  assert.deepEqual(wx.calls, ['takePhoto'])
  assert.equal(inst.emitted.detail.tempFilePath, 'wxfile://framed.jpg')
  assert.equal(inst.data.framing, undefined, '整屏取景层的状态已经退场')
})

test('★卡里的相机起不来:回落占位,快门先要相机权限(不开整屏系统相机),相册照常', () => {
  const inst = instanceOf(loadComponent(COMPONENT_ABS), { frameUrl: '/profile/a.png', liveCam: true })
  inst.triggerEvent = (name, detail) => { inst.emitted = { name, detail } }
  const asked = []
  const wx = fakeWx({ authorize: (o) => { asked.push(o.scope); o.fail({ errMsg: 'authorize:fail auth deny' }) }, showModal() {} })
  try {
    inst.onCamError()
    inst.onShoot()
  } finally {
    wx.restore()
  }
  assert.equal(inst.data.liveCam, false, '镜头起不来还挂着相机 = 黑框')
  assert.equal(inst.data.camErr, undefined, '取景不可用是实例状态，不进 data(U4 零消费字段门禁)')
  assert.equal(inst._camErr, true, '要记住取景不可用，别下一次又撞一遍')
  assert.deepEqual(asked, ['scope.camera'])
  assert.deepEqual(wx.calls, [], '不许回落到整屏系统相机:' + wx.calls)
  const album = fakeWx()
  try { inst.onPickAlbum() } finally { album.restore() }
  assert.deepEqual(album.calls, ['chooseMedia'], '「从相册选」必须还在')
})

test('★轮廓图自己加载失败：只藏掉那条线，快门照常', () => {
  const inst = instanceOf(loadComponent(COMPONENT_ABS), { frameUrl: '/profile/a.png', liveCam: true })
  inst.onOutlineError()
  assert.equal(inst.data.outlineFailed, true)
  inst.triggerEvent = (name, detail) => { inst.emitted = { name, detail } }
  const wx = fakeWx()
  try {
    inst.onShoot()
    inst.onShoot()
    inst._clearSend()
  } finally {
    wx.restore()
  }
  assert.equal(inst.emitted.detail.tempFilePath, 'wxfile://framed.jpg', '藏线之后快门必须还能拍')
})

test('★过了 / 定局之后快门不再拍', () => {
  // R11 g1 F3:定局只认服务端 passed(含保底放过 passed+flagged)
  for (const flag of [{ passed: true }, { passed: true, flagged: true }]) {
    const inst = instanceOf(loadComponent(COMPONENT_ABS), Object.assign({ frameUrl: '/profile/a.png', liveCam: true }, flag))
    const wx = fakeWx()
    try {
      inst.onShoot()
    } finally {
      wx.restore()
    }
    assert.deepEqual(wx.calls, [], JSON.stringify(flag) + ' 之后还能拍 = 能继续交第二张')
  }
})

// ==================== ③ 渲染与接线（静态契约） ====================

test('★轮廓浮在取景卡的实时画面上,camera 挂 binderror,没有整屏取景层', () => {
  const wxml = read(COMPONENT_WXML)
  const card = wxml.slice(wxml.indexOf('class="pc__pop"'), wxml.indexOf('</cy-play-stage>'))
  assert.match(card, /<camera[^>]*binderror="onCamError"/, 'camera 没挂 binderror —— 相机被拒就是静默黑屏')
  assert.match(card, /<image wx:if="\{\{frameUrl && !outlineFailed && liveCam[^"]*\}\}" class="pc__outline" src="\{\{frameUrl\}\}"[^>]*binderror="onOutlineError"/, '轮廓要在取景卡里、挂 binderror')
  assert.doesNotMatch(wxml, /class="pcv"/, '整屏取景层已退场')
  assert.equal((wxml.match(/<camera\b/g) || []).length, 1, '一个组件只挂一台相机')
})

test('★分发器把 frame-url / frame-opacity 喂给组件', () => {
  const wxml = read(DISPATCH_REL)
  const start = wxml.indexOf('cy-playkit-photocheck')
  const block = wxml.slice(start, wxml.indexOf('bind:shoot', start))
  assert.ok(block.length > 0, '分发器里没有 photocheck 分支')
  assert.match(block, /frame-url="\{\{kit\.frameUrl\}\}"/, 'frameUrl 没绑给组件')
  assert.match(block, /frame-opacity="\{\{kit\.frameOpacity\}\}"/, 'frameOpacity 没绑给组件')
})

test('★客户端不算对齐度：取景不引入任何本地图案判定，shoot 也不带分数', () => {
  const src = read(COMPONENT_REL)
  for (const dead of ['getImageData', 'createOffscreenCanvas', 'scoreOf', 'align', 'threshold']) {
    assert.equal(src.includes(dead), false, dead + ' 出现在取景组件里 —— 对齐度是能被伪造的假判定')
  }
})

test('★商家端没配轮廓时，编辑页存的配置里不出现空 frameUrl', () => {
  const config = require(path.join(ROOT, 'pages/publish/utils/publish/advanced-game-config.js'))
  const model = config.normalize({
    photoCheck: {
      enabled: true, title: '拍一张窗外', requirement: '要拍到窗', maxTries: 3,
      fallback: 'retake', xp: 0, frameUrl: '', frameOpacity: 40,
    },
  })
  assert.equal('frameUrl' in model.photoCheck, false, '空串留在配置里，服务端会判成非法地址')
  assert.equal('frameOpacity' in model.photoCheck, false, '没有轮廓还留一个不透明度 = 存了个没人读的数')
  const kept = config.normalize({
    photoCheck: {
      enabled: true, title: '拍一张窗外', requirement: '要拍到窗', maxTries: 3,
      fallback: 'retake', xp: 0, frameUrl: '/profile/a.png', frameOpacity: 999,
    },
  })
  assert.equal(kept.photoCheck.frameOpacity, 100, '越界值要在落库前夹回合法')
})

// ==================== 负控：坏版本必须真红 ====================

/** 把 playkit-view.js 连同它的依赖抄到临时目录、按 patch 改坏，再 require 回来。 */
function loadPatchedView(patch) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pc-frame-negctl-'))
  const viewAbs = path.join(ROOT, VIEW_REL)
  // 按仓库里的相对位置搭一棵小树:playkit-view 的相对 require(同级 playkit-steps、
  // 上三级 utils/object-card)在临时目录里才解析得到
  const viewDir = path.join(dir, path.dirname(VIEW_REL))
  fs.mkdirSync(viewDir, { recursive: true })
  fs.mkdirSync(path.join(dir, 'utils'), { recursive: true })
  fs.copyFileSync(path.join(path.dirname(viewAbs), 'playkit-steps.js'), path.join(viewDir, 'playkit-steps.js'))
  fs.copyFileSync(path.join(path.dirname(viewAbs), 'playkit-r5-segments.js'), path.join(viewDir, 'playkit-r5-segments.js'))
  fs.copyFileSync(path.join(path.dirname(viewAbs), 'sensor-contract.js'), path.join(viewDir, 'sensor-contract.js'))
  fs.copyFileSync(path.join(path.dirname(viewAbs), 'playkit-questo.js'), path.join(viewDir, 'playkit-questo.js'))
  fs.copyFileSync(path.join(path.dirname(viewAbs), 'keep-numerals.js'), path.join(viewDir, 'keep-numerals.js'))
  fs.copyFileSync(path.join(ROOT, 'utils/object-card.js'), path.join(dir, 'utils/object-card.js'))
  fs.copyFileSync(path.join(ROOT, 'utils/datetime.js'), path.join(dir, 'utils/datetime.js'))
  fs.copyFileSync(path.join(ROOT, 'utils/object-card-reveal.js'), path.join(dir, 'utils/object-card-reveal.js'))
  const target = path.join(viewDir, 'playkit-view.js')
  const original = fs.readFileSync(viewAbs, 'utf8')
  const patched = patch(original)
  assert.notEqual(patched, original, '负控构造失败：这一刀没砍到任何东西，测出来的绿是假的')
  fs.writeFileSync(target, patched)
  try {
    return { mod: require(target), cleanup: () => fs.rmSync(dir, { recursive: true, force: true }) }
  } catch (e) {
    fs.rmSync(dir, { recursive: true, force: true })
    throw e
  }
}

test('负控：把 frameUrl 透传那一行删掉，透传断言必须红', () => {
  const { mod, cleanup } = loadPatchedView(
    (src) => src.replace("    frameUrl: seg.frameUrl || '',\n", ''))
  try {
    const kit = mod.pickPlayKit(
      { sessionId: 's1', version: 1, playKit: { photoCheck: { frameUrl: '/profile/a.png' } } },
      new Date(2026, 8, 22, 12))
    assert.equal(kit.frameUrl, undefined,
      '负控失败：删掉透传之后视图里仍然带着 frameUrl —— 上面那条断言根本没在看这一行')
  } finally {
    cleanup()
  }
})

test('负控：去掉不透明度的夹紧，越界值必须能原样漏出去', () => {
  const { mod, cleanup } = loadPatchedView(
    (src) => src.replace('  return Math.max(0, Math.min(100, raw));', '  return raw;'))
  try {
    const kit = mod.pickPlayKit(
      { sessionId: 's1', version: 1, playKit: { photoCheck: { frameUrl: '/a.png', frameOpacity: 999 } } },
      new Date(2026, 8, 22, 12))
    assert.equal(kit.frameOpacity, 999, '负控失败：夹还在，这条负控没构造出坏版本')
  } finally {
    cleanup()
  }
})

test('负控：把轮廓的挂载条件拆掉，「轮廓浮在取景卡里」必须红', () => {
  const src = read(COMPONENT_WXML)
  const stripped = src.replace(/<image wx:if="\{\{frameUrl && [^"]*\}\}" class="pc__outline"/, '<image wx:if="{{false}}" class="pc__outline"')
  assert.notEqual(stripped, src, '负控构造失败：轮廓的挂载条件已经不是预期形状')
  assert.equal(/wx:if="\{\{frameUrl && /.test(stripped), false, '拆完之后还留着同一个入口 —— 上一条断言没真砍')
})

test('★内嵌也只有取景层:分发器给拍照审核恒传 inline=false(故事流里拍照站只是一行链接)', () => {
  assert.match(read(DISPATCH_REL), /cy-playkit-photocheck wx:elif="\{\{kit\.type === 'photocheck'\}\}"[\s\S]*?inline="\{\{false\}\}"/)
})

test('★快门连着失败两次就收掉相机、留相册 —— binderror 不响的那些机型只能靠这条', () => {
  const inst = instanceOf(loadComponent(COMPONENT_ABS), { frameUrl: '/profile/a.png', liveCam: true })
  inst.triggerEvent = (name, detail) => { inst.emitted = { name, detail } }
  const wx = fakeWx({
    createCameraContext: () => ({
      takePhoto: (opts) => { wxCalls.push('takePhoto'); opts.fail({ errMsg: 'takePhoto:fail' }) },
    }),
  })
  const wxCalls = wx.calls
  try {
    inst.onShoot()
    assert.deepEqual(wx.calls, ['takePhoto'], '第一次失败先让玩家再按一次')
    inst.onShoot()
  } finally {
    wx.restore()
  }
  assert.equal(inst.data.liveCam, false, '连着两次拍不上仍挂着相机，玩家被卡在取景卡里')
  assert.ok(!wx.calls.includes('chooseMedia'), '不回落到整屏系统相机')
  assert.ok(String(wx.toasts[0] || '').length > 0, '要给玩家一句话(去相册选)')
})
