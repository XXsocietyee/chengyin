'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { week, places } = require('../../subpackageP3/utils/growth-week')
const source = path => fs.readFileSync(require.resolve('../../' + path), 'utf8').trimEnd()
const flush = () => new Promise(resolve => setImmediate(resolve))

test('积分与成长同原明细和规则保持一致，不跨分包引用', () => {
  assert.equal(source('subpackageP3/utils/points-rows'), source('subpackageMember/points-history/rows'))
  assert.equal(source('subpackageP3/utils/points-rules'), source('subpackageMember/components/cy/profile/points-rules'))
  assert.deepEqual(places.map(p => p.level), [1,2,3,4,5,6])
})

test('北京时间周一零点跨月，周图只记录本周已发生收入，点亮上限不影响合计', () => {
  const t = Date.parse('2027-01-01T16:00:00Z')
  const result = week([
    { at:'2026-12-27', delta:80 }, { at:'2026-12-28', delta:20 },
    { at:'2027-01-02', delta:225 }, { at:'2027-01-02', delta:-10 }, { at:'2027-01-03', delta:22 }
  ], t)
  assert.equal(result.total, 245)
  assert.deepEqual(result.days.map(d => d.lit), [1,0,0,0,0,10,0])
  assert.equal(week([], Date.parse('2026-12-27T16:00:00Z')).days[0].date, '2026-12-28')
})

function mount(route, owner = '42') {
  const req = []
  const app = { getUserID: () => owner, getNickname: () => '测试者', sendRequest: opts => req.push(opts) }
  let p
  global.getApp = () => app
  global.wx = {}
  global.Page = config => { p = config }
  const path = require.resolve('../../' + route)
  delete require.cache[path]
  require(path)
  p.setData = values => Object.assign(p.data, values)
  return { req, p, switchTo(id) { owner = id }, find: url => req.find(r => r.url === url) }
}

const invite = 'subpackageJourney/pages/promo/index'
const oss = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/member-1214/r6/3d/'
const show = (p, panel) => p.openPanel({ currentTarget: { dataset: { panel } } })
const active = { eventType:5, status:1, value:19 }
async function loadPromo(h, rules) {
  const ready = h.p.load()
  h.find('/api/marketing/affiliate/summary').success({ code:200, data:{} })
  h.find('/api/points/result_list').success({ code:200, data:rules })
  await ready
}

test('邀请页游客不发私有请求，未启用、已删、重复、缺失的奖励均不得展示', async () => {
  const guest = mount(invite, '')
  await guest.p.load()
  assert.equal(guest.req.length, 0)
  assert.equal(guest.p.data.state, 'auth')
  for (const rows of [[], null, [{ ...active, status:0 }], [{ ...active, delFlag:1 }], [active, active]]) {
    const h = mount(invite)
    await loadPromo(h, rows)
    assert.equal(h.p.data.rule, '')
    assert.equal(h.req.length, 2)
  }
})

test('仅本人打开邀请海报后才取码、带邀请人分享；切号拒绝旧回包和旧收益', async () => {
  const h = mount(invite)
  await loadPromo(h, [active])
  assert.equal(h.p.data.rule, '19')
  show(h.p, 'records')
  assert.equal(h.p.onShareAppMessage().path, '/pages/index/index')
  assert.ok(h.p.onShareAppMessage().imageUrl.endsWith('/gift.png'))
  show(h.p, 'poster')
  assert.equal(h.p.onShareAppMessage().path, '/pages/index/index?inviter=42')
  h.switchTo('43')
  h.find('/api/user/player-code').success({ code:200, data:{ qr:oss + 'old.png' } })
  await flush()
  assert.equal(h.p.data.qr, '')
  assert.equal(h.p.onShareAppMessage().path, '/pages/index/index')
  h.p.onShow()
  assert.equal(h.p.data.panel, '')
  assert.equal(h.p.data.promo, null)
})

test('个人码拒绝非信任地址，关闭海报清理已获取的图片', async () => {
  const h = mount(invite)
  await loadPromo(h, [active])
  show(h.p, 'poster')
  h.req.at(-1).success({ code:200, data:{ qr:'https://invalid.example/denied.png' } })
  await flush()
  assert.equal(h.p.data.qr, '')
  h.p.loadCode()
  const qr = oss + 'code.png'
  h.req.at(-1).success({ code:200, data:{ qr } })
  await flush()
  assert.equal(h.p.data.qr, qr)
  h.p.closePanel()
  assert.equal(h.p.data.qr, '')
})

test('流水拒绝后到达的排行榜成功回包不得重开积分和排名', async () => {
  const h = mount('subpackageP3/pages/growthcenter/index/index')
  h.p.loadPoints()
  h.p.loadMyRank()
  h.find('/api/points/list').success({ code:403 })
  h.find('/api/points/result_list').success({ code:200, data:[active] })
  await flush()
  h.find('/api/growth/leaderboard').success({ code:200, data:{ metric:'point', period:'total', list:[], me:{ rank:7, score:100 } } })
  assert.equal(h.p.data.growthAccessDenied, true)
  assert.equal(h.p.data.rankLoaded, false)
  assert.deepEqual(h.p.data.tasks, [])
})

