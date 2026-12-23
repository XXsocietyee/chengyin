// r17 L12:完局循环(评级在 finish-loop 卡、战绩格、结局图鉴、下一条路线;z54 起分在结算的「战绩」「下一站」两页)+ D8 活动结束倒计时。
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.resolve(__dirname, '../..')
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')

test('D8 倒计时只读服务端 playUntil,剩 2 小时内才出,宽限内换说法', () => {
  const cd = require('../../pages/play/utils/end-countdown.js')
  const now = Date.parse('2026-12-22T17:00:00+08:00')
  assert.equal(cd.text(now + 30 * 60000 + 1, false, now), '距活动结束 31 分钟')
  assert.equal(cd.text(now + 90 * 60000, true, now), '活动已结束 · 本局还可玩 90 分钟')
  assert.equal(cd.text(now + 3 * 3600000, false, now), '', '还早不打扰')
  assert.equal(cd.text(now - 1, false, now), '', '过点交给服务端判')
  assert.equal(cd.text(NaN, false, now), '')
})

function loadPage() {
  let def
  const prev = { Page: global.Page, getApp: global.getApp, wx: global.wx }
  global.Page = (c) => { def = c }
  global.getApp = () => ({ globalData: { features: {} }, sendRequest() {} })
  global.wx = {}
  const file = path.resolve(__dirname, '../../pages/play/index.js')
  delete require.cache[file]
  require(file)
  Object.assign(global, prev)
  const page = Object.assign({}, def, { data: Object.assign({}, def.data, { showFinish: true, allDone: true, topicId: 5, topicName: '路线' }),
    setData(p, cb) { Object.keys(p).forEach((k) => { this.data[k] = p[k] }); if (cb) cb() } })
  return page
}

test('勋章页保持 g20 退役:_openMedalScreen 恒为空;评级画在完成面板的 finish-loop 卡里', () => {
  const page = loadPage()
  page._openMedalScreen()
  assert.notEqual(page.data.medalScreen.show, true, '勋章页不复活')
  assert.match(read('pages/play/index.js'), /\n  _openMedalScreen\(\) \{\},/)
  const medal = read('pages/playkit/components/medal-screen/index.wxml')
  assert.doesNotMatch(medal, /grade/, '勋章页不承载评级')
  assert.match(read('pages/play/index.wxml'), /<finish-loop[^>]*rating="\{\{finishLoop\.rating\}\}"/)
  const comp = read('pages/playkit/components/finish-loop/index.wxml')
  assert.match(comp, /rating && rating\.grade/)
})

test('第二条 8 折:iOS 且服务端说付不了(iosPayable:false)就不展示优惠,其余照常', () => {
  const rec = require('../../pages/play/finish-route-recommendation.js')
  const now = Date.parse('2026-12-22T10:00:00+08:00')
  const next = { topicId: 9, title: 'B', price: 29, offer: { percentOff: 20, price: 23.2, expiresAt: '2026-12-23 10:00:00', iosPayable: false } }
  assert.equal(rec.fromServer(next, now, true).offerText, '', 'iOS 付不了 → 不出优惠')
  assert.equal(rec.fromServer(next, now, true).priceText, '¥29', 'iOS 显示原价单的价')
  assert.match(rec.fromServer(next, now, false).offerText, /第二条 8 折/, '安卓照常')
  const ok = Object.assign({}, next, { offer: Object.assign({}, next.offer, { iosPayable: true }) })
  assert.match(rec.fromServer(ok, now, true).offerText, /第二条 8 折/, 'iOS 能付就展示')
  const old = Object.assign({}, next, { offer: Object.assign({}, next.offer) }); delete old.offer.iosPayable
  assert.match(rec.fromServer(old, now, true).offerText, /第二条 8 折/, '旧服务端不带该字段 = 照常')
  assert.equal(rec.isIos({ getDeviceInfo: () => ({ platform: 'iOS' }) }), true)
  assert.equal(rec.isIos({ getDeviceInfo: () => { throw new Error('x') } }), false)
})

test('主题页自玩报价带 clientPlatform,与建单同口径(iOS 不给付不了的折扣)', () => {
  const src = read('pages/topic/index/index.js')
  assert.match(src, /const quoteBody = \{ ownerType: 1, ownerId: Number\(topicId\), clientPlatform:/)
})

test('Skyline:完成页卡片的价格/文字与箭头横排(view 默认纵向)', () => {
  const wxml = read('pages/play/index.wxml')
  assert.equal((wxml.match(/<view class="finish-route-recommendation__go"><text>[^<]*<\/text><cy-icon name="arrow-right"/g) || []).length, 2)
  assert.doesNotMatch(wxml, /finish-route-recommendation__action">\s*<view><text>/)
  assert.match(read('pages/play/index.wxss'), /\.finish-route-recommendation__go\{ display:flex; flex-direction:row;/)
})

test('复制战绩只复制服务端 text,不发任何奖励', () => {
  const page = loadPage()
  const copied = []
  global.wx = { setClipboardData: (o) => copied.push(o.data) }
  page.data.finishLoop = { grid: { cells: ['PERFECT'], text: '城瘾 · 路线\n🟩', rewarded: false } }
  page.copyShareGrid()
  assert.deepEqual(copied, ['城瘾 · 路线\n🟩'])
  const src = read('pages/play/index.js')
  const body = src.slice(src.indexOf('  copyShareGrid()'), src.indexOf('\n', src.indexOf('  copyShareGrid()')))
  assert.doesNotMatch(body, /req\(|sendRequest|reward|grant/i)
})

test('z54 一屏结算:战绩格与图鉴在「战绩」页,下一条路线与通行证在「下一站」页,分页条之上不加卡;组件放在 playkit 分包', () => {
  const wxml = read('pages/play/index.wxml')
  const pane = (k) => { const i = wxml.indexOf(`<view hidden="{{finTab !== '${k}'}}">`); assert.ok(i > 0, k); return i }
  const tabs = wxml.indexOf('class="fin-tabs"'), rec = pane('rec'), story = pane('story'), nextPane = pane('next')
  const next = wxml.indexOf('class="finish-route-recommendation" wx:if="{{finishRouteRecommendation}}"')
  const loop = wxml.indexOf('<finish-loop')
  const pass = wxml.indexOf('class="finish-route-recommendation" wx:if="{{finishPassOffer}}"'), survey = wxml.indexOf('mode="survey"')
  assert.ok(tabs > 0 && rec > tabs && loop > rec && loop < story, '战绩格在「战绩」页')
  assert.ok(survey > rec && survey < story, '局后一题在「战绩」页')
  assert.ok(next > nextPane && pass > next && pass < wxml.indexOf('class="fin-pane__more"'), '两张推荐卡在「下一站」页')
  assert.match(wxml, /wx:if="\{\{finishRouteRecommendation \|\| finishPassOffer\}\}" data-k="next"/, '只有通行证时也有「下一站」页')
  const json = JSON.parse(read('pages/play/index.json'))
  assert.equal(json.usingComponents['finish-loop'], '/pages/playkit/components/finish-loop/index')
  assert.equal(json.componentPlaceholder['finish-loop'], 'view')
  const comp = read('pages/playkit/components/finish-loop/index.wxml')
  assert.match(comp, /item\.achieved \? item\.title/, '未达成只出剪影')
  assert.match(comp, /gallery\.sampleShown/, '占比只在样本够时出')
})
