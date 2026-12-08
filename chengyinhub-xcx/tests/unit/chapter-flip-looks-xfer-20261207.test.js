'use strict'
/* xfer-20261207 LOOKS:每种外观一道章节门(原型 gates.js / paper.js / xmasgame.js)与通关纪念卡(原型 finale.js)。
 * 门 = canvas 2d / transform;卡 = card.wxs 在视图层逐帧转 rotateY(假视图层 + 可控时钟在 Node 里跑)。 */
const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const ROOT = path.resolve(__dirname, '../..')
const DIR = path.join(ROOT, 'pages/play/components/chapter-flip')
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')
const G = require('../../pages/play/components/chapter-flip/gates.js')
const { buildFinale, sheetFrom } = require('../../pages/play/utils/chapter-flip-data.js')

test('每种外观一道门:星尘三棱锥 / 城市站牌点阵 / 纸本折信 + 印 / 末世雾 / 圣诞针织面;四档不掉回圆点;老主题仍是圆点', () => {
  assert.equal(G.variantFor({ style: 'STARDUST' }), 'pyramid')
  assert.equal(G.variantFor({ style: ' stardust ' }), 'pyramid')
  assert.equal(G.variantFor({ style: 'STARDUST', palette: 'XMAS' }), 'knit')
  assert.equal(G.variantFor({ style: 'CYBER', palette: 'WHITE' }), 'board')
  assert.equal(G.variantFor({ style: 'cyber' }), 'board')
  assert.equal(G.variantFor({ style: 'PAPER' }), 'brush')
  assert.equal(G.variantFor({ style: ' PAPER ' }), 'brush')
  assert.equal(G.variantFor({ style: 'SURVIVAL' }), 'fog')
  assert.equal(G.variantFor({ style: 'Survival' }), 'fog')
  for (const style of ['STARDUST', 'PAPER', 'SURVIVAL', 'CYBER']) assert.notEqual(G.variantFor({ style }), 'dots', style)
  assert.equal(G.variantFor({ style: 'PAPER', legacy: true }), 'dots')
  assert.equal(G.variantFor(null), 'dots')
  assert.equal(G.variantFor({}), 'dots')
  assert.equal(G.variantFor({ style: '  ' }), 'dots')
  assert.deepEqual([1, 9, 10, 12, 20, 35].map(G.chineseNo), ['一', '九', '十', '十二', '二十', '三十五'])
  const wxml = read('pages/play/components/chapter-flip/index.wxml')
  assert.match(wxml, /class="cfp/)
  // proto-gates-1208:原型 paper.js 的纸本门是毛笔竖写 + 白文石印(覆盖了 gates.js 的折信),所以不再有 fold__*
  assert.match(wxml, /gp__seal/)
  assert.doesNotMatch(wxml, /fold__/)
  assert.match(wxml, /class="fog/)
  assert.match(wxml, /class="bd /)
  assert.match(read('pages/play/components/chapter-flip/index.wxss'), /\.cf__knit \{[^}]*transform-origin: 50% 100%;/)
})

test('站牌点阵:真 5×7 字面,亮格 + 暗格 = 两位数 70 格;居中', () => {
  const b = G.boardPoints('07', 195, 300, 1)
  assert.equal(b.on.length + b.ghost.length, 70)
  assert.equal(b.on.length, G.FONT[0].split('1').length - 1 + G.FONT[7].split('1').length - 1)
  const xs = b.on.concat(b.ghost).map((p) => p.x)
  assert.ok(Math.abs((Math.min(...xs) + Math.max(...xs)) / 2 - 195) < 0.01)
})

test('石印 / 雾天色 / 毛笔进度:纯画法,在假画布上跑得通;减动效直接写好', () => {
  const calls = []
  const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : (...a) => calls.push(k)), set: (t, k, v) => { t[k] = v; return true } })
  G.drawSeal(ctx, '城市漫游', 92, () => 0.5)
  assert.ok(calls.includes('fill') && calls.includes('fillText') && calls.includes('strokeRect'))
  assert.equal(ctx.globalCompositeOperation, 'destination-out', '白文:字是挖掉的')
  assert.equal(G.fogSky('#0E1012').length, 3)
  assert.equal(G.brushProgress(2, 0, 520, 300, true), 1)
  assert.equal(G.brushProgress(0, 300 + 260, 520, 300, false), 0.5)
})

