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
  h.find('/api/user/player-code').success({ code:200, data:{ qr:h.p.data.art + 'old.png' } })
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
  const qr = h.p.data.art + 'code.png'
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

test('邀请头像错峰浮动：只有中间头像触发换向，隐藏、减少动态和卸载不触发', async () => {
  const { p } = mount(invite)
  let reduced = false
  wx.getStorageSync = () => reduced
  p.onShow()
  const step = pic => p.floatPortraits({currentTarget:{dataset:{pic}}})
  step(2)
  step(3)
  assert.ok(!p.data.lifted)
  step(1)
  assert.equal(p.data.lifted, true)
  step(1)
  assert.equal(p.data.lifted, false)
  p.onHide()
  step(1)
  assert.equal(p.data.lifted, false)
  await flush()
  reduced = true
  p.onShow()
  step(1)
  assert.equal(p.data.lifted, false)
  p.onUnload()
  p._reduce = false
  step(1)
  assert.equal(p.data.lifted, false)
  const css = source(invite + '.wxss')
  assert.match(css, /prefers-reduced-motion:\s*reduce/)
  assert.doesNotMatch(css, /@keyframes/)
})

test('邀请海报导出本人码与三张头像，生成 PNG 后切号不得打开分享菜单', async () => {
  const h = mount(invite)
  await loadPromo(h, [active])
  show(h.p, 'poster')
  const qr = h.p.data.art + 'qr.png'
  h.req.at(-1).success({ code:200, data:{ qr } })
  await flush()
  const draws = [], shares = []
  let finish
  const ctx = { fillRect() {}, fillText() {}, drawImage(pic) { draws.push(pic.src) } }
  const canvas = {
    getContext: () => ctx,
    createImage: () => ({ set src(path) { this.path = path; this.onload() }, get src() { return this.path } })
  }
  wx.getImageInfo = ({src, success}) => success({ path:src })
  wx.createOffscreenCanvas = () => canvas
  wx.createSelectorQuery = () => ({
    select() { return this }, fields() {},
    exec(cb) { cb([{ backgroundColor:'black' }, { backgroundColor:'white', color:'black' }]) }
  })
  wx.canvasToTempFilePath = opts => { finish = opts }
  wx.showShareImageMenu = opts => shares.push(opts.path)
  for (const change of [false, true]) {
    const pending = h.p.savePoster()
    await flush()
    assert.equal(finish.canvas, canvas)
    assert.equal(finish.fileType, 'png')
    assert.deepEqual(draws.splice(0), [...[2, 3, 1].map(i => h.p.data.art + 'av' + i + '.png'), qr])
    if (change) h.switchTo('43')
    finish.success({ tempFilePath: 'poster.png' })
    await pending
    assert.deepEqual(shares, ['poster.png'])
  }
})
