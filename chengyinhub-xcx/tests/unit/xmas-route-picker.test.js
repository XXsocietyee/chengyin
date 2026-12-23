'use strict'

/* 圣诞寻树 · 城市路线地图(subpackageJourney/pages/xmas)与玩家页收尾(pages/play/utils/xmas-play.js)的纯逻辑。 */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const picker = require('../../subpackageJourney/pages/xmas/xmas-picker.js')
const XP = require('../../pages/play/utils/xmas-play.js')

test('上海站卡只在收到服务端照片时展示署名', () => {
  const node = { nodeId: 9920023, name: '终点 · 兴业太古汇', imgCredit: '2019 · HKR International' }
  const info = XP.topicInfo(9920001)
  assert.equal(XP.stopCard({ ...node, imgHidden: true }, info, 3, true).credit, '')
  const card = XP.stopCard({ ...node, imgUrl: 'a.jpg' }, info, 3, true)
  assert.equal(card.pic, 'a.jpg')
  assert.equal(card.credit, node.imgCredit)
})
const entry = require('../../subpackageRoam/utils/xmas-entry.js')
const XCX = path.resolve(__dirname, '../..')

function memStore(init) {
  const m = Object.assign({}, init || {})
  return { getStorageSync: (k) => m[k], setStorageSync: (k, v) => { m[k] = v }, m }
}

test('10 座城的卡片(隐藏城市不出,2026-12-08 起只剩哈尔滨);每城 ≤4 条路线(地图标记只做了 4 种颜色)', () => {
  const cards = picker.cityCards()
  assert.equal(cards.length, 10)
  for (const id of ['hrb']) assert.ok(!picker.cities().some((c) => c.id === id), id)
  for (const c of picker.cities()) assert.ok(c.routes.length >= 1 && c.routes.length <= 4, c.id)
  // 2026-12-14 包体:原生 <map> 用的 images/xmas-markers 标记图已删(城市页用烘图 xmas-map)
  assert.ok(!fs.existsSync(path.join(XCX, 'subpackageJourney/images/xmas-markers')))
  for (const c of picker.cities()) for (const r of c.routes) assert.ok(r.stops.length <= 8, r.id + ' numbered pins go to 8')
})

// 2026-12-14 包体:原生 <map> 的 polylines / markers 删除,改核对烘图地图层的绑定(mapSlot);路线色改按序号取低饱和 ROUTE_TONES
test('整城视图:每条路线一条折线 + 起点字母 + 树点;选中一条:只它亮、树按顺序编号、别的变灰', () => {
  const c = picker.city('hk')   // 2026-12-07 起上海只剩 1 条路线,用 4 条路线的香港
  const all = picker.mapSlot(c, -1, {}, 300, 88, true)
  assert.equal(all.routes.length, c.routes.length)
  // 2026-12-18 业主:不再规定路线 —— 地图上每个区域只留一个字母,不画折线、不插具体的树
  for (const [i, r] of all.routes.entries()) { assert.equal(r.colour, picker.ROUTE_TONES[i]); assert.ok(r.on); assert.equal(r.line.length, 0) }
  assert.equal(all.starts.length, c.routes.length)
  const sel = picker.mapSlot(c, 1, {}, 300, 88, true)
  assert.deepEqual(sel.routes.map((r) => r.on), c.routes.map((_, i) => i === 1))
  assert.equal(sel.trees.length, 0)
  assert.match(require('fs').readFileSync(require('path').join(__dirname, '../../subpackageJourney/pages/xmas/city/index.js'), 'utf8'), /picker\.mapSlot\(c, this\.data\.sel, this\._col, sh, top, true\)/)
})

test('点标记 / 点线 → 选中哪条路线', () => {
  const c = picker.city('hk')
  // 2026-12-14 包体:routeOfMarker 随原生标记删除(烘图地图层的点树 / 点起点由 city/index.js onMapTree / onMapRoute 处理)
  const [lng, lat] = c.routes[0].line[Math.floor(c.routes[0].line.length / 2)]
  assert.equal(picker.routeNear(c, lng, lat, 5), 0)
  assert.equal(picker.routeNear(c, lng + 1, lat + 1, 50), -1)
  assert.ok(picker.tapToleranceM(13, 22.3) > picker.tapToleranceM(17, 22.3))
})

