// r17-L24(c8 增长 P1/P2):通票省钱行、社交证明、礼品再次发送、召回模板接线、首屏价值行、分享文案、购买层图标。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')
const lines = require('../../pages/topic/utils/growth-lines.js')

const pass = (o) => Object.assign({ productId: 9, productName: '杭州通票', productKind: 3, cashPrice: 59, cashAvailable: true, items: [{ topicId: 1 }, { topicId: 2 }, { topicId: 3 }] }, o)

test('通票省钱行只读服务端 standaloneTotal / savingAmount,没给就不出', () => {
  assert.equal(lines.passAnchor([pass({})], 1), null)
  const a = lines.passAnchor([pass({ standaloneTotal: 87, savingAmount: 28 })], 1)
  assert.deepEqual(a, { id: '9', text: '含在「杭州通票」中 · 单买 3 条 ¥87，通票 ¥59（省 ¥28）' })
  assert.equal(lines.passAnchor([pass({ standaloneTotal: 87, savingAmount: 28 })], 4), null, '不覆盖本主题不出')
  assert.equal(lines.passAnchor([pass({ standaloneTotal: 58, savingAmount: 0 })], 1), null, '不省钱不出')
  const best = lines.passAnchor([pass({ standaloneTotal: 87, savingAmount: 10 }), pass({ productId: 10, productName: '大通票', standaloneTotal: 87, savingAmount: 30 })], 2)
  assert.equal(best.id, '10', '取省得最多的')
})

test('确认订单通票行:划线单买合计 + 省多少', () => {
  assert.deepEqual(lines.passCompare(pass({})), { strike: '', save: '' })
  assert.deepEqual(lines.passCompare(pass({ standaloneTotal: 87, savingAmount: 28 })), { strike: '单买 ¥87', save: '省 ¥28' })
  const { coveringPasses } = require('../../pages/topic/utils/checkout-view.js')
  const row = coveringPasses([pass({ standaloneTotal: 87, savingAmount: 28 })], 1)[0]
  assert.equal(row.strike, '单买 ¥87')
  assert.equal(row.save, '省 ¥28')
})

test('社交证明:≥3 条评价才写评分,玩过人数只在服务端给了且 ≥10 时写', () => {
  assert.equal(lines.proofLine({ averageRating: 4.8, commentCount: 2 }), '')
  assert.equal(lines.proofLine({ averageRating: 4.75, commentCount: 23 }), '★4.8 · 23 条评价')
  assert.equal(lines.proofLine({ averageRating: 4.8, commentCount: 23, signupCount: 312 }), '★4.8 · 23 条评价 · 312 人玩过')
  assert.equal(lines.proofLine({ signupCount: 5 }), '')
  assert.equal(lines.proofLine(null), '')
})

test('增长文案不出现分享换奖励(微信诱导分享)', () => {
  const src = [read('pages/topic/utils/growth-lines.js'), read('pages/index/index.js'), read('subpackageMember/market/passes/index.js')].join('\n').replace(/\/\/.*$/gm, '')
  assert.doesNotMatch(src, /分享(得|领|赢|送)|转发(得|领|赢)|邀请.{0,4}(得|领)奖/)
})

test('主题详情挂社交证明与通票行;购买层有「买一份送给好友」(只认服务端可赠送商品)', () => {
  const wxml = read('pages/topic/index/index.wxml')
  assert.match(wxml, /class="hero-proof" wx:if="\{\{info\.proofLine\}\}"/)
  assert.match(wxml, /class="hero-pass" wx:if="\{\{passAnchor\.text\}\}" bindtap="onPassAnchor"/)
  assert.match(wxml, /class="bsheet__gift" wx:if="\{\{buyGiftId\}\}" bindtap="onBuyGift"/)
  const js = read('pages/topic/index/index.js')
  assert.match(js, /growthLines\.passAnchor\(res\.data, topicId\)/)
  assert.match(js, /giftProductId\(res\.data, String\(topicId\)\)/)
})

test('自检:购买层送礼入口默认关——只有服务端 giftBuyEntry === true 才算可赠送商品(#459 期间送礼不开)', () => {
  const js = read('pages/topic/index/index.js')
  assert.match(js, /\.giftBuyEntry === true \? giftProductId\(res\.data, String\(topicId\)\) : ''/)
  const ctl = fs.readFileSync(path.join(ROOT, '../chengyinhub-admin/src/main/java/com/chengyinhub/web/controller/api/ApiConfigController.java'), 'utf8')
  assert.match(ctl, /"giftBuyEntry",/)
  const sql = fs.readFileSync(path.join(ROOT, '../sql/draft_20261222_r17_l24_gift_buy_entry_flag.sql'), 'utf8')
  assert.match(sql, /'feature\.flag\.giftBuyEntry', 'false'/)
})

