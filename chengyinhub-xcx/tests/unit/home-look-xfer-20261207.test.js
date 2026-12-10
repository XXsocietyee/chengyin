'use strict'
// xfer-20261207 HOME 道:主题票夹 1:1 原型 home.js / home.css;编辑器画面风格的通用外观项(圣诞不在其中)与后端 ThemeLook 同口径。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const { zhSource } = require('../helpers/i18n-zh-source.js')
const ROOT = path.join(__dirname, '..', '..')
const read = (rel) => zhSource(path.join(ROOT, rel))
const look = require('../../pages/publish/utils/publish/theme-look.js')
const editor = require('../../pages/publish/fabu/theme-look-editor.js')
const tickets = require('../../pages/topic/utils/ticket-stack.js')
const JAVA = read('../chengyinhub-system/src/main/java/com/chengyinhub/business/util/ThemeLook.java')
const javaSet = (name) => JAVA.match(new RegExp('Set<String> ' + name + ' = set\\(([^)]*)\\)'))[1].match(/"([A-Z_]+)"/g).map((v) => v.slice(1, -1)).sort()

test('通用外观项:取值域与后端一致,圣诞不是任何一项的选项', () => {
  const styles = look.STYLES.map((s) => s.value).sort()
  for (const sk of look.SKINS) assert.deepEqual(sk.options.map((o) => o[0]).sort(), styles, sk.key)
  assert.deepEqual(javaSet('WEATHERS'), look.WEATHERS.map((o) => o[0]).sort())
  assert.deepEqual(javaSet('PRESS'), look.PRESS.map((o) => o[0]).sort())
  assert.deepEqual(javaSet('INTRO'), look.INTRO.map((o) => o[0]).sort())
  assert.deepEqual(javaSet('COMPANIONS'), look.COMPANIONS.map((o) => o[0]).sort())
  assert.match(JAVA, /SKIN_KEYS = Arrays\.asList\("gate", "pop", "bag", "answer"\)/)
  const all = JSON.stringify([look.SKINS, look.WEATHERS, look.PRESS, look.INTRO, look.COMPANIONS])
  assert.doesNotMatch(all, /XMAS|圣诞/)
  // 陪伴角色与玩家页 KINDS 同口径
  assert.deepEqual(look.COMPANIONS.slice(1).map((o) => o[0].toLowerCase()), require('../../pages/play/utils/play-companion.js').KINDS)
  // 两份 theme-look.js 逐字相同
  assert.equal(read('pages/play/utils/theme-look.js'), read('pages/publish/utils/publish/theme-look.js'))
})

test('通用外观项:读写往返、默认不落库、lookClass 只多出作者设过的项', () => {
  const n = look.normalizeLook({ style: 'paper', gate: 'cyber', pop: 'xmas', bag: 'survival', answer: 'paper', weather: 'snow', tod: 'dusk', press: 'plain', intro: 'off', companion: 'cat' })
  assert.equal(n.gate, 'CYBER'); assert.equal(n.pop, undefined); assert.equal(n.bag, 'SURVIVAL'); assert.equal(n.companion, 'CAT')
  assert.equal(look.skinOf(n, 'pop'), 'PAPER', '没设 = 跟随风格')
  assert.equal(look.normalizeLook({ style: 'SURVIVAL', weather: 'RAIN' }).weather, undefined, '末世用自己的天气参数')
  assert.equal(JSON.parse(look.serializeLook({ style: 'STARDUST' })).style, 'STARDUST')   // audit AU-X3:明确选了星尘也存(否则玩家页当老主题)
  assert.match(look.lookClass(n), / look-gate--cyber look-bag--survival look-answer--paper look-weather--snow look-tod--dusk look-press--plain look-intro--off$/)
  // 键序与后端规范输出一致(后端测试 universalLookOptionsAreOptionalUppercaseAndOrdered 用同一串)
  assert.deepEqual(Object.keys(JSON.parse(look.serializeLook(Object.assign({}, n, { palette: 'RED' })))),
    ['style', 'params', 'transition', 'storyFont', 'palette', 'gate', 'bag', 'answer', 'weather', 'tod', 'press', 'intro', 'companion'])
})

test('编辑器:每项一行,首格跟随;点默认值(开场云层 开 / 按压 回弹)不落库;换到末世丢掉全主题天气', () => {
  // proto-1208 theme:通用外观项按「高级」分组(弹窗与组件 / 天气与时段 / 开场与动效 / 陪伴),每行首格仍是跟随
  const v = editor.view(JSON.stringify({ style: 'CYBER', gate: 'PAPER' }))
  const grp = (view, k) => view.groups.find((g) => g.key === k).rows
  assert.deepEqual(grp(v, 'parts').map((x) => x.key), ['gate', 'pop', 'bag', 'answer', 'press'])
  // theme-settings-1208:城市的子类就是时段(原型 .cp__palh「时段」),不再另给主题级「时段」行,免得两处打架
  assert.deepEqual(grp(v, 'sky').map((x) => x.key), ['weather'])
  assert.deepEqual(grp(editor.view(JSON.stringify({ style: 'PAPER' })), 'sky').map((x) => x.key), ['weather', 'tod'])
  assert.deepEqual(grp(v, 'motion').map((x) => x.key), ['intro', 'transition'])
  assert.deepEqual(grp(v, 'pal').map((x) => x.key), ['companion'])
  assert.equal(grp(v, 'parts')[0].options.find((o) => o.on).label, '纸页')
  assert.equal(grp(v, 'parts')[1].options[0].on, true)
  assert.match(v.cls, /look-gate--paper/, '预览与真弹窗用同一份 lookClass')
  assert.doesNotMatch(JSON.stringify(v.styles), /XMAS/)
  const page = { data: { formData: { look: '', chapters: [] } }, setData(d) { for (const k of Object.keys(d)) { if (k === 'formData.look') this.data.formData.look = d[k]; else this.data[k] = d[k] } } }
  Object.assign(page, editor.methods)
  const tap = (fn, ds) => page[fn]({ currentTarget: { dataset: ds } })
  tap('onLookExtra', { key: 'intro', value: 'OFF' })
  assert.equal(JSON.parse(page.data.formData.look).intro, 'OFF')
  tap('onLookExtra', { key: 'intro', value: 'ON' })
  assert.equal(JSON.parse(page.data.formData.look).intro, undefined)   // audit AU-X3:明确选了星尘也存(否则玩家页当老主题);默认值仍不落这一项
  tap('onLookExtra', { key: 'weather', value: 'FOG' })
  tap('onLookStyle', { value: 'SURVIVAL' })
  assert.equal(JSON.parse(page.data.formData.look).weather, undefined)
  assert.ok(!grp(page.data.lookView, 'sky').some((x) => x.key === 'weather'))
  const wxml = read('pages/publish/fabu/look-sheet.wxml')
  assert.match(wxml, /wx:for="\{\{lookView\.groups\}\}"/)
  assert.match(wxml, /bindtap="onLookPick"/)
})