function load() {
  let def = null
  const prev = global.Component
  global.Component = (d) => { def = d }
  delete require.cache[require.resolve(path.join(DIR, 'index.js'))]
  require(path.join(DIR, 'index.js'))
  global.Component = prev
  return def
}
function inst(def, props) {
  const c = { data: Object.assign({}, def.data, { mode: 'gate', faces: [], endInfo: null, info: { number: '03', title: '外滩' }, reducedMotion: true }, props), setData(p, cb) { Object.assign(this.data, p); if (cb) cb() }, triggerEvent() {} }
  Object.keys(def.methods).forEach((k) => { c[k] = def.methods[k].bind(c) })
  c._S = 1; c._W = 390; c._H = 844; c._cx = 195; c._cy = 281; c._ctx = {}; c._scene = { show: false }
  c._off = () => ({ width: 92, getContext: () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {} })), set: (t, k, v) => { t[k] = v; return true } }) })
  c._mask = () => new Uint8ClampedArray(390 * 420 * 4).fill(255)
  c._assemble = (o) => { c.assembled = o }
  return c
}

test('开场屏按外观分流:纸本写字 + 盖印,城市站牌,末世雾,圣诞针织开场后接三棱锥;星尘转三棱锥', () => {
  const def = load()
  const paper = inst(def, { look: { style: 'PAPER', palette: 'RED' }, faces: [{}, {}, { label: '通关 · 外滩的信' }] })
  paper._v = 'brush'; paper._gateIntro(paper.data.info)
  assert.deepEqual(paper._brush.text, ['第', '三', '章'])
  assert.ok(paper._brush.seal, '石印画好了')
  assert.deepEqual(paper.data.gp.chars.map((c) => c.d), [300, 820, 1340], '原型:第 i 字 300 + i·520ms 起写')
  assert.deepEqual(paper.data.gp.seal.cols, [['外', '滩'], ['的', '信']], '白文四字两列,自右向左')
  assert.equal(G.brushTimes(3).seal, 2060); assert.equal(G.captionAt('brush', 3), 2760, '原型:盖印 300+3·520+200,章首 +900')
  assert.equal(paper._brush.done, true, '减动效:直接写好')
  const city = inst(def, { look: { style: 'CYBER' } }); city._v = 'board'; city._gateIntro(city.data.info)
  assert.ok(city._board && city._board.pts.length > 10)
  const ys = city.data.boardView.on.concat(city.data.boardView.ghost).map((p) => p.y)
  assert.ok(Math.abs((Math.min(...ys) + Math.max(...ys)) / 2 - 310) < 0.6, '原型:点阵画布 top 120 高 380,中心 310px')
  assert.ok(city.data.boardView.on.every((p) => p.dy >= 260 && p.dy <= 460 && Math.abs(p.dx) <= 30), '亮点从下方散点飞入')
  const fog = inst(def, { look: { style: 'SURVIVAL' } }); fog._v = 'fog'; fog._gateIntro(fog.data.info)
  assert.ok(fog._fog && fog._fog.pts.length > 0 && fog._fog.done)
  assert.match(fog.data.fogView.bg, /rgba\(\d+,\d+,\d+,\.9\)/, '原型:天色以 .9 盖在 gate__under 上')
  assert.equal(G.fogSkyFor({ palette: 'RED' }, '')[0], '#7C98B6', '原型 weather.js:红 = 雨')
  // proto-gates-1208:原型 xmStart = xmFlipUp(针织开场 + 标题卡 + 出发)→ chapterGate(星尘三棱锥);所以圣诞不再是「针织面 + 圆点章号」,第二章起直接三棱锥
  const xmas = inst(def, { look: { style: 'STARDUST', palette: 'XMAS' }, info: { number: '01', title: '外滩' }, faces: [{}, { cover: 'c' }, { label: '通关 · 圣诞寻树 · 上海 · 南京西路' }] }); xmas._v = 'knit'; xmas._at = () => {}; xmas._toStart(false)
  assert.equal(xmas._stage, 'knit'); assert.equal(xmas.data.knitIn, true)
  assert.deepEqual([xmas.data.knit.title, xmas.data.knit.sub, xmas.data['knit.t']], ['圣诞寻树', '上海 · 南京西路', true], '减动效:针织面直接在,标题卡直接出')
  assert.match(xmas.data.knit.band, /upload\/xfer-20261208\/gates\/xmas-knit-band\.jpg$/)
  clearTimeout(xmas._knitAuto); xmas.onTap()
  assert.equal(xmas._v, 'pyramid', '翻走以后接三棱锥门'); assert.ok(xmas.data.pyr && !xmas.assembled, '不再落圆点章号')
  const xmas2 = inst(def, { look: { style: 'STARDUST', palette: 'XMAS' }, faces: [{ cover: 'p' }, { cover: 'c' }, { cover: 't' }] }); xmas2._v = 'knit'; xmas2._at = () => {}; xmas2._toStart(false)
  assert.equal(xmas2.data.knit, null); assert.equal(xmas2._v, 'pyramid', '第三章:不再出开场,直接三棱锥')
  // xfer-gates:业主「和 HTML 一模一样」—— 星尘门是真 CSS 3D 三棱锥(原型 prism.js),不再是画布 2D 投影;转动交给 gate-prism.wxs
  const star = inst(def, { look: { style: 'STARDUST' }, faces: [{ cover: 'p' }, { cover: 'c' }, { cover: 't' }] }); star._v = 'pyramid'; star._showScene = () => { star.shown = true }; star._at = () => {}; star._gateIntro(star.data.info)
  assert.ok(!star.shown, '不再画画布三棱锥')
  assert.deepEqual(star.data.pyr.faces.map((f) => f.img), ['t', 'p', 'c'], '第 3 章:这一章在 2 号面、上一章在 1 号面')
  assert.deepEqual([star.data.prism.from, star.data.prism.to], [1, 2], '从上一章那面转过来')
  const legacy = inst(def, {}); legacy._v = 'dots'; legacy._gateIntro(legacy.data.info)
  assert.ok(legacy.assembled.dots)
})