test('详情面板:按顺序的树、事实、topicId;取景下边距 = 面板高度 + 留白', () => {
  const c = picker.city('mo')   // 需要 ≥2 条路线(整城取景比单条多)
  const d = picker.routeDetail(c, 0)
  assert.deepEqual(d.stops, [])   // 2026-12-18 业主:区域里自己找,不列按顺序的树
  assert.match(d.from, /^不规定路线/)
  assert.ok(/^99\d{5}$/.test(String(d.topicId)))
  assert.ok(d.facts.length >= 1)
  assert.equal(picker.routeDetail(c, 99), null)
  const pad = picker.fitPadding(412.4, 88)
  assert.equal(pad[2], 436)
  assert.equal(pad[0], 104)
  assert.ok(picker.fitPoints(c, 0).length >= 2 && picker.fitPoints(c, -1).length > picker.fitPoints(c, 0).length)
})

test('官方线路列表认得出 16 个圣诞主题;续玩记录与卡片数从本机读', () => {
  let n = 0
  for (const c of picker.cities()) for (const r of c.routes) { assert.ok(entry.isXmasTopic(r.topicId)); n++ }
  assert.equal(n, 17)   // 2026-12-08 xmasroutes:+青岛 / 天津 / 西安各一条
  assert.equal(entry.isXmasTopic('9913001'), false)
  assert.equal(entry.line, '10 座城 · 58 棵圣诞树')   // 2026-12-12 +成都太古里 +广州天环 +西安南门4处(往年);2026-12-08:原型 homeExtras 读数,数整座城的树(不只路线上的 40 棵)
  assert.equal(entry.url, '/subpackageJourney/pages/xmas/index')
  const topicId = picker.city('sz').routes[0].topicId
  const s = memStore({ [picker.RESUME_KEY]: { topicId, regId: 'R1', chapter: '第二节', done: false }, [picker.CARDS_KEY]: [{ no: 'No.1' }, { no: 'No.2' }] })
  const r = picker.readResume(s)
  assert.equal(r.city, '深圳'); assert.equal(r.regId, 'R1'); assert.equal(r.where, '第二节')
  assert.equal(picker.cardCount(s), 2)
  assert.equal(picker.readResume(memStore({ [picker.RESUME_KEY]: { topicId: '1' } })), null)
})

test('玩家页:XMAS 外观或 16 个主题 id 才接管;卡片格子不含选择站;编号 / 领取码格式;同一局只存一张', () => {
  const T = String(picker.city('sh').routes[0].topicId)
  const info = XP.topicInfo(T)
  assert.ok(info && info.badges)
  assert.equal(XP.isXmas({ style: 'STARDUST', palette: 'XMAS' }, '1'), true)
  assert.equal(XP.isXmas({ style: 'STARDUST', palette: 'XMAS', legacy: true }, '1'), false)
  assert.equal(XP.isXmas(null, T), false)   // parity-20261207:不再按主题 id 兜底,只认外观
  assert.equal(XP.isXmas({ palette: 'BLUE' }, '9913001'), false)
  const badgeNode = Object.keys(info.badges)[0]
  const nodes = [{ nodeId: 9920021, name: '张园 · 树', imgUrl: 'https://x/a.jpg', done: true },
    { nodeId: Number(badgeNode), name: '太古汇 · 大树', picUrl: 'https://x/me.jpg', done: true },
    { nodeId: info.choice, name: '跟哪个幽灵走？', done: true }]
  const ts = XP.tiles(nodes, info)
  assert.equal(ts.length, 2)
  assert.equal(ts[1].own, true); assert.equal(ts[1].earned, true); assert.equal(ts[1].badge, info.badges[badgeNode])
  assert.equal(ts[0].name, '张园')
  const sn = XP.serial(() => 0.5)
  assert.match(sn.no, /^No\.\d{5}$/); assert.match(sn.code, /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/)
  const s = memStore()
  XP.saveCard({ runKey: 'k1', no: 'No.11111', code: 'AAAA-BBBB' }, s)
  XP.saveCard({ runKey: 'k1', no: 'No.22222', code: 'CCCC-DDDD' }, s)
  XP.saveCard({ runKey: 'k2', no: 'No.33333', code: 'EEEE-FFFF' }, s)
  assert.deepEqual(XP.readCards(s).map((c) => c.no), ['No.33333', 'No.22222'])
  assert.equal(XP.cardForRun('k1', s).code, 'CCCC-DDDD')
  assert.equal(XP.PRIZE, null, '实物奖品未定之前不写')
})

