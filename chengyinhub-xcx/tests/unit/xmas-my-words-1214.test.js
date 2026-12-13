'use strict'
// Lane D 2026-12-14:圣诞颂歌收尾带上玩家自己写下的话 + 「明年的今天，它还会在这里等你」。
//   话 = 这一局留言站的结果(/journey/ending 的 archive.notes);收尾页、照片卡(弹窗 + 存图)、我的圣诞卡都显示;
//   明年:一次性订阅模板配好时出「明年今天提醒我」;不论订没订,往年的约定都在圣诞寻树选城页翻出来。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const XCX = path.resolve(__dirname, '../..')
const ROOT = path.resolve(XCX, '..')
const read = (f) => fs.readFileSync(path.join(XCX, f), 'utf8')
global.wx = global.wx || { getStorageSync: () => '', setStorageSync() {} }
if (typeof global.wx.showToast !== 'function') global.wx.showToast = () => {}
const XW = require('../../utils/xmas-words.js')
const XE = require('../../pages/play/utils/xmas-end.js')
const XP = require('../../pages/play/utils/xmas-play.js')

const NOTES = [{ title: '写给小时候的自己', text: ' 别怕，\n你会长成很好的大人 ' }, { title: '给明年的约定', text: '明年带爸妈来看树' }]

test('哪句是哪句:只认标题(明年 / 小时候),对不上用最后一句;两个结局各取各的', () => {
  const w = XW.words(NOTES)
  assert.deepEqual(w, { promise: '明年带爸妈来看树', past: '别怕， 你会长成很好的大人', any: '明年带爸妈来看树' })
  assert.equal(XW.sayFor(w, 'future'), '明年带爸妈来看树')
  assert.equal(XW.sayFor(w, 'past'), '别怕， 你会长成很好的大人')
  assert.equal(XW.sayFor(XW.words([NOTES[1]]), 'past'), '明年带爸妈来看树')   // 缺哪句用另一句
  const loose = XW.words([{ title: '留一句', text: '今晚很冷' }, { title: '', text: '  ' }])
  assert.deepEqual(loose, { promise: '', past: '', any: '今晚很冷' })
  assert.equal(XW.sayFor(loose, 'future'), '今晚很冷')
  assert.equal(XW.sayFor(XW.words(null), 'future'), '')
})

test('收尾页:有自己的话就替掉通用祝福(一屏不加行),没有就照旧', () => {
  const now = new Date(2026, 11, 20)
  const mine = XE.view({ walked: 5, photos: ['a'], date: '2026.12.20', endingKey: 'future', say: '明年带爸妈来看树' }, now)
  assert.equal(mine.say, '明年带爸妈来看树')
  assert.equal(mine.p, '这一晚，你们走过 5 棵圣诞树，拍下 1 张。')
  const plain = XE.view({ walked: 5, photos: [], date: '2026.12.20' }, now)
  assert.equal(plain.say, '')
  assert.equal(plain.p, '这一晚，你们走过 5 棵圣诞树。\n愿你和家人平安喜乐，把这一路的灯光带回家。')
  // 照片卡多一行话时方阵让出那一行,仍一屏放下
  const scr = { width: 375, height: 667, safeBottom: 0 }
  assert.equal(XE.fitSize(scr, true), Math.max(XE.MIN_RPX, XE.fitSize(scr, false) - XE.SAY_RPX))
})

test('收尾数据:这一局的话从 _loadLifeEnding 存下的 archive.notes 来,按结局方向取那一句', () => {
  const page = (code) => ({ data: { topicId: '9920001', topicName: '圣诞颂歌', nodes: [] }, _routeState: { sessionId: 77 }, _lifeEndingMeta: { title: '', code }, _xmasNotes: NOTES })
  const f = XP.finaleModel(page('XMAS_FUTURE'), new Date(2026, 11, 20))
  assert.equal(f.say, '明年带爸妈来看树')
  assert.equal(f.promise, '明年带爸妈来看树')
  assert.equal(XP.finaleModel(page('XMAS_PAST'), new Date(2026, 11, 20)).say, '别怕， 你会长成很好的大人')
  const none = XP.finaleModel({ data: { topicId: '9920001', nodes: [] }, _routeState: { sessionId: 78 } }, new Date(2026, 11, 20))
  assert.equal(none.say, '')
  assert.equal(none.promise, '')
  assert.match(read('pages/play/index.js'), /const archive = lifeArchive\.fromServer\(d && d\.archive, this\.data\.nodes\); this\._xmasNotes = archive\.notes;/)
})