test('通关纪念卡:有外观才出(老主题仍是银色标志);数据只写真读数;不出声音', () => {
  const f = buildFinale({ cards: [{ id: 1, title: '外滩' }, { id: 2, title: '南京路' }], nodes: [{ chapterId: 1, done: true, imgUrl: 'https://x/a.jpg' }, { chapterId: 2, imgUrl: 'https://x/b.jpg' }], topicCover: 'https://x/c.jpg,https://x/d.jpg', topicName: '外滩的信', doneCount: 1, date: new Date(2026, 11, 7) })
  assert.deepEqual(f.card.chapters, ['外滩', '南京路'])
  assert.deepEqual(f.card.photos, ['https://x/a.jpg'], '没到的站不露照片')
  assert.equal(f.card.cover, 'https://x/c.jpg')
  assert.equal(f.card.kicker, '2026.12.07')
  const def = load()
  const legacy = inst(def, { mode: 'finale', card: f.card, look: { style: 'STARDUST', legacy: true } })
  assert.equal(legacy._souvenirOn(), false)
  const c = inst(def, { mode: 'finale', card: f.card, look: { style: 'PAPER', palette: 'WHITE' }, info: f.info })
  c._at = () => {}
  assert.equal(c._souvenirOn(), true)
  c._showSouvenir()
  assert.equal(c.data.souvenirOn, true); assert.equal(c.data.souvenir.title, '外滩的信')
  const js = read('pages/play/components/chapter-flip/index.js')
  assert.doesNotMatch(js, /chime|InnerAudioContext|playSound/, '业主:不要 UI 声音')
  assert.match(read('pages/play/index.wxml'), /mode="finale" faces="\{\{finale\.faces\}\}" info="\{\{finale\.info\}\}" look="\{\{finale\.look\}\}" card="\{\{finale\.card\}\}"/)
})

test('结算单:分数条、评语、成就、外观收藏;没传的槽留空,不编占位句', () => {
  const empty = sheetFrom({}, {})
  assert.equal(empty.show, false)
  assert.equal(empty.score, null)
  assert.equal(empty.line, '')
  assert.equal(empty.who, '')
  assert.deepEqual(empty.achievements, [])
  assert.deepEqual(empty.keeps, [])
  const full = sheetFrom({ score: 80, max: 100, line: '走得稳', who: '白袜', achievements: ['一次答对'], keeps: ['外滩', '南京路'] }, {}, 'board')
  assert.equal(full.score.total, '80')
  assert.equal(full.score.of, '分 / 100')
  assert.equal(full.score.w, '80.0%')
  assert.equal(full.kind, 'ticket')
  assert.equal(full.who, '白袜')
  assert.deepEqual(full.achievements, ['一次答对'])
  assert.equal(sheetFrom({ keeps: ['甲'] }, {}, 'brush').kind, 'paper')
  assert.equal(sheetFrom({ keeps: ['甲'] }, {}, 'fog').kind, 'pin')
  assert.equal(sheetFrom({ keeps: ['甲'] }, {}, 'pyramid').kind, 'token')
  assert.equal(sheetFrom({ keeps: ['甲'] }, {}, 'knit').kind, 'token')
  assert.equal(sheetFrom({ bars: [{ v: '3/5', k: '分' }] }).score.of, '分 / 5')
  assert.equal(sheetFrom({}, { stats: [{ v: '9', k: '站' }] }).score, null)
  const wxml = read('pages/play/components/chapter-flip/index.wxml')
  assert.doesNotMatch(wxml, /没有分数|没有评语|没有成就|没有收藏/)
  assert.match(wxml, /class="rc__score"/)
  assert.match(wxml, /class="rc__say"/)
  assert.match(wxml, /class="rc__chips"/)
  assert.match(wxml, /class="stamprow"/)
  assert.match(wxml, /keep--\{\{sheet\.kind\}\}/)
})