test('票夹:原型尺寸(px × 750/390)、多于 5 张票条变窄、封面按 50% 40% 裁', () => {
  assert.equal(tickets.FULL, 900); assert.equal(tickets.STRIP, 96); assert.equal(tickets.STRIP_MANY, 85); assert.equal(tickets.GAP, 12)
  const few = tickets.layout(5, 0)
  assert.deepEqual(few.rows.map((r) => r.y), [0, 912, 1020, 1128, 1236])
  assert.equal(few.height, 1236 + 900)
  assert.deepEqual(tickets.layout(6, 5).rows.map((r) => r.y), [0, 97, 194, 291, 388, 485])
  assert.deepEqual(tickets.coverFit(4, 3), { h: 516, top: -56 })
  assert.deepEqual(tickets.coverFit(3, 1), { h: 377, top: 0 })
  const t = tickets.toTicket({ id: 1, name: '七封信', city: '上海市', totalTime: 100, totalMileage: 2.24, locationCount: 7, viewCount: 12 }, 2)
  assert.deepEqual(t.stats, [{ v: '100', k: '分钟' }, { v: '2.24', k: '公里' }, { v: '7', k: '站' }])
  assert.equal(t.live, '12 人看过'); assert.equal(t.route, '一条步行路线 · 上海'); assert.equal(t.no, 'No.003')
  const wxml = read('pages/topic/tickets/index.wxml'), wxss = read('pages/topic/tickets/index.wxss')
  // proto/home-1208:原型小程序版顶栏标题靠左(world.css:623 .phone.is-mp .tophd__t{left:64px;text-align:left}),不再居中
  assert.match(wxml, /<cy-nav-bar title="主题" title-align="left" \/>/)
  // proto/home-1208:票面右上 = 城市 · 外观名,读数 = 分钟 / 公里 / 章 / 外观(原型 home.js:21-23);外观只认 look_json 的枚举
  assert.equal(t.kind, '', '详情没到之前不放「城市定向」这类原型没有的词')
  const full = tickets.withInfo(t, { lookJson: '{"style":"PAPER","palette":"BLUE"}', totalChapterCount: 3 })
  assert.equal(full.kind, '纸本')
  assert.deepEqual(full.stats, [{ v: '100', k: '分钟' }, { v: '2.24', k: '公里' }, { v: '3', k: '章' }, { v: '纸本', k: '外观' }])
  assert.equal(tickets.lookName(''), '星尘'); assert.equal(tickets.lookName({ style: 'cyber' }), '城市'); assert.equal(tickets.lookName('{"style":"SURVIVAL"}'), '末世')
  assert.equal(tickets.lookName('{"style":"STARDUST","palette":"XMAS"}'), '圣诞'); assert.equal(tickets.lookName('{"style":"PAPER","palette":"XMAS"}'), '纸本'); assert.equal(tickets.lookName('{bad'), '星尘')
  assert.equal(tickets.withInfo(t, null), t)
  // 列表行自带 lookJson + chapterCount(后端 selectTicketFaceByIds)时直接出原型票面,页面不再逐票读详情
  const faced = tickets.toTicket({ id: 2, name: '旧物罢工', city: '上海', totalTime: 60, lookJson: '{"style":"CYBER"}', chapterCount: 3 }, 0)
  assert.equal(faced.faced, true); assert.equal(faced.kind, '城市'); assert.deepEqual(faced.stats, [{ v: '60', k: '分钟' }, { v: '3', k: '章' }, { v: '城市', k: '外观' }])
  assert.equal(t.faced, false)
  const js = read('pages/topic/tickets/index.js')
  assert.match(js, /t\.faced \? -1 : i/); assert.match(js, /if \(!need\.length\) \{ show\(\); return \}/)
  assert.match(wxml, /transition-delay:\{\{rows\[index\]\.on \? 0 : index \* 45\}\}ms/, '原型 .tkh.in .tkh__t 逐张 45ms')
  assert.match(wxss, /--tk-spring: \.62s cubic-bezier\(\.22,1\.18,\.36,1\);/)
  assert.match(wxss, /\.tk__t\.is-on \.tk__n \{ transform: translateY\(236rpx\) scale\(1\.53\); \}/)
  assert.doesNotMatch(wxss.replace(/\/\*[\s\S]*?\*\//g, ''), /transition:[^;]*\b(height|top|left|width|font-size|all)\b/)
})