test('收尾接管:真实通关才接管,写完成标记;试玩 / 探店日 / 非圣诞主题不接管', () => {
  const T = String(picker.city('gz').routes[0].topicId)   // 青岛已隐藏
  global.wx = memStore()
  try {
    const m = XP.methods()
    const page = Object.assign({ data: { allDone: true, topicId: T, regId: 'R9', nodes: [], topicName: 'x' }, _look: { style: 'STARDUST', palette: 'XMAS' }, _routeState: { sessionId: '77' }, _lifeEndingMeta: { title: '结局二 · 回看 2026' },
      setData(p) { Object.assign(this.data, p) } }, m)
    assert.equal(page._xmasFinale(false), true)
    assert.equal(page.data.xmasFinale.show, true)
    assert.equal(page.data.xmasFinale.city, '广州')
    assert.equal(page.data.xmasFinale.endingShort, '回看 2026')
    assert.equal(global.wx.m[XP.RESUME_KEY].done, true)
    assert.equal(page._xmasFinale(true), false)
    page.data.isPreview = true
    assert.equal(page._xmasFinale(false), false)
    const other = Object.assign({ data: { allDone: true, topicId: '9913001' }, setData() {} }, m)
    assert.equal(other._xmasFinale(false), false)
  } finally { delete global.wx }
})

test('挂钩只占已有行:index.js / index.wxml 行数不变的单行挂钩,组件已注册', () => {
  const js = fs.readFileSync(path.join(XCX, 'pages/play/index.js'), 'utf8')
  assert.ok(js.indexOf("const xmasPlay = require('./utils/xmas-play.js');") > 0)
  assert.ok(js.indexOf('...xmasPlay.methods(),') > 0)
  assert.ok(js.indexOf('else this._xmasFinale(isShopDay);') > 0, 'z54 Q111c:纪念卡撤掉后圣诞寻树直接在 openFinish 里接管')
  const wxml = fs.readFileSync(path.join(XCX, 'pages/play/index.wxml'), 'utf8')
  assert.ok(wxml.indexOf('<xmas-finale wx:if="{{showFinish && xmasFinale.show}}"') > 0)
  const json = JSON.parse(fs.readFileSync(path.join(XCX, 'pages/play/index.json'), 'utf8'))
  assert.equal(json.usingComponents['xmas-finale'], '/pages/playkit/components/xmas-finale/index')
  const css = fs.readFileSync(path.join(XCX, 'pages/playkit/components/xmas-finale/index.wxss'), 'utf8') + fs.readFileSync(path.join(XCX, 'subpackageJourney/pages/xmas/city/index.wxss'), 'utf8') + fs.readFileSync(path.join(XCX, 'subpackageJourney/pages/xmas/index.wxss'), 'utf8')
  assert.doesNotMatch(css, /@keyframes|transition:\s*all|transition:[^;]*\b(height|width|top|left|margin|padding)\b/)
})

test('底图不写死:仓库无 key → subkey 空 + layer-style 0(官方默认);注入 key 后按星尘外观取 black 序号', () => {
  assert.deepEqual(picker.mapBinding(), { subkey: '', layerStyle: 0 })
  assert.deepEqual(picker.mapBinding({ subkey: 'K', black: 2, white: 1, paper: 3, cyber: 4 }), { subkey: 'K', layerStyle: 2 })
  // 2026-12-07 业主「和 HTML 原型一模一样」:城市页的地图改由本地 lane 画原型自己的暗色底图(不再铺腾讯 <map>),本页只留 .xm-mapslot 与绑定
  const wxml = fs.readFileSync(path.join(XCX, 'subpackageJourney/pages/xmas/city/index.wxml'), 'utf8')
  assert.match(wxml, /<view class="xm-mapslot"/)
  assert.doesNotMatch(wxml, /<map\b/)
  const js = fs.readFileSync(path.join(XCX, 'subpackageJourney/pages/xmas/city/index.js'), 'utf8')
  assert.doesNotMatch(js, /layerStyle: [1-9]/)
})

