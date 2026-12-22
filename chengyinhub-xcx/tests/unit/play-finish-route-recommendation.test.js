const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
const PAGE_MODULE = '../../pages/play/index.js'

function setByPath(target, key, value) {
  const parts = key.split('.')
  let cursor = target
  parts.slice(0, -1).forEach((part) => {
    cursor[part] = cursor[part] || {}
    cursor = cursor[part]
  })
  cursor[parts.at(-1)] = value
}

function loadPlayPage() {
  let definition
  const requests = []
  const app = {
    globalData: { features: {}, statusBarHeight: 20, navBarHeight: 44 },
    sendRequest(options) { requests.push(options) }
  }
  const previous = {
    Page: global.Page,
    getApp: global.getApp,
    wx: global.wx,
    getCurrentPages: global.getCurrentPages
  }
  try {
    global.Page = config => { definition = config }
    global.getApp = () => app
    global.getCurrentPages = () => []
    global.wx = {}
    delete require.cache[require.resolve(PAGE_MODULE)]
    require(PAGE_MODULE)
  } finally {
    global.Page = previous.Page
    global.getApp = previous.getApp
    global.wx = previous.wx
    global.getCurrentPages = previous.getCurrentPages
  }
  assert.ok(definition, '游玩页必须注册 Page')
  const page = Object.assign({}, definition, {
    data: Object.assign({}, definition.data, {
      showFinish: true,
      isPreview: false,
      isMock: false,
      activityId: 10,
      topicId: 100,
      mode: 2,
      nodes: []
    }),
    _loc: { latitude: 31.2, longitude: 121.4 },
    setData(patch, callback) {
      Object.entries(patch).forEach(([key, value]) => setByPath(this.data, key, value))
      if (callback) callback()
    }
  })
  page._completedTopicCache = { owner: page._boundPlayOwner(), ids: {} }
  return { page, requests }
}

test('完成页下一条路线默认开，只有服务端明确 false 才关', () => {
  const { isEnabled } = require('../../pages/play/finish-route-recommendation.js')
  assert.equal(isEnabled(), true)
  assert.equal(isEnabled({}), true)
  assert.equal(isEnabled({ finishNextRoute: true }), true)
  assert.equal(isEnabled({ finishNextRoute: false }), false)
})

// r17 L12:下一条路线改由服务端战报 nextRoute 给(同城/在售/没买过/没走过/不推圣诞颂歌都在服务端判),端上只渲染。
const PLAN = { planCode: 'MONTH', title: '月卡', priceFen: 3900, validDays: 30 }
const NEXT = { topicId: 105, title: '下一条', cover: 'a.jpg', meta: '大学路', price: 29 }

test('下一条路线只渲染服务端给的卡;第二条优惠价也是服务端算的', () => {
  const { fromServer } = require('../../pages/play/finish-route-recommendation.js')
  const now = Date.parse('2026-12-21T12:00:00+08:00')
  assert.deepEqual(fromServer(NEXT, now),
    { kind: 'topic', id: 105, title: '下一条', cover: 'a.jpg', meta: '大学路', priceText: '¥29', listText: '', offerText: '' })
  const offered = fromServer(Object.assign({}, NEXT, { offer: { percentOff: 20, price: 23.2, expiresAt: '2026-12-23 09:30:00' } }), now)
  assert.equal(offered.priceText, '¥23.2')
  assert.equal(offered.listText, '¥29')
  assert.equal(offered.offerText, '第二条 8 折 · 还剩 46 小时')
  assert.equal(fromServer(Object.assign({}, NEXT, { offer: { percentOff: 20, price: 23.2, expiresAt: '2026-12-20 09:30:00' } }), now).offerText, '', '过期优惠不显示')
  assert.equal(fromServer(null), null)
  assert.equal(fromServer({ topicId: 1, price: 0 }), null, '免费/无价不推荐')
})

test('结算页关闭后到达的通行证请求不会落卡或记录伪曝光', async () => {
  const analytics = require('../../utils/analytics.js')
  const originalTrack = analytics.track
  const events = []
  analytics.track = (name, payload) => events.push({ name, payload })
  try {
    const { page, requests } = loadPlayPage()
    page.loadFinishRouteRecommendation(null)
    page.closeFinish()
    requests.find((r) => r.url === '/api/platform-pass').success({ code: 200, data: { enabled: true, plans: [PLAN] } })
    await new Promise(setImmediate)
    assert.equal(page.data.finishPassOffer, null)
    assert.equal(events.length, 0)
  } finally {
    analytics.track = originalTrack
  }
})

test('完成页不再自己拉路线列表挑下一条(单一真源是战报)', () => {
  const { page, requests } = loadPlayPage()
  page.loadFinishRouteRecommendation({ nextRoute: NEXT })
  assert.deepEqual(requests.map((r) => r.url), ['/api/platform-pass'])
  assert.equal(page.data.finishRouteRecommendation.id, 105)
})

