// r17 L12:完局循环(评级用勋章页、战绩格、结局图鉴、下一条路线在分享卡正下方)+ D8 活动结束倒计时。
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

test('评级复用通关勋章页:战报到了才开,只读服务端 rating', () => {
  const page = loadPage()
  page._openMedalScreen()
  assert.notEqual(page.data.medalScreen.show, true, '战报没到不开')
  page._finishRating = { grade: 'A', percent: 76 }
  page._openMedalScreen()
  assert.equal(page.data.medalScreen.show, true)
  assert.equal(page.data.medalScreen.items[0].grade, 'A')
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

test('下一条路线紧跟分享卡,战绩格与图鉴在它下面;组件放在 playkit 分包', () => {
  const wxml = read('pages/play/index.wxml')
  const head = wxml.indexOf('class="finsheet__head"')
  const next = wxml.indexOf('class="finish-route-recommendation" wx:if="{{finishRouteRecommendation}}"')
  const loop = wxml.indexOf('<finish-loop')
  const grid = wxml.indexOf('class="finsheet__grid"')
  assert.ok(head > 0 && next > head && loop > next && grid > loop)
  const json = JSON.parse(read('pages/play/index.json'))
  assert.equal(json.usingComponents['finish-loop'], '/pages/playkit/components/finish-loop/index')
  assert.equal(json.componentPlaceholder['finish-loop'], 'view')
  const comp = read('pages/playkit/components/finish-loop/index.wxml')
  assert.match(comp, /item\.achieved \? item\.title/, '未达成只出剪影')
  assert.match(comp, /gallery\.sampleShown/, '占比只在样本够时出')
})