function loadCard(clock) {
  const src = fs.readFileSync(path.join(DIR, 'card.wxs'), 'utf8')
  const module = { exports: {} }
  vm.runInNewContext(src, { module, Math, getDate: () => ({ getTime: () => clock.t }) })
  return module.exports
}
function view() {
  const card = { style: {}, setStyle(s) { Object.assign(this.style, s) } }
  const foil = { style: {}, setStyle(s) { Object.assign(this.style, s) } }
  const frames = [], calls = [], state = {}
  return { card, foil, frames, calls, ins: { getState: () => state, selectComponent: () => card, selectAllComponents: () => [foil], requestAnimationFrame: (f) => frames.push(f), callMethod: (m) => calls.push(m) } }
}
const ry = (v) => Number(/rotateY\((-?[\d.]+)deg\)/.exec(v.card.style.transform)[1])

test('card.wxs:进场从 rotateY(-540) 跑原型弹簧(k90 / c13)落到正面;轻点翻到背面;拖动按惯性落到最近一面;减动效直接到位;只写 transform / background-position', () => {
  // proto-gates-1208:原型 finale.js 的进场是逐帧弹簧(过冲 ≈ +19°),不是一条 1s 贝塞尔;所以 .cfs__spin 那层 CSS 过渡退场,弹簧回到 card.wxs
  const css = read('pages/play/components/chapter-flip/index.wxss').replace(/\/\*[\s\S]*?\*\//g, '')
  assert.doesNotMatch(css, /cfs__spin/)
  assert.doesNotMatch(read('pages/play/components/chapter-flip/index.wxml'), /cfs__spin/)
  const clock = { t: 0 }, C = loadCard(clock), v = view()
  const run = (n) => { for (let i = 0; i < n && v.frames.length; i++) { clock.t += 16; v.frames.shift()() } }
  C.arm(true, false, v.ins, { getDataset: () => ({ rm: false }) })
  assert.equal(ry(v), -540, '从 -540° 起')
  let peak = -540; for (let i = 0; i < 200 && v.frames.length; i++) { clock.t += 16; v.frames.shift()(); peak = Math.max(peak, ry(v)) }
  assert.ok(peak > 15 && peak < 23, '原型弹簧的过冲约 +19°,实际 ' + peak)
  assert.equal(ry(v), 0, '停在正面'); assert.equal(v.frames.length, 0, '停稳后不再跑帧')
  const touch = (x) => ({ touches: [{ clientX: x, clientY: 300 }], currentTarget: { dataset: {} }, instance: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 300, height: 420 }) } })
  C.start(touch(100), v.ins); C.end(touch(100), v.ins)
  assert.deepEqual(v.calls, ['onCardFlip'])
  run(600); assert.equal(ry(v), 180, '轻点翻到背面')
  C.start(touch(100), v.ins); clock.t += 16; C.move(touch(160), v.ins); C.end(touch(160), v.ins)
  run(600); assert.equal(ry(v) % 180, 0, '松手落到某一面,不停在半路')
  assert.ok(/% /.test(v.foil.style['background-position']), '光箔跟着走')
  const v2 = view()
  C.arm(true, false, v2.ins, { getDataset: () => ({ rm: true }) })
  assert.equal(ry(v2), 0); assert.equal(v2.frames.length, 0, '减动效:不跑帧')
  const src = fs.readFileSync(path.join(DIR, 'card.wxs'), 'utf8')
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '')
  assert.doesNotMatch(code, /setData|'height'|min-height|'width'/)
  // xfer-gates:原型 .sc__glare 高光跟手指,也只写 transform
  assert.deepEqual([...new Set([...code.matchAll(/setStyle\(\{ '?([\w-]+)'?:/g)].map((m) => m[1]))].sort(), ['background-position', 'transform'])
})

