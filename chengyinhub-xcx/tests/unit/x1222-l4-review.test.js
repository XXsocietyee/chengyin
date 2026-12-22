'use strict'
// x1222-L4 复查:外地路线写城市名、城市自动定位各失败路径、虚拟支付失败原因真的到屏、旧自玩价、完成页通行证与连点。
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const root = path.resolve(__dirname, '../..')
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8')

const { createCheckoutWorkflow } = require('../../utils/checkout/checkout-workflow.js')
const xpay = require('../../utils/checkout/selfplay-xpay-pay.js')
const { payFailText } = require('../../subpackageMember/utils/pay-fail-text.js')
const { priceFrom } = require('../../utils/topic-price.js')
const { decorateFeedCards } = require('../../utils/index/feed-card.js')

// ---------- 首页:真页面 + 假 wx ----------
function home(opts) {
  const o = opts || {}
  const store = Object.assign({}, o.store)
  const env = { store, requests: [], lists: [], locations: [], toasts: [], modals: [], settings: [], loading: 0, member: '1001' }
  let config
  global.Page = (v) => { config = v }
  global.wx = {
    getStorageSync: (k) => store[k] || '', setStorageSync: (k, v) => { store[k] = v }, removeStorageSync: (k) => { delete store[k] },
    hideTabBar() {}, setNavigationBarColor() {}, getLocation: (v) => env.locations.push(v), openSetting: (v) => env.settings.push(v),
    showModal: (v) => env.modals.push(v), showLoading() { env.loading += 1 }, hideLoading() { env.loading = 0 }, showToast: (v) => env.toasts.push(v.title),
  }
  const app = {
    globalData: { authorization: 'normal-session' }, getUserID: () => env.member, getUserType: () => 0, getImgUrl: (v) => v,
    sendRequest: (r) => { (/\/(topic|activity)\/list$/.test(r.url) ? env.lists : env.requests).push(r); return { abort() {} } },
    recordConsent: () => (o.consentFails ? Promise.reject(new Error('offline')) : Promise.resolve(null)),
  }
  global.getApp = () => app
  for (const m of ['../../utils/loading.js', '../../pages/index/index.js']) delete require.cache[require.resolve(m)]
  require('../../pages/index/index.js')
  const page = Object.assign({}, config, { data: JSON.parse(JSON.stringify(config.data)) })
  page.setData = (patch, done) => { Object.assign(page.data, patch); if (done) done() }
  env.page = page
  env.consent = (row) => env.requests.filter((r) => r.url === '/api/compliance/consents/latest').at(-1).success({ code: 200, data: row })
  env.city = (name) => {
    env.locations.at(-1).success({ latitude: 31.23, longitude: 121.47 })
    env.requests.filter((r) => r.url === '/api/map/reverse-geocode').at(-1).success({ code: 200, data: { city: name } })
  }
  return env
}
const AGREE = { docVersion: 'v2.1', docType: 'privacy_policy', scene: 'home_city_location', eventType: 'AGREE', requestId: 'r1' }
const REVOKE = Object.assign({}, AGREE, { eventType: 'REVOKE' })

test('手动选的城市:下次启动不再被自动定位盖掉;自己点城市定位成功后才换', () => {
  let h = home()
  h.page.onManualCityChange({ detail: { value: 4 } })
  h = home({ store: h.store })
  h.page.getHomeCityLocation()
  assert.equal(h.requests.length, 0, '手动选过就不自动定位')
  assert.equal(h.page.data.city, '杭州市')
  h.page.onTapHomeCity(); h.consent(AGREE); h.city('上海市')
  assert.equal(h.page.data.city, '上海市')
  h = home({ store: h.store })
  h.page.getHomeCityLocation(); h.consent(AGREE)
  assert.equal(h.locations.length, 1, '定位得来的城市照常自动更新')
  h.city('上海市')
})

test('撤回过定位同意:没有城市就露出选城;自己点城市时重新问', () => {
  let h = home()
  h.page.getHomeCityLocation(); h.consent(REVOKE)
  assert.equal(h.page.data.cityManual, true)
  assert.equal(h.page.data.locationPrompt, null)
  h = home({ store: { home_city_last: '上海市' } })
  h.page.onTapHomeCity(); h.consent(REVOKE)
  assert.ok(h.page.data.locationPrompt, '点了城市不能没反应')
  assert.equal(h.locations.length, 0)
})