test('邀请卡：首屏与海报同一张卡，不再引用 3D 头像；入场只放平一次，减少动态时静止', async () => {
  const wxml = source(invite + '.wxml'), css = source(invite + '.wxss'), js = source(invite + '.js')
  assert.doesNotMatch(wxml + js, /av\{\{|'av'|iv-pic|iv-tile-|portraits/)
  assert.doesNotMatch(wxml, /gift\.png|\{\{art\}\}/)
  assert.match(wxml, /<template name="iv-card">.*cy_logo_mark\.png.*iv-chip.*\{\{me\}\}.*<\/template>/)
  assert.match(wxml, /class="iv-hero[^"]*"[^>]*><template is="iv-card"/)
  assert.match(wxml, /class="iv-poster">\s*<view aria-hidden="true"><template is="iv-card" data="\{\{me: '', skin: 'iv-mini'\}\}"/)
  const [, w, h] = css.match(/\.iv-card \{[^}]*width:(\d+)rpx; height:(\d+)rpx/)
  assert.ok(Math.abs(w / h - 85.6 / 53.98) < .01)
  // 入场是一次 transform 过渡（全仓 @keyframes 只减不增）：首帧挂 .iv-tilt，渲染回调里摘掉。
  const [, seconds] = css.match(/\.iv-card \{[^}]*transition:transform (\.\d+)s /)
  assert.ok(Number(seconds) <= .6)
  assert.match(css, /\.iv-tilt \{ transform:perspective\(\d+rpx\) translateY\(\d+rpx\) rotateX\(\d+deg\); \}/)
  assert.match(wxml, /class="iv-hero[^"]*"[^>]*><template is="iv-card" data="\{\{me, skin: flat \? '' : 'iv-tilt'\}\}"/)
  assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ''), /@keyframes|animation|infinite/)
  assert.match(source('app.wxss'), /prefers-reduced-motion: reduce\) \{\s*(?:\/\*[\s\S]*?\*\/\s*)?@supports \(display: block\) \{\s*view,[^{]*\{[^}]*transition-duration: 0\.01ms !important/)
  assert.doesNotMatch(js, /\.animate\(|DeviceMotion|Accelerometer|setInterval|setTimeout|floatPortraits/)
  for (const reduced of [false, true]) {
    const page = mount(invite)
    const settle = []
    page.p.setData = (values, done) => { Object.assign(page.p.data, values); if (done) settle.push(done) }
    wx.getStorageSync = () => reduced
    await loadPromo(page, [active])
    assert.equal(page.p.data.flat, reduced)
    assert.equal(settle.length, 1)
    settle[0]()
    assert.equal(page.p.data.flat, true)
    assert.equal(page.p.data.state, 'ready')
  }
})

test('邀请海报导出本人码与邀请卡，生成 PNG 后存相册，切号后不得保存', async () => {
  const h = mount(invite)
  await loadPromo(h, [active])
  show(h.p, 'poster')
  const qr = oss + 'qr.png'
  h.req.at(-1).success({ code:200, data:{ qr } })
  await flush()
  const draws = [], fills = [], shares = []
  let finish
  const ctx = { globalAlpha:1, fillText() {}, strokeRect() {}, beginPath() {}, moveTo() {}, arcTo() {}, lineTo() {},
    fill() { fills.push('path') }, fillRect() { fills.push('rect') }, drawImage(pic) { draws.push(pic.src) } }
  const canvas = {
    getContext: () => ctx,
    createImage: () => ({ set src(path) { this.path = path; this.onload() }, get src() { return this.path } })
  }
  const infos = []
  wx.getImageInfo = ({src, success}) => { infos.push(src); success({ path:src }) }
  wx.createOffscreenCanvas = () => canvas
  wx.createSelectorQuery = () => ({
    select() { return this }, fields() {},
    exec(cb) { cb([{ backgroundColor:'black' }, { backgroundColor:'white', color:'black' }]) }
  })
  wx.canvasToTempFilePath = opts => { finish = opts }
  wx.saveImageToPhotosAlbum = opts => shares.push(opts.filePath)
  for (const change of [false, true]) {
    const pending = h.p.savePoster()
    await flush()
    assert.equal(finish.canvas, canvas)
    assert.equal(finish.fileType, 'png')
    assert.deepEqual(draws.splice(0), ['/images/cy_logo_mark.png', qr])
    assert.equal(infos.splice(0).join(), qr)
    // 底色、芯片（路径 + 触点）、二维码底纸；描边用的透明度画完要还原。
    assert.equal(fills.splice(0).length, 4)
    assert.equal(ctx.globalAlpha, 1)
    if (change) h.switchTo('43')
    finish.success({ tempFilePath: 'poster.png' })
    await pending
    assert.deepEqual(shares, ['poster.png'])
  }
})