test('收尾页 / 照片卡 / 我的圣诞卡都挂上这一句;提醒钮在 playkit 分包按需加载', () => {
  const wxml = read('pages/play/components/xmas-finale/index.wxml')
  assert.match(wxml, /<text class="xe-p">\{\{ev\.p\}\}<\/text>\s*<text wx:if="\{\{ev\.say\}\}" class="xe-say">「\{\{ev\.say\}\}」<\/text>/)
  assert.match(wxml, /<cy-xmas-promise wx:if="\{\{ev\.say\}\}" info="\{\{info\}\}" \/>/)
  assert.match(wxml, /<text wx:if="\{\{ev\.say\}\}" class="xp-say">「\{\{ev\.say\}\}」<\/text>\s*<view class="xp-meta">/)
  assert.match(wxml, /<text wx:if="\{\{item\.say\}\}" class="xdone__say">/)
  const json = JSON.parse(read('pages/play/components/xmas-finale/index.json'))
  assert.equal(json.usingComponents['cy-xmas-promise'], '/pages/playkit/components/xmas-promise/index')
  assert.equal(json.componentPlaceholder['cy-xmas-promise'], 'view')
  const js = read('pages/play/components/xmas-finale/index.js')
  assert.match(js, /prize: info\.prize \? info\.prize\.t : '', say: info\.say \|\| '' \}\);/)   // 我的圣诞卡存这一句
  assert.match(js, /XE\.fitSize\(this\._screen\(\), !!info\.say\)/)
  assert.match(read('pages/playkit/utils/xmas-lot-image.js'), /SAY_Y = GRID_TOP \+ IN \+ 8, META_Y = SAY_Y \+ SAY_N \* 20 \+ 10 \+ 8/)   // 存图同一行(集成后画布挪到 playkit 分包)
  const css = read('pages/play/components/xmas-finale/index.wxss')
  assert.match(css, /\.xe-say \{[^}]*-webkit-line-clamp: 2;[^}]*font-family: var\(--xe-serif\);[^}]*color: var\(--xe-gold\);/)
})

function loadPromise({ template, onRequest, subscribeResult }) {
  const subPath = require.resolve('../../utils/subscribe.js')
  const compPath = require.resolve('../../pages/playkit/components/xmas-promise/index.js')
  delete require.cache[compPath]
  const sub = require(subPath)
  const saved = sub.TEMPLATES.xmasPromise
  sub.TEMPLATES.xmasPromise = template
  const realRequest = sub.request
  sub.request = () => Promise.resolve({ status: subscribeResult })
  let def
  global.Component = (d) => { def = d }
  global.getApp = () => ({ sendRequest: onRequest })
  require(compPath)
  const comp = { data: Object.assign({}, def.data, { info: null }), setData(d) { Object.assign(this.data, d) } }
  Object.keys(def.methods).forEach((k) => { comp[k] = def.methods[k].bind(comp) })
  const restore = () => { sub.TEMPLATES.xmasPromise = saved; sub.request = realRequest; delete require.cache[compPath] }
  return { def, comp, restore }
}