test('同意没存上:没有城市就露出选城', async () => {
  const h = home({ consentFails: true })
  h.page.getHomeCityLocation(); h.consent(null)
  h.page.onLocationPromptAgree()
  await new Promise(setImmediate)
  assert.equal(h.page.data.cityManual, true)
})

test('主动定位没成:原城市留着,同一处换成可手选的下拉', () => {
  const cases = {
    denied: (h) => h.locations[0].fail({ errMsg: 'getLocation:fail auth deny' }),
    device: (h) => h.locations[0].fail({ errMsg: 'x' }),
    empty: (h) => h.city(''),
  }
  for (const [name, run] of Object.entries(cases)) {
    const h = home({ store: { home_city_last: '上海市' } })
    h.page.onTapHomeCity(); h.consent(AGREE); run(h)
    assert.equal(h.page.data.city, '上海市', name)
    assert.equal(h.page.data.cityPicker, true, name)
    assert.equal(h.page.data.cityPickerIndex, 1, name)
  }
})

test('去设置里开了权限:之前选过城市或点过暂不定位,也继续这次定位', () => {
  const h = home({ store: { home_city_last: '杭州市', home_city_picked: 1, home_city_location_declined: 1 } })
  h.page.onTapHomeCity(); h.consent(AGREE)
  h.locations[0].fail({ errMsg: 'getLocation:fail auth deny' })
  h.modals[0].success({ confirm: true })
  const before = h.requests.length
  h.settings[0].success({ authSetting: { 'scope.userLocation': true } })
  assert.equal(h.requests.length, before + 1)
})

test('系统定位一直不回:10 秒收起遮罩并露出选城;迟到的结果照用,但不盖手动选的', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let h = home()
  h.page.getHomeCityLocation(); h.consent(AGREE)
  assert.equal(h.loading, 1)
  t.mock.timers.tick(10000)
  assert.equal(h.loading, 0)
  assert.equal(h.page.data.cityManual, true)
  h.city('上海市')
  assert.equal(h.page.data.city, '上海市')
  h = home()
  h.page.getHomeCityLocation(); h.consent(AGREE)
  t.mock.timers.tick(10000)
  h.page.onManualCityChange({ detail: { value: 4 } })
  h.locations[0].success({ latitude: 31.23, longitude: 121.47 })
  assert.equal(h.requests.some((r) => r.url === '/api/map/reverse-geocode'), false)
  assert.equal(h.page.data.city, '杭州市')
})

// ---------- 城市名 ----------
function placeWxs() {
  const box = { module: { exports: {} }, getRegExp: (p, f) => new RegExp(p, f) }
  vm.runInNewContext(read('utils/wxs/place.wxs'), box)
  return box.module.exports
}

test('路线属于哪座城市:服务端城市名 → 城市编码 → 地址;认不出不猜', () => {
  const { cityOf, withCity } = require('../../utils/route-city.js')
  assert.equal(cityOf({ cityName: '杭州' }), '杭州')
  assert.equal(cityOf({ cityCode: '110105' }), '北京')
  assert.equal(cityOf({ addressName: '浙江省杭州市西湖区·断桥' }), '杭州')
  assert.equal(cityOf({ address: '江苏省盐城市亭湖区' }), '盐城')
  for (const addressName of ['上海城市规划馆', '北京超市', '断桥', '', null]) assert.equal(cityOf({ addressName }), '', String(addressName))
  assert.equal(withCity('北京', '上海市', '前门'), '北京 · 前门')
  assert.equal(withCity('北京', '北京市', '前门'), '前门')
  assert.equal(withCity('北京', '', '北京坊'), '北京坊')
  assert.equal(withCity('香港', '香港特别行政区', '中环'), '中环')
  assert.equal(withCity('北京', '上海市', ''), '北京')
})

test('首页各类卡片:外地路线带城市名,本城不带', () => {
  const place = placeWxs()
  const item = decorateFeedCards([{ id: 1, cityName: '北京', addressName: '北京市东城区·前门' }])[0]
  assert.equal(place.line(item.routeCity, '上海市', item.addressName), '北京 · 前门')
  assert.equal(place.line(item.routeCity, '北京市', item.addressName), '前门')
  assert.equal(place.other(item.routeCity, ''), '北京')
  const wxml = read('pages/index/index.wxml')
  assert.equal(wxml.split('place.line(item.routeCity, city, ').length - 1, 2, '主题、活动两个信息流')
  assert.equal(wxml.split('<text>{{item.distance || place.other(item.routeCity, city)}}</text>').length - 1, 1, '附近主题')
  assert.equal(wxml.split('<text>{{place.other(item.routeCity, city)}}</text>').length - 1, 1, '即将上线')
})

