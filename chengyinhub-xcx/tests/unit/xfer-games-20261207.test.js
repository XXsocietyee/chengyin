// 2026-12-07 原型 → 正式 · 玩法通道(xfer/games):业主规则「按钮,不要滑动」等新行为的单测。
const test = require('node:test')
const { zhSource } = require('../helpers/i18n-zh-source.js')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.join(__dirname, '..', '..')
const read = (rel) => zhSource(path.join(ROOT, rel))

function mountComponent(rel, props = {}) {
  let def
  const prev = global.Component
  if (typeof global.Behavior !== 'function') global.Behavior = (b) => b
  global.Component = (d) => { def = d }
  const file = path.join(ROOT, rel)
  delete require.cache[require.resolve(file)]
  try { require(file) } finally { global.Component = prev }
  const data = {}
  for (const [k, v] of Object.entries(def.properties || {})) data[k] = (v && typeof v === 'object' && 'value' in v) ? v.value : undefined
  Object.assign(data, JSON.parse(JSON.stringify(def.data || {})), props)
  const events = []
  const vm = Object.assign({ data, def, events }, def.methods || {})
  vm.setData = (patch) => { for (const [k, v] of Object.entries(patch)) vm.data[k] = v }
  vm.triggerEvent = (name, detail) => events.push({ name, detail })
  vm.selectComponent = () => null
  return vm
}

test('完成页勋章堆:没有拖动手势,上一枚 / 下一枚按钮轮转', () => {
  const wxml = read('pages/play/components/finish-medals/index.wxml')
  assert.doesNotMatch(wxml, /bindtouchmove|catchtouchmove|bindtouchstart/, '勋章堆不再接滑动')
  assert.match(wxml, /bindtap="onPrev"[^>]*aria-label="上一枚"/)
  assert.match(wxml, /bindtap="onNext"[^>]*aria-label="下一枚"/)
  const vm = mountComponent('pages/play/components/finish-medals/index.js')
  vm.def.observers.items.call(vm, [{ key: 'a' }, { key: 'b' }, { key: 'c' }])
  assert.deepEqual(vm.data.order, [0, 1, 2])
  vm.onNext(); assert.deepEqual(vm.data.order, [1, 2, 0])
  vm.onPrev(); assert.deepEqual(vm.data.order, [0, 1, 2])
  vm.onPrev(); assert.deepEqual(vm.data.order, [2, 0, 1])
  assert.match(vm.data.poses[2], /z-index:4/)
})

test('通关勋章屏:勋章堆不接拖动,两侧上一枚 / 下一枚按钮;没落定时先落定', () => {
  const wxml = read('pages/play/components/medal-screen/index.wxml')
  assert.doesNotMatch(wxml, /class="mstack"[^>]*bindtouch/, '勋章堆不再接滑动')
  assert.match(wxml, /bindtap="onPrev" aria-role="button" aria-label="上一枚"/)
  assert.match(wxml, /bindtap="onNext" aria-role="button" aria-label="下一枚"/)
  const vm = mountComponent('pages/play/components/medal-screen/index.js', { on: true, stats: [] })
  vm._order = [0, 1, 2]
  vm.onNext(); assert.deepEqual(vm.data.order, [1, 2, 0])
  vm.onPrev(); vm.onPrev(); assert.deepEqual(vm.data.order, [2, 0, 1])
  vm.data.on = false
  vm.onNext()
  assert.equal(vm.data.on, true, '没落定时点按钮 = 落定,不切')
  assert.deepEqual(vm.data.order, [2, 0, 1])
})

test('种类角标:正式全部 kit.type 都归到原型六类之一,qa 拍照模式归挑战', () => {
  const { KIND_OF_TYPE, kindOf } = require('../../pages/playkit/utils/kit-kind.js')
  const src = read('pages/playkit/components/playkit/index.js')
  const list = src.slice(src.indexOf('const KIT_TYPES = ['), src.indexOf('];', src.indexOf('const KIT_TYPES = [')))
  const types = [...list.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '').matchAll(/'([a-z0-9]+)'/g)].map((m) => m[1])
  assert.ok(types.length > 30, '读到了 KIT_TYPES')
  for (const t of types) assert.ok(KIND_OF_TYPE[t], t + ' 没有归类')
  assert.equal(kindOf({ type: 'qa', mode: 'shot' }), 'challenge')
  assert.equal(kindOf({ type: 'qa', mode: 'pick' }), 'qa')
  assert.equal(kindOf({ type: 'coinflip' }), 'luck')
  assert.equal(kindOf({ type: 'nope' }), 'play')
})

