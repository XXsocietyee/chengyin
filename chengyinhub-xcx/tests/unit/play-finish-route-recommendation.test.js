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

const CITY = [
  { id: 100, name: '当前路线', cityCode: '310100', minAmout: 0, selfPlayPrice: 29 },
  { id: 101, name: '外地路线', cityCode: '120100', minAmout: 0, selfPlayPrice: 29 },
  { id: 102, name: '免费路线', cityCode: '310100', minAmout: 0 },
  { id: 103, name: '已结束', cityCode: '310100', minAmout: 0, selfPlayPrice: 9.9, endDate: '2026-01-03 23:59:59' },
  { id: 9920101, name: '圣诞颂歌', cityCode: '310100', minAmout: 0, selfPlayPrice: 9.9 },
  { id: 104, name: '走过的路线', cityCode: '310100', minAmout: 0, selfPlayPrice: 29 },
  { id: 105, name: '下一条', cityCode: '310100', minAmout: 0, selfPlayPrice: 29, addressName: '上海市杨浦区·大学路', imgUrl: 'a.jpg;b.jpg' },
]

test('只推荐同城、付费、没走过、没结束的下一条路线，价格取自玩票', () => {
  const { pickCandidate } = require('../../pages/play/finish-route-recommendation.js')
  const now = Date.parse('2026-12-21T12:00:00+08:00')
  assert.deepEqual(pickCandidate(CITY, '100', { 104: true }, now),
    { kind: 'topic', id: 105, title: '下一条', cover: 'a.jpg', meta: '上海市杨浦区·大学路', priceText: '¥29 起' })
  assert.equal(pickCandidate(CITY, 100, { 104: true, 105: true }, now), null)
  assert.equal(pickCandidate(CITY, 999, null, now), null, '本路线不在列表里认不出城市,不推荐')
  assert.equal(pickCandidate([{ id: 100 }, { id: 105, selfPlayPrice: 29 }], 100, null, now), null)
})

test('结算页关闭后到达的附近请求不会落卡或记录伪曝光', async () => {
  const analytics = require('../../utils/analytics.js')
  const originalTrack = analytics.track
  const events = []
  analytics.track = (name, payload) => events.push({ name, payload })
  try {
    const { page, requests } = loadPlayPage()
    const loading = page.loadFinishRouteRecommendation()
    assert.equal(requests.length, 2)
    page.closeFinish()
    requests.find((r) => r.url === '/api/topic/list').success({
      code: 200,
      data: { rows: [{ id: 100, cityCode: '310100' }, { id: 12, name: '下一条路线', cityCode: '310100', selfPlayPrice: 29 }] }
    })
    const result = await loading

    assert.equal(result, null)
    assert.equal(page.data.finishRouteRecommendation, null)
    assert.equal(events.length, 0)
  } finally {
    analytics.track = originalTrack
  }
})

test('里程碑还没取到走过的路线时先问一次再推荐,走过的不推荐', async () => {
  const { page, requests } = loadPlayPage()
  page._completedTopicCache = null
  const loading = page.loadFinishRouteRecommendation()
  requests.find((r) => r.url === '/api/topic/list').success({ code: 200, data: { rows: [
    { id: 100, cityCode: '310100' },
    { id: 12, name: '走过的', cityCode: '310100', selfPlayPrice: 29 },
    { id: 13, name: '没走过的', cityCode: '310100', selfPlayPrice: 29 },
  ] } })
  await new Promise(setImmediate)
  requests.find((r) => r.url === '/api/play/my-completed').success({ code: 200, data: [{ topicId: 12 }] })
  assert.equal((await loading).id, 13)
})

test('可见结算页收到候选后只记录一次真实曝光', async () => {
  const analytics = require('../../utils/analytics.js')
  const originalTrack = analytics.track
  const events = []
  analytics.track = (name, payload) => events.push({ name, payload })
  try {
    const { page, requests } = loadPlayPage()
    const loading = page.loadFinishRouteRecommendation()
    requests.find((r) => r.url === '/api/topic/list').success({
      code: 200,
      data: { rows: [{ id: 100, cityCode: '310100' }, { id: 12, name: '下一条路线', cityCode: '310100', selfPlayPrice: 29 }] }
    })
    const result = await loading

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

const CHANNELS = { xpay: { available: true } }
const PLAN = { planCode: 'MONTH', title: '月卡', priceFen: 3900, validDays: 30 }

test('通行证只在在售、本人没有、方案可付时给一行', () => {
  const { passOffer } = require('../../pages/play/finish-route-recommendation.js')
  assert.equal(passOffer(null), null)
  assert.equal(passOffer({ enabled: false, plans: [PLAN] }), null)
  assert.equal(passOffer({ enabled: true, channels: CHANNELS, plans: [PLAN], holding: { active: true } }), null)
  assert.equal(passOffer({ enabled: true, channels: CHANNELS, plans: [Object.assign({}, PLAN, { xpayReady: false })] }), null)
  const offer = passOffer({ enabled: true, channels: CHANNELS, plans: [PLAN] })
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
    page.loadFinishRouteRecommendation()
    requests.find((r) => r.url === '/api/platform-pass').success({ code: 200, data: { enabled: true, channels: CHANNELS, plans: [PLAN] } })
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