test('推荐主题卡:外地写城市名;城市定下来后列表没变也要跟着改', () => {
  const h = home()
  h.page.data.recommendedTopicList = [{ id: 1, name: 'a', cityName: '上海', addressName: '上海市黄浦区·外滩', minAmout: 0, selfPlay: 1, selfPlayPrice: 29.9 }]
  h.page._cityListsKey = '上海'
  h.page._buildRecoHero()
  assert.equal(h.page.data.recoCards[0].metaLine, '上海 · 外滩 · ¥29.9 起', '不知道用户在哪时写城市名')
  h.page.setData({ city: '上海市' }); h.page._loadCityLists()
  assert.equal(h.page.data.recoCards[0].metaLine, '外滩 · ¥29.9 起')
  h.page.setData({ city: '杭州市' }); h.page._buildRecoHero()
  assert.equal(h.page.data.recoCards[0].metaLine, '上海 · 外滩 · ¥29.9 起')
})

test('搜索结果:三份同一规则,统一搜索只给城市编码也写得出', () => {
  global.wx = { getStorageSync: (k) => (k === 'home_city_last' ? '上海市' : '') }
  for (const p of ['search2', 'searchmap', 'publish']) {
    const { decorateItem } = require('../../pages/' + p + '/shared/utils/discover-search.js')
    assert.equal(decorateItem('topic', { id: 1, cityCode: '110100' }).detail, '北京', p)
    assert.equal(decorateItem('topic', { id: 1, cityName: '北京', addressName: '前门' }).detail, '北京 · 前门', p)
    assert.equal(decorateItem('topic', { id: 1, cityName: '上海', addressName: '外滩' }).detail, '外滩', p)
    assert.equal(decorateItem('topic', { id: 1 }).detail, '城市主题', p)
    assert.equal(decorateItem('activity', { id: 1, address: '北京市东城区前门' }).detail, '北京市东城区前门', p)
    assert.equal(decorateItem('activity', { id: 1 }).detail, '活动地点待公布', p)
  }
})

// ---------- 虚拟支付失败原因 ----------
const ORDER = { registrationId: 9, payChannel: 'XPAY', virtualPayment: { mode: 'm', signData: '{}', paySig: 'p', signature: 's' }, payableAmount: 29 }
function payOnce(err, confirm, platform) {
  const log = []
  const app = { sendRequest(o) { if (o.url === '/api/registration/xpay/confirm') confirm(o) } }
  const wxApi = { requestVirtualPayment: (o) => o.fail(err), getSystemInfoSync: () => ({ platform }) }
  const wf = createCheckoutWorkflow({
    createOrder: (p, cb) => { cb({ ok: true, data: ORDER }) },
    requestPayment: (d, cb) => xpay.pay(app, wxApi, d, cb),
    verifyPayment: (d, cb) => { cb({ ok: false, status: 'unknown' }) },
    isPayable: () => true, setTimer: () => 1, clearTimer() {},
  })
  const handlers = { onPayFail: (r) => log.push(['fail', r]), onPayUnknown: (r) => log.push(['unknown', r]), onPaySuccess: () => log.push(['ok']) }
  wf.submit({}, handlers)
  return { wf, log }
}
const unpaid = (o) => o.success({ code: 200, data: { paymentStatus: 0, registrationStatus: 1 } })

test('虚拟支付没付成、服务端答了仍未付:原因到达页面,可以再付同一张单', () => {
  for (const [err, platform, text] of [
    [{ errCode: -15012 }, 'ios', /^订单已失效，请重新购买$/], [{ errCode: -15010 }, 'android', /^暂时无法收款，请联系客服$/],
    [{ errCode: -1 }, 'ios', /iOS 15.*8\.0\.68/], [{ errCode: -1 }, 'android', /^支付未完成，请稍后再试$/],
  ]) {
    const { wf, log } = payOnce(err, unpaid, platform)
    assert.equal(log.length, 1)
    assert.equal(log[0][0], 'fail')
    assert.match(log[0][1].errMsg, text)
    assert.match(payFailText(log[0][1]), text, '订单列表 / 详情显示同一句')
    assert.equal(wf.getState(), 'idle')
  }
})

test('没问到服务端:仍按结果未确认,不放开再付', () => {
  for (const confirm of [(o) => o.fail(), (o) => o.success({ code: 500, msg: '支付结果确认中，请稍后再试' })]) {
    const { wf, log } = payOnce({ errCode: -1 }, confirm, 'android')
    assert.deepEqual(log.map((r) => r[0]), ['unknown'])
    assert.equal(wf.getState(), 'unknown')
  }
})