test('gameskin.wxss:token 从外观变量派生、六枚角标齐全、不新增 @keyframes,只由台面引入', () => {
  const css = read('pages/playkit/style/gameskin.wxss')
  for (const k of ['qa', 'reason', 'play', 'challenge', 'luck', 'scan']) assert.match(css, new RegExp('\\.gk-badge--' + k + ' \\.gk-badge__i \\{ -webkit-mask-image: url\\("data:image/svg\\+xml,'))
  assert.match(css, /--gk-hi: var\(--lk-a, var\(--accent\)\)/)
  assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ''), /@keyframes|transition:\s*all/)
  assert.ok(Buffer.byteLength(css) < 7000, 'gameskin 控制在 7 KB 内')
  const stage = read('pages/playkit/components/play-stage/index.wxss')
  assert.match(stage, /@import "\/pages\/playkit\/style\/gameskin\.wxss";/)
  const wxml = read('pages/playkit/components/play-stage/index.wxml')
  assert.match(wxml, /class="st st-tapsurface gk-skin /)
  // 2026-12-10 VERDICT:回执兜底判对那一行也算通过,角标同样填满(原型 .gk:has(.gres.ok)>.gk__ic)
  assert.match(wxml, /gk-badge gk-badge--\{\{kind\}\} \{\{verdict === 'win' \|\| doneTap \|\| \(rcpt && rcpt\.ok\) \? 'gk-badge--done' : ''\}\}/)
})