test('城市面板 1:1 原型:头一句 + 时段、路线卡读数、说明事实、图鉴、地图层绑定、续玩只认本城', () => {
  const c = picker.city('hk')   // 2026-12-08:2026 数据里上海只有一条路线,换成四条路线的香港
  const LIT = { ['hk:' + c.trees[0].n]: 1 }
  const h = picker.cityHead(c, LIT)
  assert.equal(h.blurb, c.blurb); assert.equal(h.best, c.best); assert.equal(h.got, 1); assert.equal(h.total, c.trees.length)
  const rc = picker.routeCards(c)[0]
  assert.match(rc.meta, /^自己找 \d+ 棵树$/); assert.equal(rc.fit, '')   // 2026-12-18 业主:不写走路公里
  const d = picker.routeDetail(c, 0)
  assert.match(d.facts[0].t, /^故事约 .+，可以坐下来听；中途可「今天先到这儿」，改天接着走$/)
  assert.deepEqual(d.stops, [])
  const b = picker.book(c, LIT)
  assert.equal(b.cells.length, c.trees.length); assert.equal(b.cells.filter((x) => x.got).length, 1)
  assert.match(b.sub, /^1 \/ \d+ 棵已点亮$/); assert.ok(b.cells.every((x) => !x.src || /^https:\/\/chengyin-oss\./.test(x.src)))
  const m = picker.mapSlot(c, 1, {}, 400, 88, true)
  assert.equal(m.sel, 1); assert.equal(m.padding.bottom, 424); assert.match(m.tree3d, /xmas-map\/tree3d\.png$/)
  assert.equal(m.trees.length, 0)
  const T = String(c.routes[0].topicId), s = memStore({ [picker.RESUME_KEY]: { topicId: T, chapter: '第二节' } })
  assert.equal(picker.readResume(s, 'hk').route, c.routes[0].name)
  assert.equal(picker.readResume(s, 'bj'), null)
})

test('站卡:节点字段拼出原型 xnx(标签分类、机位、徽章编号);走完记进本城图鉴', () => {
  assert.deepEqual(XP.parseTags('需购票 · 预售30—38元 · 市集 · 有热饮 · 往年信息 · 以现场为准').map((t) => t.k), ['paid', 'rest', 'old'])
  const T = String(picker.city('sh').routes[0].topicId), info = XP.topicInfo(T), id = Object.keys(info.badges)[1]
  const card = XP.stopCard({ nodeId: Number(id), name: '恒隆广场 · 树', description: '一句\n免费', cardHook: '免费\n最佳机位 · 天黑后：路口竖拍', hookText: 'x', address: 'a' }, info, 3, true)
  assert.equal(card.badgeNo, 2); assert.equal(card.k, '下一站 · 第 3 站'); assert.equal(card.say, '一句'); assert.deepEqual(card.tips, [{ b: '最佳机位 · 天黑后', s: '路口竖拍' }])
  const s = memStore()
  XP.collect([{ nodeId: 1, name: '恒隆广场 · 树', done: true }, { nodeId: info.choice, name: '选择', done: true }, { nodeId: 2, name: '沿途的一棵圣诞树', done: true }], info, s)
  assert.deepEqual(Object.keys(s.m[XP.COL_KEY]), ['sh:恒隆广场'])
  const wxml = fs.readFileSync(path.join(XCX, 'pages/play/index.wxml'), 'utf8')
  assert.ok(wxml.indexOf('<xmas-stop wx:if="{{wfxKind === \'xmas\' && xmasStops[item.nodeId]}}" stop="{{xmasStops[item.nodeId]}}" />') > 0)
})

// 2026-12-08 proto/xmas:按渲染出来的原型对齐收尾 —— 彩球 88px、±2° 每颗提前 0.7s、花环淡出卡淡入(不翻)、
// 我的圣诞卡是压在完成面板上的玻璃底板(listSheet)、图鉴一行读「已点亮 / 总数」并打开本城图鉴。
test('收尾对齐原型:彩球尺寸与摆动、淡入淡出、我的圣诞卡底板、图鉴读数', () => {
  const css = fs.readFileSync(path.join(XCX, 'pages/playkit/components/xmas-finale/index.wxss'), 'utf8')
  const wxml = fs.readFileSync(path.join(XCX, 'pages/playkit/components/xmas-finale/index.wxml'), 'utf8')
  const js = fs.readFileSync(path.join(XCX, 'pages/playkit/components/xmas-finale/index.js'), 'utf8')
  assert.match(css, /\.xbau__ball \{ width: 169rpx; height: 169rpx;/)
  assert.match(css, /\.xbau\.out \{ opacity: 0; \}/)
  assert.doesNotMatch(css, /rotateX/)
  assert.match(js, /\(t \+ i \* 700\) % 4000/); assert.match(js, /\* 2\)\.toFixed\(1\) \+ 'deg\)'/)
  assert.match(wxml, /class="xshw \{\{cardsOn \? 'on' : ''\}\}/); assert.match(wxml, />好的<\/view>/)
  assert.match(css, /\.xsh \{[^}]*transition: transform \.6s cubic-bezier\(\.22, 1\.15, \.36, 1\)/)
  assert.match(wxml, /\{\{info\.got\}\}\{\{info\.total \? ' \/ ' \+ info\.total : ''\}\}/)
  assert.match(js, /city\/index\?city=' \+ id \+ '&book=1'/)
  const T = String(picker.city('hk').routes[0].topicId)
  assert.equal(XP.topicInfo(T).trees, picker.city('hk').trees.length)
  assert.match(fs.readFileSync(path.join(XCX, 'subpackageJourney/pages/xmas/city/index.js'), 'utf8'), /options\.book\) \|\| ''\) === '1'/)
})