test('门与卡不加关键帧、不过渡布局属性', () => {
  const css = read('pages/play/components/chapter-flip/index.wxss')
  assert.doesNotMatch(css, /@keyframes|transition:\s*all/)
  assert.match(css, /\.cf__knit \{[^}]*transform-origin: 50% 100%;/)
  const wxml = read('pages/play/components/chapter-flip/index.wxml')
  assert.match(wxml, /<wxs module="cardx" src="\.\/card\.wxs"><\/wxs>/)
  assert.match(wxml, /change:prop="\{\{cardx\.arm\}\}"/)
})

test('底图跟配色(原型 flatmap.js 浅底配浅图):星尘 / 末世的白 → white;纸本乌金笺 → black;其余不变', () => {
  const ms = require('../../utils/map-style.js')
  assert.equal(ms.kindForLook({ style: 'STARDUST', palette: 'WHITE' }), 'white')
  assert.equal(ms.kindForLook({ style: 'SURVIVAL', palette: 'WHITE' }), 'white')
  assert.equal(ms.kindForLook({ style: 'CYBER', palette: 'WHITE' }), '2077', '城市白天仍是深底')
  assert.equal(ms.kindForLook({ style: 'PAPER', palette: 'DEFAULT' }), 'black')
  assert.equal(ms.kindForLook({ style: 'PAPER', palette: 'RED' }), 'paper')
  assert.equal(ms.kindForLook({ style: 'PAPER' }), 'paper', '没设配色的老纸本主题不变')
  assert.equal(ms.kindForLook({ style: 'STARDUST', palette: 'WHITE', map: '2077' }), '2077', '作者选的底图优先')
  assert.equal(ms.kindForLook({ style: 'STARDUST', palette: 'WHITE', legacy: true }), 'black')
})

test('城市街景(业主决定 2):预渲染静帧走 OSS,五个时段 × 3 帧都在仓库根 assets 与清单里;署名跟着图', () => {
  const cb = require('../../pages/play/utils/city-bg.js')
  const config = require('../../utils/config.js')
  const url = cb.cityBgFor({ style: 'CYBER', palette: 'WHITE' }, 0)
  assert.equal(url, 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/city/city-white-0.jpg')
  assert.equal(config.isTrustedAssetUrl(url), true, '图片白名单')
  assert.equal(cb.cityBgFor({ style: 'CYBER' }, 4), cb.BASE + 'city-default-1.jpg')
  assert.equal(cb.cityBgFor({ style: 'PAPER' }, 0), '')
  assert.equal(cb.cityBgFor({ style: 'CYBER', legacy: true }, 0), '')
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, '../docs/handoff/xfer-20261207-oss-manifest-looks.json'), 'utf8')).files
  for (const p of ['default', 'blue', 'red', 'yellow', 'white']) for (let k = 0; k < 3; k++) {
    const local = 'assets/xfer-20261207/city/city-' + p + '-' + k + '.jpg'
    assert.ok(fs.existsSync(path.join(ROOT, '..', local)), local)
    assert.equal(manifest[local], 'upload/xfer-20261207/city/city-' + p + '-' + k + '.jpg')
  }
  const wxml = read('pages/play/index.wxml')
  assert.equal((wxml.match(/<image class="look-city" src="\{\{lookCity\}\}"/g) || []).length, 2)
  assert.match(wxml, /look-city__credit[^>]*>\{\{lookCityCredit\}\}/)
  assert.equal(cb.CREDIT, 'Littlest Tokyo · Glen Fox · CC BY 4.0')
})