test('可见结算页收到候选后只记录一次真实曝光', async () => {
  const analytics = require('../../utils/analytics.js')
  const originalTrack = analytics.track
  const events = []
  analytics.track = (name, payload) => events.push({ name, payload })
  try {
    const { page } = loadPlayPage()
    const result = await page.loadFinishRouteRecommendation({ nextRoute: Object.assign({}, NEXT, { topicId: 12 }) })
    assert.equal(result.id, 12)
    assert.equal(page.data.finishRouteRecommendation.id, 12)
    assert.equal(events.length, 1)
    assert.equal(events[0].name, 'finish_route_recommendation_shown')
    assert.equal(events[0].payload.bizId, 12)
  } finally {
    analytics.track = originalTrack
  }
})

test('点击推荐卡只埋一次点击，并携候选 ID 打开路线详情', () => {
  const analytics = require('../../utils/analytics.js')
  const originalTrack = analytics.track
  const events = []
  const scenes = []
  analytics.track = (name, payload) => events.push({ name, payload })
  try {
    const { page } = loadPlayPage()
    page.data.finishRouteRecommendation = { kind: 'topic', id: 37, title: '可购路线' }
    global.wx = { navigateTo: (o) => scenes.push(o.url) }
    page.goFinishRouteRecommendation({ currentTarget: { dataset: { k: 'topic' } } })

    assert.equal(events.length, 1)
    assert.equal(events[0].name, 'finish_route_recommendation_click')
    assert.equal(events[0].payload.bizId, 37)
    assert.deepEqual(scenes, ['/pages/topic/index/index?id=37'])
  } finally {
    analytics.track = originalTrack
  }
})

test('通行证只在在售、本人没有、方案可付时给一行', () => {
  const { passOffer } = require('../../pages/play/finish-route-recommendation.js')
  assert.equal(passOffer(null), null)
  assert.equal(passOffer({ enabled: false, plans: [PLAN] }), null)
  assert.equal(passOffer({ enabled: true, plans: [PLAN], holding: { active: true } }), null)
  assert.equal(passOffer({ enabled: true, plans: [Object.assign({}, PLAN, { xpayReady: false })] }), null)
  const offer = passOffer({ enabled: true, plans: [PLAN] })
  assert.equal(offer.priceText, '¥39')
  assert.equal(offer.id, 'MONTH')
})

test('通行证行落卡记一次曝光，点击进通行证页', async () => {
  const analytics = require('../../utils/analytics.js')
  const originalTrack = analytics.track
  const events = [], urls = []
  analytics.track = (name, payload) => events.push([name, payload.bizType, payload.bizId])
  try {
    const { page, requests } = loadPlayPage()
    page.loadFinishRouteRecommendation(null)
    requests.find((r) => r.url === '/api/platform-pass').success({ code: 200, data: { enabled: true, plans: [PLAN] } })
    await new Promise(setImmediate)
    assert.equal(page.data.finishPassOffer.title, '通行证月卡')
    global.wx = { navigateTo: (o) => urls.push(o.url) }
    page.goFinishRouteRecommendation({ currentTarget: { dataset: { k: 'pass' } } })
    assert.deepEqual(events, [['finish_route_recommendation_shown', 'pass', 'MONTH'], ['finish_route_recommendation_click', 'pass', 'MONTH']])
    assert.deepEqual(urls, ['/subpackageMember/market/membership/index'])
  } finally {
    analytics.track = originalTrack
  }
})

test('r17 L12 复核(lead,D9):iPhone 只有服务端标了 iosPayable 才展示第二条优惠;安卓照常', () => {
  const { fromServer } = require('../../pages/play/finish-route-recommendation.js')
  const now = new Date('2026-12-22T10:00:00+08:00').getTime()
  const next = { topicId: 9, title: '下一条', price: 29, offer: { percentOff: 20, price: 23.2, expiresAt: '2026-12-23 09:30:00' } }
  assert.ok(fromServer(next, now, 'android').offerText)
  assert.equal(fromServer(next, now, 'ios').offerText, '', 'iPhone 付不了折后价:不展示')
  assert.equal(fromServer(next, now, 'ios').priceText, '¥29', '只写原价')
  const payable = Object.assign({}, next, { offer: Object.assign({}, next.offer, { iosPayable: true }) })
  assert.ok(fromServer(payable, now, 'ios').offerText)
})

test('r17 L12 复核(lead):勋章页维持 g20 退役 —— _openMedalScreen 仍是空实现,评级不另开一屏', () => {
  const js = require('node:fs').readFileSync(require('node:path').join(__dirname, '../../pages/play/index.js'), 'utf8')
  assert.match(js, /\n  _openMedalScreen\(\) \{\},/)
  assert.doesNotMatch(js, /_finishRating|_medalWanted/)
})