// 2026-12-08 proto/xmas:原型把「坐下来听」画在走完的站卡上(.xnx__sit),「更多」里有今天先到这儿 / 下一棵树 / 本城图鉴。
test('走完的站卡带坐下来听的提示;更多里有圣诞主题自己的三行', () => {
  const T = String(picker.city('hk').routes[1].topicId), info = XP.topicInfo(T)
  const n = { nodeId: 7, name: '利东街 · 8米星光礼物树', fragmentText: '下面这段故事约 24 分钟，适合在「利东街咖啡」坐下来听。' }
  assert.equal(XP.stopCard(n, info, 2, true).sit, '')
  assert.equal(XP.stopCard(Object.assign({ done: true }, n), info, 2, false).sit, '下面这段故事约 24 分钟，适合在「利东街咖啡」坐下来听')
  const sql = fs.readFileSync(path.join(XCX, '../sql/draft_20261207_xmas_tree_hunt_31_topics.sql'), 'utf8')
  assert.doesNotMatch(sql, /歇一歇/)   // 不再在故事里重复一段
  assert.match(sql, /坐下来听/)
  const stop = fs.readFileSync(path.join(XCX, 'pages/play/components/xmas-finale/stop/index.wxml'), 'utf8')
  assert.match(stop, /<text wx:if="\{\{stop\.done && stop\.sit\}\}" class="xnx__sit">\{\{stop\.sit\}\}<\/text>/)
  const s = memStore({ [XP.COL_KEY]: { ['hk:' + picker.city('hk').trees[0].n]: 1, 'sh:外滩源': 1 } })
  assert.deepEqual(XP.toolsModel([{ nodeId: 1, name: 'A · x', done: true }, { nodeId: 2, name: '利东街 · 8米星光礼物树' }], info, s), { hasNext: true, next: '利东街', city: '香港', book: '1 / 14' })
  assert.equal(XP.toolsModel([{ nodeId: 1, name: 'A', done: true }], info, s).next, '都走完了')
  const wxml = fs.readFileSync(path.join(XCX, 'pages/play/index.wxml'), 'utf8')
  for (const h of ['xmasPause', 'xmasNextTree', 'xmasBook']) {
    assert.match(wxml, new RegExp('wx:if="\\{\\{wfxKind === \'xmas\' && xmasTools[^"]*\\}\\}" bindtap="' + h + '"'))
    assert.equal(typeof XP.methods()[h], 'function')
  }
  assert.match(wxml, /<text class="dt">今天先到这儿<\/text><text class="ds">保存进度，改天接着走<\/text>/)
})