/* xfer-gates:星尘门的真 3D 三棱锥(原型 prism.js pyramid(250, {tiltX:-10}))—— 面的几何、gate-prism.wxs 的转面与摆动 */
function loadPrism(clock) {
  const src = fs.readFileSync(path.join(ROOT, 'pages/play/utils/wxs/gate-prism.wxs'), 'utf8')
  const module = { exports: {} }
  vm.runInNewContext(src, { module, Math, Number, getDate: () => ({ getTime: () => clock.t }) })
  return module.exports
}
test('gate-prism:面是 rotateY(i·120) translateZ(r) rotateX(tilt) 的三角面;转一面 650ms 停在这一章那面;之后 ±7° 摆;减动效直接到位不摆', () => {
  const geo = G.prismGeom(1)
  assert.equal(Math.round(geo.Hh), 255); assert.equal(geo.r.toFixed(2), '72.17'); assert.equal(geo.tilt.toFixed(1), '15.8')
  const lay = G.prismLayout([{ cover: 'p' }, { cover: 'c' }, { cover: 't' }], 0, 1)
  assert.equal(lay.rise, true, '第一章升起')
  assert.match(lay.faces[1].style, /transform:rotateY\(120deg\) translateZ\(72\.17px\) rotateX\(15\.802deg\)/)
  const clock = { t: 0 }, P = loadPrism(clock)
  const rot = { style: {}, setStyle(s) { Object.assign(this.style, s) } }
  const sh = [0, 1, 2].map(() => ({ style: {}, setStyle(s) { Object.assign(this.style, s) } }))
  const frames = [], ins = { getState: ((st) => () => st)({}), selectComponent: () => rot, selectAllComponents: (q) => (q === '.cfp__sh' ? sh : []), requestAnimationFrame: (f) => frames.push(f) }
  const ry = () => -Number(/rotateY\((-?[\d.]+)deg\)/.exec(rot.style.transform)[1])
  P.arm(G.prismMotion(3, 1, false), null, ins)
  assert.equal(ry(), 240, '先正对上一章那面')
  const run = (ms) => { const end = clock.t + ms; while (clock.t < end && frames.length) { clock.t += 16; frames.shift()() } }
  run(380 + 660)
  assert.ok(Math.abs(ry() - 360) <= 7.01, '转到这一章那面(只沿一个方向转一面)')
  assert.equal(Number(sh[0].style.opacity) < 0.1, true, '正对的面不压暗')
  assert.ok(Number(sh[1].style.opacity) > 0.8, '背过去的面压暗到 .85')
  run(900); assert.notEqual(ry(), 360, '转完以后左右摆')
  const st2 = {}, ins2 = Object.assign({}, ins, { getState: () => st2 }), f0 = frames.length
  P.arm(G.prismMotion(3, 1, true), null, ins2); frames.splice(f0).forEach((f) => f())
  assert.equal(ry(), 360, '减动效:直接到这一章那面,不摆'); assert.equal(st2.run, false)
})

/* proto-gates-1208 r2:原型的震动节拍(AUDIT 震动表 gates 各行)、通关屏的天色底、纪念卡陀螺仪随页面前后台(AU-B11)、站点圆牌 30px */
test('r2:震动节拍按原型的间隔连发;末世通关屏铺这一档天色;陀螺仪切后台就停;站点圆牌用原型最后生效的 30px', () => {
  assert.deepEqual(G.pulses([10, 50, 10, 50, 30]), [{ at: 0, type: 'light' }, { at: 60, type: 'light' }, { at: 120, type: 'heavy' }])
  assert.deepEqual(G.pulses([6, 30, 14]).map((p) => p.at + ':' + p.type), ['0:light', '36:medium'])
  assert.deepEqual(G.buzz(G.HAPTIC.flag, true), [], '减动效不震')
  assert.match(G.finaleBackdrop({ style: 'SURVIVAL', palette: 'BLUE' }), /#AFC4DF,#7D93AF 50%,#5C7390/)
  assert.equal(G.finaleBackdrop({ style: 'PAPER', palette: 'BLUE' }), '')
  const def = load()
  assert.equal(typeof def.pageLifetimes.hide, 'function'); assert.equal(typeof def.pageLifetimes.show, 'function')
  const js = read('pages/play/components/chapter-flip/index.js')
  for (const k of ['seal', 'cardLand', 'cardSnap', 'cardFlip', 'dissolve']) assert.match(js, new RegExp('G\\.HAPTIC\\.' + k))
  assert.match(read('pages/play/components/route-fly/index.js'), /G\.buzz\(G\.HAPTIC\.flag/)
  assert.match(read('pages/play/components/play-companion/index.js'), /G\.HAPTIC\.pokeLots : G\.HAPTIC\.pokeAway/)
  assert.match(read('pages/play/components/play-companion/index.wxml'), /bindtap="onPoke" bindtouchstart="onPress"/)
  const css = read('pages/play/components/route-fly/index.wxss')
  assert.match(css, /\.m3pin \{[^}]*width:30px; height:30px;[^}]*font-size:14px;/)
  assert.match(css, /\.mk--stop \.mk__c \{ --mb:-4px;/)
})