test('提醒钮:挂上即收好这一局;模板没配不出钮;同意订阅才告诉服务端明年提醒', async () => {
  const calls = []
  const ok = (o) => { calls.push(o); o.success({ code: 200, data: { remind: !!o.data.remind } }) }
  // 模板没配:不出钮,但仍收好这一局(明年选城页能翻出来)
  let h = loadPromise({ template: '', onRequest: ok, subscribeResult: 'accepted' })
  h.comp.data.info = { routeSessionId: '77', promise: '明年带爸妈来看树' }
  h.def.lifetimes.attached.call(h.comp)
  assert.equal(h.comp.data.can, false)
  assert.deepEqual(calls.map((c) => [c.url, c.data.remind]), [['/api/xmas-card/promise', 0]])
  h.restore()
  // 配了模板 + 有给明年的约定:出钮;点了同意 → remind=1 → 「明年今天见」
  calls.length = 0
  h = loadPromise({ template: 'tpl-fixture', onRequest: ok, subscribeResult: 'accepted' })
  h.comp.data.info = { routeSessionId: '77', promise: '明年带爸妈来看树' }
  h.def.lifetimes.attached.call(h.comp)
  assert.equal(h.comp.data.can, true)
  h.comp.remind()
  await new Promise((r) => setImmediate(r))
  assert.deepEqual(calls.map((c) => c.data.remind), [0, 1])
  assert.equal(h.comp.data.on, true)
  h.restore()
  // 拒绝订阅:不告诉服务端提醒
  calls.length = 0
  h = loadPromise({ template: 'tpl-fixture', onRequest: ok, subscribeResult: 'rejected' })
  h.comp.data.info = { routeSessionId: '77', promise: '明年带爸妈来看树' }
  h.def.lifetimes.attached.call(h.comp)
  h.comp.remind()
  await new Promise((r) => setImmediate(r))
  assert.deepEqual(calls.map((c) => c.data.remind), [0])
  assert.equal(h.comp.data.on, false)
  h.restore()
  // 只写了给小时候的话(没有给明年的约定):不出钮
  h = loadPromise({ template: 'tpl-fixture', onRequest: () => {}, subscribeResult: 'accepted' })
  h.comp.data.info = { routeSessionId: '77', promise: '' }
  h.def.lifetimes.attached.call(h.comp)
  assert.equal(h.comp.data.can, false)
  h.restore()
})

test('前后端模板同步:xmasPromise / tplXmasPromise 都待公众平台创建,保持空值、不借用其它业务模板', () => {
  const sub = require('../../utils/subscribe.js')
  assert.equal(sub.TEMPLATES.xmasPromise, '')
  const yml = fs.readFileSync(path.join(ROOT, 'chengyinhub-admin/src/main/resources/application.yml'), 'utf8')
  assert.match(yml, /\n\s+tplXmasPromise: ""/)
  const impl = fs.readFileSync(path.join(ROOT, 'chengyinhub-system/src/main/java/com/chengyinhub/business/service/impl/WxSubscribeMsgServiceImpl.java'), 'utf8')
  assert.match(impl, /XMAS_PROMISE_PAGE = "subpackageJourney\/pages\/xmas\/index\?promise=1"/)
  assert.ok(fs.existsSync(path.join(XCX, 'subpackageJourney/pages/xmas/index.js')))   // 落地页是现有页面
})

test('明年:选城页翻出往年写下的约定(本季的不出;服务端读不到用本机圣诞卡)', () => {
  const now = new Date(2027, 11, 13)
  assert.deepEqual(XW.lastYears([{ date: '2026-12-20', notes: NOTES }], now), { text: '明年带爸妈来看树', year: '2026' })
  assert.deepEqual(XW.lastYears([{ date: '2027.01.02', notes: [{ title: '', text: '一月走完的' }] }], now), { text: '一月走完的', year: '2026' })
  assert.equal(XW.lastYears([{ date: '2027-12-12', notes: NOTES }], now), null)   // 本季刚走的,不算「去年」
  assert.equal(XW.lastYears([{ date: '2026.12.20', notes: NOTES }], new Date(2026, 11, 24)), null)
  // 多条取最近的
  const two = XW.lastYears([{ date: '2025.12.24', notes: [{ title: '给明年的约定', text: '旧的' }] }, { date: '2026.12.21', notes: [{ title: '给明年的约定', text: '新的' }] }], now)
  assert.equal(two.text, '新的')
  const page = read('subpackageJourney/pages/xmas/index.js')
  assert.match(page, /url: '\/api\/xmas-card\/promises', method: 'POST', hideLoading: true, silentError: true/)
  assert.match(page, /const CARDS_KEY = 'cy_xmas_cards_v1'/)
  assert.equal(XP.CARDS_KEY, 'cy_xmas_cards_v1')
  assert.match(read('subpackageJourney/pages/xmas/index.wxml'), /<view wx:if="\{\{vow\}\}" class="xcs__vow"/)
  // 选城页读约定是读请求:游客打开不弹登录
  const { isWriteRequest } = require('../../utils/transport/request-client.js')
  assert.equal(isWriteRequest({ url: '/api/xmas-card/promises' }, 'POST'), false)
})