test('购买层票种图标文件存在(r16 efef5681 误删)', () => {
  for (const k of ['one', 'two', 'team']) assert.ok(fs.existsSync(path.join(ROOT, 'pages/topic/images/icon_' + k + '.svg')), k)
})

test('礼品:待领取且未过期才可再次发送;已领取 / 已过期 / 领取方不出', () => {
  const mv = require('../../subpackageMember/utils/market-view.js')
  const future = new Date(Date.now() + 86400000).toISOString()
  const past = new Date(Date.now() - 1000).toISOString()
  assert.equal(mv.giftRow({ giftId: 1, status: 0, claimExpiresAt: future }, 'bought').resendable, true)
  assert.equal(mv.giftRow({ giftId: 1, status: 0, claimExpiresAt: null }, 'bought').resendable, true)
  assert.equal(mv.giftRow({ giftId: 1, status: 0, claimExpiresAt: past }, 'bought').resendable, false)
  assert.equal(mv.giftRow({ giftId: 1, status: 1 }, 'bought').resendable, false)
  assert.equal(mv.giftRow({ giftId: 1, status: 0 }, 'received').resendable, false)
  assert.equal(mv.claimReasonText('GIFT_RESEND_UNAVAILABLE'), '这份礼品的领取链接无法再次发送，请联系客服')
  const wxml = read('subpackageMember/market/passes/index.wxml')
  assert.match(wxml, /bindtap="onGiftResend"/)
  assert.match(wxml, /open-type="share" data-gift-id="\{\{item\.giftId\}\}"/)
  assert.match(read('subpackageMember/market/passes/index.js'), /\/api\/marketing\/product\/gifts\/' \+ encodeURIComponent\(id\) \+ '\/resend'/)
  assert.doesNotMatch(read('subpackageMember/market/pass/index.js'), /离开后无法再次发送/)
})

test('召回模板:本地留空时读服务端 features.subscribeTpl,格式不对不用', () => {
  const sub = require('../../utils/subscribe.js')
  const prev = global.getApp
  try {
    global.getApp = () => ({ globalData: { features: {} } })
    assert.equal(sub.configuredTemplateId('roamRecall'), '')
    global.getApp = () => ({ globalData: { features: { subscribeTpl: { roamRecall: 'AbCdEfGhIjKlMnOpQrStUvWxYz_0123456789' } } } })
    assert.equal(sub.configuredTemplateId('roamRecall'), 'AbCdEfGhIjKlMnOpQrStUvWxYz_0123456789')
    global.getApp = () => ({ globalData: { features: { subscribeTpl: { roamRecall: 'bad id' } } } })
    assert.equal(sub.configuredTemplateId('roamRecall'), '')
    assert.equal(sub.configuredTemplateId('signupSuccess'), sub.TEMPLATES.signupSuccess, '已配置的本地模板不被覆盖')
  } finally { global.getApp = prev }
  assert.equal(sub.TEMPLATES.roamRecall, '', '本地常量仍留空,与后端 yml 同步')
  const roam = read('pages/roam/index.wxml')
  assert.match(roam, /wx:if="\{\{recallAsk && !finish\.settleErr\}\}"[^>]*bindtap="askRecall"/)
})

test('首屏价值行写真实起价;票夹入口只给已登录用户', () => {
  const wxml = read('pages/index/index.wxml')
  assert.match(wxml, /<text class="hx-value" data-to="sec-reco" bindtap="onHomeMenuTap"[^>]*hover-class="cy-pressed"[^>]*>\{\{heroValue\}\}<\/text>/)
  assert.match(wxml, /wx:if="\{\{userInfo\.nickname\}\}" class="hx-cta" bindtap="goTickets"/)
  const js = read('pages/index/index.js')
  assert.match(js, /\[it\.minAmout, it\.selfPlayPrice\]/)
  assert.match(js, /title: '城瘾 · 城市剧情定向，边走边解谜'/)
})

test('圣诞内容页可分享到朋友圈', () => {
  assert.match(read('subpackageJourney/pages/xmas/index.js'), /onShareTimeline\(\)/)
  assert.match(read('subpackageJourney/pages/xmas/city/index.js'), /onShareTimeline\(\)/)
})

test('邀请人跨启动保留 7 天:落地即存储,登录后补发并清除', () => {
  const js = read('pages/index/index.js')
  assert.match(js, /wx\.setStorageSync\('pending_inviter', \{ id: String\(inviterId\), at: Date\.now\(\) \}\)/)
  assert.match(js, /Date\.now\(\) - Number\(saved\.at\) < 7 \* 864e5/)
  assert.match(js, /this\._pendingInviter = '';\n\s*try \{ wx\.removeStorageSync\('pending_inviter'\); \}/)
})