test('主题页:有明确原因就写原因,不再盖成「支付结果未确认」', () => {
  const js = read('pages/topic/index/index.js')
  const body = /onPayFail: function \(res\) \{([\s\S]*?)\n      \},/.exec(js)[1]
  const run = (res) => {
    let shown
    const that = { _payFailReason: 'sdk_fail', _hideVerifyMask() {}, _trackBuy() {}, _showCheckoutFailure: (m) => { shown = m } }
    new Function('that', 'res', body)(that, res)
    return shown
  }
  assert.equal(run({ unpaid: true, errMsg: '订单已失效，请重新购买' }), '订单已失效，请重新购买')
  assert.equal(run({ errMsg: 'x' }), '支付结果未确认，请到订单查看，勿重复支付')
})

// ---------- 价格 ----------
test('自玩票已停售:旧自玩价不再当起价;认不出不写免费', () => {
  assert.equal(priceFrom({ minAmout: 0, selfPlay: 0, selfPlayPrice: 29 }), null)
  assert.equal(priceFrom({ minAmout: 49, selfPlay: 0, selfPlayPrice: 29 }), 49)
  assert.equal(priceFrom({ minAmout: 0, selfPlay: 1, selfPlayPrice: 29 }), 29)
  assert.equal(priceFrom({ minAmout: 0, selfPlay: 1, selfPlayPrice: 0 }), 0)
  assert.equal(priceFrom({ minAmout: 0, selfPlayPrice: 29 }), 29, '老接口没有 selfPlay 照旧')
  assert.equal(read('pages/index/index.wxml').split("(item.priceFrom === 0 ? '免费' : '待定')").length - 1, 2)
})

test('主题结算层与活动报名的优惠文案和全站同一价格写法', () => {
  const js = read('pages/topic/index/index.js')
  assert.match(js, /'已减免 ' \+ money\.yuan\(deduct\)/)
  assert.match(js, /'一口价 ' \+ money\.yuan\(payAmt\)/)
  assert.match(read('pages/activity/baoming/baoming.js'), /'已减免 ' \+ moneyFormat\.yuan\(promoDeduct\)[\s\S]{0,40}'一口价 ' \+ moneyFormat\.yuan\(pay\)/)
})

// ---------- 完成页 ----------
test('通行证收不了款(开关关 / 老后端没给渠道)时完成页不推', () => {
  const { passOffer } = require('../../pages/play/finish-route-recommendation.js')
  const ov = { enabled: true, plans: [{ planCode: 'MONTH', title: '月卡', priceFen: 3900, validDays: 30 }] }
  assert.equal(passOffer(ov), null)
  assert.equal(passOffer(Object.assign({ channels: { xpay: { available: false } } }, ov)), null)
  assert.equal(passOffer(Object.assign({ channels: { xpay: { available: true } } }, ov)).priceText, '¥39')
})

test('下一条路线:编码标到区的也算同城', () => {
  const { pickCandidate } = require('../../pages/play/finish-route-recommendation.js')
  const rows = [{ id: 1, cityCode: '310100' }, { id: 2, cityCode: '320500', selfPlayPrice: 9 }, { id: 3, cityCode: null, selfPlayPrice: 9 }, { id: 4, cityCode: '310115', selfPlayPrice: 29 }]
  assert.equal(pickCandidate(rows, 1, {}).id, 4)
})

test('完成页推荐连点只开一页', () => {
  const src = /\n  goFinishRouteRecommendation\(e\) \{[\s\S]*?\n  \},/.exec(read('pages/play/index.js'))[0].trim().replace(/,$/, '')
  const urls = []
  const obj = new Function('finishRouteRecommendation', 'analytics', 'wx', 'return {' + src + '}')(
    require('../../pages/play/finish-route-recommendation.js'), { track() {} }, { navigateTo: (o) => urls.push(o) })
  obj.data = { mode: 2, finishRouteRecommendation: { kind: 'topic', id: 5 } }
  const e = { currentTarget: { dataset: { k: 'topic' } } }
  obj.goFinishRouteRecommendation(e); obj.goFinishRouteRecommendation(e)
  assert.equal(urls.length, 1)
  urls[0].complete()
  obj.goFinishRouteRecommendation(e)
  assert.equal(urls.length, 2, '返回后还能再点')
})