test('背包道具预渲染图:按名字认原型五件,商家配了图就不用;宠物按主题选装扮', () => {
  const { itemArtFor, petArtFor, BASE } = require('../../pages/play/utils/item-art.js')
  assert.equal(itemArtFor('桂花糕'), BASE + 'items/cake.png')
  assert.equal(itemArtFor('一杯凉茶'), BASE + 'items/tea.png')
  assert.equal(itemArtFor('护身符'), BASE + 'items/charm.png')
  assert.equal(itemArtFor('创可贴'), BASE + 'items/plaster.png')
  assert.equal(itemArtFor('旧车票'), BASE + 'items/ticket.png')
  assert.equal(itemArtFor('黄铜钥匙'), '')
  assert.equal(petArtFor(9913301, 'happy'), BASE + 'pet/postman-happy.png')
  assert.equal(petArtFor(1), BASE + 'pet/cat-idle.png')
  for (const f of ['cake', 'tea', 'charm', 'plaster', 'ticket']) assert.ok(fs.existsSync(path.join(ROOT, '..', 'assets/xfer-20261207/items', f + '.png')), f + ' 源图在仓里待上传')
  const manifest = JSON.parse(read('../docs/handoff/xfer-20261207-oss-manifest-games.json'))
  assert.ok(manifest.files.some((m) => m.key === 'upload/xfer-20261207/items/cake.png'), 'OSS 清单登记了')
  const bag = read('pages/play/utils/theme-backpack.js')
  assert.match(bag, /art: i\.image \? '' : itemArtFor\(/)
  // 2026-12-07 cloud-bag:背包格搬进 components/proto-bag(原型 .bag2__slot);图挂掉经 bind:arterror 回到页面 onThemeItemArtError
  const wxml = read('pages/playkit/components/proto-bag/index.wxml')
  assert.match(wxml, /wx:elif="\{\{item\.art\}\}" class="pb-art" src="\{\{item\.art\}\}" mode="aspectFit" data-i="\{\{index\}\}" binderror="onArtError"/)
  assert.match(read('pages/play/theme-backpack.wxml'), /bind:arterror="onThemeItemArtError"/)
})

test('拍照审核弹出取景:底栏 从相册选 / 快门 / 重拍,提交后 WXS 绿色扫屏;AI 参考分只认服务端', () => {
  const wxml = read('pages/playkit/components/playkit-photocheck/index.wxml')
  assert.match(wxml, /<wxs module="wash" src="\.\.\/\.\.\/utils\/wxs\/wash\.wxs" \/>/)
  assert.match(wxml, /class="pcw" change:on="\{\{wash\.run\}\}" on="\{\{judging \? 1 : 0\}\}"/)
  assert.match(wxml, /bindtap="onPickAlbum"[\s\S]*?>从相册选</)
  assert.match(wxml, /wx:if="\{\{aiScore && aiScore\.score > 0\}\}"/)
  const wxs = read('pages/playkit/utils/wxs/wash.wxs')
  assert.match(wxs, /var K = 210;/)
  assert.doesNotMatch(wxs, /\bconst\b|\blet\b|=>/, 'WXS 只认 ES5')
  const css = read('pages/playkit/components/playkit-photocheck/index.wxss').replace(/\/\*[\s\S]*?\*\//g, '')
  assert.doesNotMatch(css, /@keyframes/)
  const view = require('../../pages/play/utils/playkit-view.js')
  const pick = (seg) => view.pickPlayKit({ sessionId: 1, version: 1, playKit: { photoCheck: Object.assign({ title: 't' }, seg) } })
  assert.equal(pick({}).aiScore, null, '没给分不造分')
  assert.equal(pick({ aiScore: { score: 0 } }).aiScore, null)
  assert.deepEqual(pick({ aiScore: { score: 88, comment: '路名清楚' } }).aiScore, { score: 88, comment: '路名清楚', note: '' })
})

test('拍照审核:快门只开相机,「从相册选」只开相册,判定前不发任何请求', () => {
  // camera-r7b:快门只从取景卡里的实时相机拍(takePhoto),不再开整屏系统相机;「从相册选」只开相册
  const calls = []
  const prev = global.wx
  global.wx = { chooseMedia: (o) => { calls.push(o.sourceType.join('+')); o.success({ tempFiles: [{ tempFilePath: 'wxfile://a.jpg', size: 1 }] }) },
    createCameraContext: () => ({ takePhoto: (o) => { calls.push('takePhoto'); o.success({ tempImagePath: 'wxfile://a.jpg' }) } }), vibrateShort() {}, getWindowInfo: () => ({}) }
  try {
    const vm = mountComponent('pages/playkit/components/playkit-photocheck/index.js', { show: true })
    vm.data.liveCam = true
    vm.onShoot()
    assert.equal(vm.data.pendingPath, 'wxfile://a.jpg')
    vm.onRetake()
    vm.onShoot()
    vm.data.pendingPath = ''
    vm.onPickAlbum()
    assert.deepEqual(calls, ['takePhoto', 'takePhoto', 'album'])
    assert.deepEqual(vm.events, [], '只预览,不上传')
  } finally { global.wx = prev }
})

test('听歌识曲:文字开关换成圆钮 + 波形,已播比例点亮对应根数,进度来自页面', () => {
  const wxml = read('pages/playkit/components/playkit-qa/index.wxml')
  assert.doesNotMatch(wxml, />\{\{playing \? '暂停' : '播放这段'\}\}</, '文字开关已换掉')
  assert.match(wxml, /class="qa__bar \{\{index < litBars \? 'qa__bar--on' : ''\}\}"/)
  assert.match(read('pages/playkit/components/playkit/index.wxml'), /audio-position="\{\{kit\.position\}\}" audio-duration="\{\{kit\.duration\}\}"/)
  const vm = mountComponent('pages/playkit/components/playkit-qa/index.js')
  const obs = vm.def.observers['audioPosition, audioDuration']
  // 2026-12-07 业主「与 HTML 一模一样」(kitsA):原型 musicPlayer 是 46 根条(原 17 根),时间是两端「已播 / 总长」(.mpl__time),不再是一枚合并标签
  obs.call(vm, 0, 0); assert.equal(vm.data.litBars, 0); assert.equal(vm.data.audioPos, '0:00'); assert.equal(vm.data.audioTotal, '')
  obs.call(vm, 0, 75); assert.equal(vm.data.audioTotal, '1:15')
  obs.call(vm, 30, 60); assert.equal(vm.data.litBars, 23); assert.equal(vm.data.audioPos, '0:30'); assert.equal(vm.data.audioTotal, '1:00')
  obs.call(vm, 90, 60); assert.equal(vm.data.litBars, 46)
})

test('完局页逐站结果:只读服务端战报 nodes,没计分不写分,认不出的完成方式不乱写', () => {
  const { recapRows } = require('../../pages/play/utils/finish-result.js')
  assert.deepEqual(recapRows(null), [])
  assert.deepEqual(recapRows({ nodes: [] }), [])
  const rows = recapRows({ nodes: [
    { nodeId: 1, name: '永嘉路', completionMode: 'SOLVED', score: 70, scored: true },
    { nodeId: 2, name: '步高里', completionMode: 'SKIPPED', score: 0, scored: false },
    { nodeId: 3, name: '邮政大楼', completionMode: 'WHATEVER', scored: true, score: 100 },
    { nodeId: null, name: '坏数据' },
  ] })
  assert.deepEqual(rows.map((r) => [r.no, r.name, r.mode, r.score]), [[1, '永嘉路', '解开', '70'], [2, '步高里', '跳过', ''], [3, '邮政大楼', '', '100']])
  const page = read('pages/play/index.js')
  assert.match(page, /finishRecap: finishResult\.recapRows\(report\)/)
  assert.match(read('pages/play/index.wxml'), /<view class="fsec" wx:if="\{\{finishRecap\.length\}\}">/)
})
