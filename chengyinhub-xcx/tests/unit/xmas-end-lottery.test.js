// 圣诞颂歌收尾页 + 圣诞抽奖照片卡(业主 12-10 定稿,原型 origin/proto/brief-1208:docs/handoff/proto-parity-1208/xmas-end/)
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')

const XCX = path.resolve(__dirname, '../..')
const ROOT = path.resolve(XCX, '..')
const read = (f) => fs.readFileSync(path.join(XCX, f), 'utf8')
const XE = require('../../pages/play/utils/xmas-end.js')
const DIR = 'pages/play/components/xmas-finale/'

test('年份按日期:走的那个 12 月的下一年,不写死', () => {
  assert.equal(XE.yearFor('2026.12.24'), 2027)
  assert.equal(XE.yearFor('2027.12.01'), 2028)
  assert.equal(XE.yearFor('2027.01.02'), 2027, '元旦后走完:还是刚过去那个 12 月的下一年')
  assert.equal(XE.yearFor('', new Date(2030, 11, 3)), 2031)
  assert.equal(XE.view({ date: '2026.12.24' }).year, '2027')
  assert.doesNotMatch(read(DIR + 'index.wxml'), />2027</)
})

test('照片方阵(业主 12-14):按张数排、不留空格 —— 1 / 2 / 1+2 / 2×2 / 2+3 / 每行 3,10 张起每行 4、17 张起每行 5,再多取最近 25 张;方阵边长不变', () => {
  const ph = (n) => Array.from({ length: n }, (_, i) => 'p' + i)
  for (const [n, spec] of [[1, [1]], [2, [2]], [3, [1, 2]], [4, [2, 2]], [5, [2, 3]], [6, [3, 3]], [9, [3, 3, 3]], [10, [4, 4, 2]], [17, [5, 5, 5, 2]], [40, [5, 5, 5, 5, 5]]]) {
    const g = XE.grid(ph(n))
    assert.deepEqual(g.rows.map((r) => r.cells.length), spec, n + ' 张')
    assert.ok(g.rows.every((r) => r.cells.every((c) => c.src)), n + ' 张:没有空格')
    assert.equal(g.size, XE.CARD_RPX)
    assert.ok(Math.abs(g.rows[0].h * g.rows.length + XE.GAP_RPX * (g.rows.length - 1) - XE.CARD_RPX) < 0.1, '方阵大小不随张数变')
    assert.equal(XE.grid(ph(n), 500).size, 500)
    assert.equal(g.count, n)
  }
  const g = XE.grid(ph(30))
  assert.equal(g.rows[0].cells[0].src, 'p5'); assert.equal(g.rows[4].cells[4].src, 'p29')
  assert.equal(XE.grid([]).rows.length, 0)
})