// 2026-12-08 AUDIT AU-X10 / AU-03 / 触感表:圣诞主题的城市、徽章、选择站不靠 id 表也能认出来;票夹季节票数据;徽章条与分享的震动。
test('AU-X10 复制出来的圣诞主题(不在 id 表里)照样有徽章、城市和选择站;AU-03 票夹数据;徽章条', () => {
  const nodes = [
    { nodeId: 501, name: '合和商场 · 6米中庭树', hookText: '顺路经过 · 到了就收进图鉴', done: true },
    { nodeId: 502, name: '利东街 · 8米星光礼物树', hookText: '拍下这里，得徽章「阿里巴巴的书」', done: true, picUrl: 'x' },
    { nodeId: 503, name: '希慎广场 · 7米Dior姜饼树', hookText: '拍下这里，得徽章「最后一棵树」' },
    { nodeId: 504, name: '跟哪个幽灵走？', hookText: '这一站在故事里：跟哪个幽灵走？' },
  ]
  const info = XP.infoFor(123456, '圣诞寻树 · 香港 · 我自己排的一条', nodes)
  assert.equal(info.city, 'hk'); assert.equal(info.cityName, '香港'); assert.equal(info.routeName, '我自己排的一条'); assert.equal(info.trees, 14)
  assert.equal(info.choice, 504); assert.deepEqual(info.badges, { 502: '阿里巴巴的书', 503: '最后一棵树' })
  const card = XP.stopCard(nodes[2], info, 3, true)
  assert.equal(card.badge, '最后一棵树'); assert.equal(card.badgeNo, 2); assert.equal(card.badgeTotal, 2)
  assert.deepEqual(XP.tiles(nodes, info).map((t) => t.earned), [false, true, false])
  const T = String(picker.city('hk').routes[0].topicId)
  assert.equal(XP.infoFor(T, 'x', []), XP.topicInfo(T))   // 官方主题仍读生成的表
  assert.equal(XP.infoFor(1, '随便一个主题', []).city, '')
  const ticket = require('../../pages/topic/utils/xmas-ticket.js')
  assert.equal(ticket.no, 'No.000'); assert.equal(ticket.goLabel, '去选城市'); assert.equal(ticket.url, '/subpackageJourney/pages/xmas/index')
  assert.deepEqual(ticket.stats, [[10, '座城'], [58, '棵树'], ['免费', '多数'], ['圣诞', '外观']])   // 2026-12-08 xmasroutes:+青岛 / 天津 / 西安
  assert.equal(ticket.isXmasTopic(T), true); assert.equal(ticket.isXmasTopic(1), false)
  const stopJs = fs.readFileSync(path.join(XCX, 'pages/play/components/xmas-finale/stop/index.js'), 'utf8')
  assert.match(stopJs, /'stop\.done': function/); assert.match(stopJs, /was !== false \|\| !done/); assert.match(stopJs, /\}, 2600\)/)
  assert.match(fs.readFileSync(path.join(XCX, 'pages/play/components/xmas-finale/stop/index.wxml'), 'utf8'), /获得徽章 · \{\{stop\.badgeGot\}\} \/ \{\{stop\.badgeTotal\}\}/)
  // 业主 12-14:旧的单张圣诞卡(含「发给朋友」)删掉,收尾页的圣诞照片卡是唯一纪念
  assert.doesNotMatch(fs.readFileSync(path.join(XCX, 'pages/playkit/components/xmas-finale/index.js'), 'utf8'), /shareCard|_openCard/)
})

// 真机 z38 Q81a(Skyline):颂歌「更多 · 下一棵树」打开空深蓝页 —— 下一棵没坐标时 openMapPopup 退回 openStoryMap,
// 整条路线没坐标就关掉故事流(页面只剩左上搜索钮)。下一棵树不再走那条退路
test('下一棵树:没坐标的树不关故事流 —— 颂歌开寻树弹窗,其余只提示;有坐标照旧开导航弹层', () => {
  const m = XP.methods()
  const ow = global.wx, ot = global.setTimeout
  const toasts = []
  global.wx = { showToast: (o) => toasts.push(o.title) }
  global.setTimeout = (fn) => fn()
  try {
    const mk = (carol, node) => {
      const calls = []
      const p = { data: { carol, sessionToolsOpen: false, xmasTools: { hasNext: true, next: '大鹏所城' }, nodes: [{ nodeId: 1, done: true }, node] },
        setData(d) { Object.assign(this.data, d) }, openMapPopup: () => calls.push('map'), openStoryMap: () => calls.push('storyMap'), closeChapterFull: () => calls.push('close'), calls }
      p.openCarolTrees = m.openCarolTrees.bind(p)
      return p
    }
    const a = mk(true, { nodeId: 2, name: '大鹏所城 · 树' })
    m.xmasNextTree.call(a)
    assert.equal(a.data.carolTreesShow, true, '颂歌:开寻树弹窗')
    assert.deepEqual(a.calls, [], '不开导航弹层、不关故事流')
    const b = mk(true, { nodeId: 2, name: '大鹏所城', lat: 22.59, lng: 114.5 })
    m.xmasNextTree.call(b)
    assert.deepEqual(b.calls, ['map'], '有坐标:照旧开导航弹层')
    const c = mk(false, { nodeId: 2, name: '某树' })
    m.xmasNextTree.call(c)
    assert.deepEqual(c.calls, [])
    assert.ok(toasts.some((t) => /下一棵：大鹏所城/.test(t)), '其余圣诞主题:只提示下一棵')
  } finally { global.wx = ow; global.setTimeout = ot }
})