test('一屏放下不滚动:方阵边长按屏高算(标准底部卡最高到顶下 192rpx),只随屏幕变、不随照片张数变', () => {
  assert.equal(XE.fitSize(null), XE.CARD_RPX)
  assert.equal(XE.fitSize({ width: 390, height: 844, safeBottom: 34 }), XE.CARD_RPX, 'iPhone 14:满尺寸')
  for (const s of [{ width: 375, height: 667, safeBottom: 0 }, { width: 320, height: 568, safeBottom: 0 }, { width: 390, height: 700, safeBottom: 34 }]) {
    const size = XE.fitSize(s), k = 750 / s.width
    assert.ok(size >= XE.MIN_RPX && size <= XE.CARD_RPX)
    assert.ok(size + XE.CHROME_RPX <= s.height * k - 192 - s.safeBottom * k + 0.5 || size === XE.MIN_RPX, JSON.stringify(s) + ' 放得下')
  }
  assert.equal(XE.fitSize({ width: 390, height: 400 }), XE.MIN_RPX)
  // CHROME_RPX 与样式同步:改了上下距就要一起改
  const css = read(DIR + 'index.wxss')
  for (const rule of [/\.xp-hd \{ height: 62rpx;/, /\.xp-grid \{ margin-top: 23rpx;/, /\.xp-meta \{ margin-top: 23rpx; height: 30rpx;/, /\.xp-steps \{ margin-top: 31rpx; height: 34rpx;/, /\.xp-go \{ margin-top: 31rpx; height: 92rpx;/, /\.xp-card \{ padding: 23rpx 23rpx 23rpx;/]) assert.match(css, rule)
})

test('照片只取玩家本人这一局拍的(节点 picUrl),计数写进收尾句和卡片', () => {
  const nodes = [{ nodeId: 1, picUrl: 'a' }, { nodeId: 2, imgUrl: 'tree' }, { nodeId: 3, picUrl: 'b, c' }, null]
  assert.deepEqual(XE.ownPhotos(nodes), ['a', 'b', 'c'])
  const v = XE.view({ walked: 7, photos: ['a', 'b'], city: '上海', date: '2026.12.24' })
  assert.equal(v.line, '这一晚，你们走过 7 棵圣诞树，拍下 2 张。')
  assert.equal(v.meta, '上海 · 圣诞颂歌 · 2026.12.24')
  assert.equal(v.count, '7 棵树 · 2 张')
  assert.equal(XE.view({ walked: 3 }).line, '这一晚，你们走过 3 棵圣诞树。')
  global.wx = { getStorageSync() { return null }, setStorageSync() {} }
  try {
    const XP = require('../../pages/play/utils/xmas-play.js')
    const m = XP.finaleModel({ data: { topicId: '1', topicName: '圣诞寻树 · 上海 · x', nodes } })
    assert.deepEqual(m.photos, ['a', 'b', 'c'])
    assert.match(m.code, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/, '抽奖码就是原领取码')
  } finally { delete global.wx }
})

test('素材走 OSS xfer-20261207/xmas-end,harness 可经 globalData.xmasEndBase 换基址;字体 loadFontFace 一次、失败回落', () => {
  assert.equal(XE.asset('logo-light.png', {}), 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/upload/xfer-20261207/xmas-end/logo-light.png')
  assert.equal(XE.asset('logo-dark.png', { globalData: { xmasEndBase: 'http://127.0.0.1:8765/xe' } }), 'http://127.0.0.1:8765/xe/logo-dark.png')
  const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/handoff/xfer-20261207-oss-manifest-xmas-end.json'), 'utf8'))
  for (const f of ['logo-light.png', 'logo-dark.png', 'divider-1.png', 'divider-2.png', XE.FONT_FILE]) {
    assert.equal(man.files['assets/xfer-20261207/xmas-end/' + f], 'upload/xfer-20261207/xmas-end/' + f)
    assert.ok(fs.existsSync(path.join(ROOT, 'assets/xfer-20261207/xmas-end', f)), f)
    assert.ok(!fs.existsSync(path.join(XCX, DIR, f)), '素材不进包')
  }
  XE._fontReset()
  const calls = []
  assert.equal(XE.ensureFont({ loadFontFace(o) { calls.push(o); o.fail() } }, {}), true)
  assert.equal(XE._fontState(), 'failed')
  assert.equal(XE.ensureFont({ loadFontFace(o) { calls.push(o) } }, {}), false, '整个小程序只载一次')
  assert.equal(calls.length, 1); assert.equal(calls[0].family, XE.FONT_FAMILY); assert.equal(calls[0].global, true)
  assert.match(calls[0].source, /xmas-end\/cormorant-garamond-300-digits\.woff2/)
  XE._fontReset()
  assert.equal(XE.ensureFont({}, {}), false); assert.equal(XE._fontState(), 'failed')
  XE._fontReset()
})

test('收尾页取代原完成面板:花环之后直接收尾页(业主 12-14 删旧圣诞卡),我的圣诞卡 / 图鉴成为页上的两行;入口只在圣诞收尾组件里', () => {
  const wxml = read(DIR + 'index.wxml'), css = read(DIR + 'index.wxss'), js = read(DIR + 'index.js')
  assert.match(wxml, /wx:if="\{\{stage === 'garland'\}\}"/); assert.doesNotMatch(wxml, /stage === 'card'|xcard__/)
  assert.match(wxml, /\{\{ev\.kick\}\}/); assert.match(wxml, /\{\{ev\.head\}\}/); assert.match(wxml, /\{\{ev\.badge\.name\}\}/)
  for (const t of ['收下这一晚', '城瘾 · 圣诞颂歌', '领圣诞照片卡', '我的圣诞卡', '图鉴', '再走一条', '圣诞照片卡', '保存图片', '分享给朋友', '凭领取码联系客服']) assert.ok(wxml.includes(t), t)
  // 业主 12-11「softened」:不出现「抽奖」字样,不引导去小红书(审核风险)
  assert.doesNotMatch(wxml.replace(/<!--[\s\S]*?-->/g, ''), />[^<]*(抽奖|小红书)[^<]*</)
  assert.ok(wxml.indexOf('领圣诞照片卡') < wxml.indexOf('>我的圣诞卡<') && wxml.indexOf('>我的圣诞卡<') < wxml.indexOf('图鉴</text>') && wxml.indexOf('图鉴</text>') < wxml.indexOf('>再走一条<'))
  assert.match(wxml, /\{\{info\.code\}\}<\/text><\/view>/, '抽奖码 = 领取码,在卡片标题行右边')
  const done = wxml.slice(wxml.indexOf('class="xdone xe'), wxml.indexOf('<!-- 我的圣诞卡(原型 xmCards'))
  assert.ok(done.length > 1000)
  assert.doesNotMatch(done, /https?:\/\/|navigator|奖品|prize/, '收尾页和抽奖卡:无外链、不写奖品')
  assert.doesNotMatch(wxml, /今晚的圣诞树都收好了|回到首页/)
  assert.match(css, /--xe-bg: #262626/); assert.match(css, /--xe-gold: #D9B76A/)
  assert.match(css, /\.xy-n \{[^}]*font-weight: 300; line-height: 1; letter-spacing: 27rpx; margin-right: -27rpx;/, '写法 A:字距 14px')
  assert.match(css, /--xe-serif: "CyCormorant", "Cormorant Garamond"[^;]*serif;/)
  assert.doesNotMatch(css, /@keyframes|transition:\s*all|transition:[^;]*\b(height|width|top|left|margin|padding)\b/)
  // 业主 12-10:弹窗用 app 标准底部卡(proto-sheet 中性浅卡:抓手 / 圆角 / 内边距 / 标准关闭 / 遮罩点空白与下拖收起 / 减少动态效果都由它管),
  // 不再自画米色底板与 ✕;收尾页在弹窗开着时停止滚动
  assert.match(wxml, /<proto-sheet wx:if="\{\{lotShow\}\}" show="\{\{lotShow\}\}" out="\{\{lotOut\}\}" neutral light kicker="圣诞照片卡" mask-id="xpMask" reduced-motion="\{\{reducedMotion\}\}" bind:close="closeLottery">/)
  assert.equal(JSON.parse(read(DIR + 'index.json')).usingComponents['proto-sheet'], '/components/proto-pop/sheet/index')
  assert.doesNotMatch(wxml + css, /xp-mask|xp-x\b|F4F1EA|#f4f1ea/i, '自画的米色底板 / 关闭钮已退场')
  assert.doesNotMatch(wxml.slice(wxml.indexOf('class="xdone xe'), wxml.indexOf('<!-- 我的圣诞卡(原型 xmCards')), /<scroll-view/, '业主 12-14:收尾页一屏放下,不滚')
  assert.match(css, /\.xe-acts \{ flex-direction: row;/, '业主 12-14:按钮横排')
  assert.match(css, /\.xp-card \{[^}]*box-shadow: 0 2rpx 6rpx var\(--xp-sh1\), 0 24rpx 56rpx var\(--xp-sh2\);/, '白卡一层轻影')
  assert.match(wxml, /<view class="xp" style="width: \{\{lot\.size \+ 46\}\}rpx;">/, '白卡、三步、按钮同宽对齐')
  // lead 12-10:深色字标在标题行最左,64×32px 写死(行内也写),载不出来重试一次
  assert.match(wxml, /<view class="xp-hd"><image class="xp-logo" src="\{\{xe\.logoDark\}\}" style="width: 123rpx; height: 62rpx;" mode="aspectFit" bindload="onLogoLoad" binderror="onLogoError"/)
  assert.match(css, /\.xp-logo \{ flex: none; flex-shrink: 0; width: 123rpx; min-width: 123rpx; height: 62rpx; display: block; \}/)
  assert.match(wxml, /wx:for="\{\{lot\.rows\}\}" wx:for-item="r"/)
  // 业主 12-14:整局只有几张照片 —— 按张数排、不留空格;一张没拍用各站插画
  assert.deepEqual(XE.grid(['a', 'b', 'c']).rows.map((r) => r.cells.length), [1, 2])
  assert.deepEqual(XE.grid(['a', 'b', 'c', 'd', 'e']).rows.map((r) => r.cells.length), [2, 3])
  assert.deepEqual(XE.grid(['a']).rows.map((r) => r.cells.length), [1])
  const st = XE.grid([], 600, ['t1', 't2']); assert.equal(st.story, true); assert.equal(st.count, 0); assert.deepEqual(st.rows[0].cells.map((c) => c.src), ['t1', 't2'])
  assert.ok(XE.grid(['a', 'b', 'c']).rows.every((r) => r.cells.every((c) => c.src)), '没有空格')
  // 只在圣诞收尾组件里;游玩页的挂钩不变
  const play = fs.readFileSync(path.join(XCX, 'pages/play/index.wxml'), 'utf8')
  assert.doesNotMatch(play, /参加圣诞抽奖|openLottery/)
  assert.doesNotMatch(js, /saveCard\(\) \{|_image\(\)/)
  assert.match(js, /saveLottery\(\) \{ this\._toAlbum\(this\._lotImage\(\)\); \}/)
})

// 业主 12-10:收尾页与抽奖弹窗全部纯色 —— 不用线性 / 径向渐变、渐变遮罩、渐变阴影;金按钮纯 #d9b76a 底 #262626 字,2027 纯 #d9b76a
test('收尾页与抽奖弹窗不用任何渐变(业主 12-10),金按钮 / 2027 是纯色香槟金', () => {
  const css = read(DIR + 'index.wxss'), js = read(DIR + 'index.js')
  const xe = css.slice(css.indexOf('/* 圣诞颂歌收尾页'), css.indexOf('/* 我的圣诞卡(原型 xmCards'))
  assert.ok(xe.includes('.xp-card') && xe.includes('.xe-btn--gold'), '切到的是收尾页 + 弹窗那一段')
  assert.doesNotMatch(xe, /gradient/i)
  assert.match(xe, /\.xe-btn--gold \{ color: var\(--xe-bg\); background: var\(--xe-gold\); \}/)
  assert.match(xe, /--xe-bg: #262626;/); assert.match(xe, /--xe-gold: #D9B76A;/)
  assert.match(xe, /\.xy-n \{[^}]*color: var\(--xe-gold\); \}/)
  const lot = js.slice(js.indexOf('_lotImage() {'))
  assert.doesNotMatch(lot, /Gradient/, '保存的白卡也不画渐变')
})

function fakeComponent(def, data) {
  const c = Object.assign({ data: Object.assign({}, def.data, data), setData(p) { Object.assign(this.data, p) }, triggerEvent() {} }, def.methods)
  return c
}

test('组件:keepCard 进收尾页(年份 / 方阵 / 素材),openLottery / closeLottery 开合,减少动态效果直接到终态;保存只画白卡', async () => {
  let def
  global.Component = (d) => { def = d }
  const saved = []
  global.wx = {
    getStorageSync() { return [{ no: 'No.1' }] }, setStorageSync() {},
    getMenuButtonBoundingClientRect() { return { top: 48 } }, loadFontFace() {},
    canvasToTempFilePath(o) { o.success({ tempFilePath: '/tmp/lot.jpg' }) },
    saveImageToPhotosAlbum(o) { saved.push(o.filePath); o.success() },
    vibrateShort() {}, showToast() {},
  }
  global.getApp = () => ({ globalData: {} })
  try {
    const p = require.resolve('../../' + DIR + 'index.js'); delete require.cache[p]; require(p)
    const info = { show: true, code: 'XM27-8K4Q', date: '2026.12.24', city: '上海', walked: 7, photos: Array.from({ length: 12 }, (_, i) => 'p' + i), tiles: [] }
    const c = fakeComponent(def, { info, reducedMotion: true })
    c.keepCard()
    assert.equal(c.data.stage, 'done'); assert.equal(c.data.navTop, 48); assert.equal(c.data.ev.year, '2027'); assert.equal(c.data.lot.cols, 4)
    // 业主 12-14:两个结局各自的最后一页 —— 跟未来之灵 2027 · 一盏灯;跟过去之灵 2026 · 一页
    assert.equal(c.data.ev.badge.glyph, '灯'); assert.equal(c.data.ev.head, '圣诞快乐，新年快乐！')
    const past = XE.view(Object.assign({}, info, { endingKey: 'past' }))
    assert.equal(past.year, '2026'); assert.equal(past.badge.glyph, '页'); assert.equal(past.badge.name, '2026 年的一页'); assert.match(past.kick, /LOOKING BACK/); assert.notEqual(past.head, c.data.ev.head)
    assert.equal(c.data.cards.length, 1)
    assert.match(c.data.xe.logoLight, /xmas-end\/logo-light\.png$/)
    const dark = c.data.xe.logoDark
    c.onLogoError(); assert.equal(c.data.xe.logoDark, dark + '?r=1'); assert.equal(c._logoOk, false)
    c.onLogoError(); assert.equal(c.data.xe.logoDark, dark + '?r=1', '只重试一次')
    c.onLogoLoad(); assert.equal(c._logoOk, true)
    c.openLottery(); assert.equal(c.data.lotShow, true); assert.equal(c.data.lotOut, false)
    // 画布:记下画了什么(白底 + 字标 + 标题 + 码 + 方阵 + 读数),不画卡外的三步和按钮
    const texts = [], fills = [], draws = []
    const ctx = new Proxy({}, { get(t, k) { if (k === 'fillText') return (s) => texts.push(s); if (k === 'fillRect') return (...a) => fills.push(a); if (k === 'measureText') return () => ({ width: 10 }); if (k === 'drawImage') return (...a) => draws.push(a); return t[k] || (() => {}) }, set(t, k, v) { t[k] = v; return true } })
    const canvas = { getContext: () => ctx, createImage() { const im = { width: 100, height: 100 }; Object.defineProperty(im, 'src', { set() { setTimeout(() => im.onload(), 0) } }); return im } }
    c.createSelectorQuery = () => ({ select: () => ({ fields: () => ({ exec: (cb) => cb([{ node: canvas }]) }) }) })
    // 集成 2026-12-14:白卡画布挪到 playkit 分包,收尾页点了才 require.async;node 里没有 require.async,直接接上同一个模块
    assert.match(fs.readFileSync(path.join(__dirname, '../../pages/play/components/xmas-finale/index.js'), 'utf8'), /require\.async\('\.\.\/\.\.\/\.\.\/playkit\/utils\/xmas-lot-image\.js'\)/)
    const LI = require('../../pages/playkit/utils/xmas-lot-image.js')
    c._lotImage = () => LI.lotImage(c, XE)
    c.saveLottery()
    await new Promise((r) => setTimeout(r, 20))
    assert.deepEqual(saved, ['/tmp/lot.jpg'])
    assert.equal(canvas.width, 1080)
    assert.ok(canvas.height > 1080 && canvas.height < 1440, '白卡比例(原型 354 × ~419)')
    assert.ok(texts.join('').includes('圣诞照片卡')); assert.ok(texts.join('').includes('XM27-8K4Q'.split('').join('')))
    assert.ok(texts.includes('上海 · 圣诞颂歌 · 2026.12.24')); assert.ok(texts.includes('7 棵树 · 12 张'))
    assert.ok(!texts.some((t) => /小红书|私信|分享|联系客服|保存/.test(t)), '卡外的三步不进图')
    assert.ok(draws.some((d) => Math.round(d[3]) === Math.round(64 * 1080 / 354)), '保存的白卡画上了 64px 宽的深色字标')
    c.closeLottery(); assert.equal(c.data.lotShow, false, '减少动态效果:直接卸载')
    c.data.reducedMotion = false; c.openLottery(); c.closeLottery(); assert.equal(c.data.lotOut, true, '先让标准底部卡收回'); c._clear()
  } finally { delete global.Component; delete global.wx; delete global.getApp }
})

test('harness:MODE=xmas 拍 xm-finale / xm-pop(与原型屏 id 同名),默认 9 / 16 / 30 张;组件经 selectComponent(#xmasFinale) 驱动', () => {
  const H = require('../../scripts/_shot_states.js')
  assert.deepEqual(H.plan({ MODE: 'xmas' }), ['xm-finale', 'xm-pop', 'xm-finale-16', 'xm-pop-16', 'xm-finale-30', 'xm-pop-30'])
  assert.deepEqual(H.plan({ MODE: 'xmas', STATES: 'xm-pop', XMAS_PHOTOS: '9' }), ['xm-pop'])
  assert.throws(() => H.plan({ MODE: 'xmas', STATES: 'xm-done' }), /unknown xmas state/)
  assert.throws(() => H.plan({ MODE: 'xmas', XMAS_PHOTOS: 'x' }), /XMAS_PHOTOS/)
  const fx = H.xmasFixture(30)
  assert.equal(fx.photos.length, 30); assert.equal(new Set(fx.photos).size, 30); assert.equal(fx.code, 'XM27-8K4Q'); assert.equal(fx.walked, 7)
  assert.ok(fx.photos.every((u) => /^https:\/\/chengyin-oss\.oss-cn-shanghai\.aliyuncs\.com\/upload\/xfer-20261207\/xmas\/img\//.test(u)), '照片是 OSS 上的公开图片,不打业务接口')
  assert.ok(H.xmasFixture(2, 'http://127.0.0.1:8765/').photos.every((u) => u.startsWith('http://127.0.0.1:8765/')))
  assert.equal(XE.grid(fx.photos).cols, 5)
  const src = read('scripts/_shot_states.js')
  assert.match(src, /globalData\.xmasEndBase = b/)
  assert.match(src, /p\.selectComponent\('#xmasFinale'\)/); assert.match(src, /c\.keepCard\(\)/); assert.match(src, /c\.openLottery\(\)/)
  assert.doesNotMatch(src, /page\.\$\('xmas-finale'\)/, 'glass-easel 下标签选择器找不到自定义组件')
  assert.match(fs.readFileSync(path.join(XCX, 'pages/play/index.wxml'), 'utf8'), /<xmas-finale wx:if="\{\{showFinish && xmasFinale\.show\}\}"[^>]* id="xmasFinale" \/>/)
})
