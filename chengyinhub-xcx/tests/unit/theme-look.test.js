// 主题画面风格：目录两份副本一致、与后端 ThemeLook.java 同口径、读写回落、风格层与转场齐全。
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.join(__dirname, '../..')
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8')
const look = require('../../pages/play/utils/theme-look.js')
const fx = require('../../pages/play/utils/look-fx.js')

test('publish 分包里的 theme-look.js 由 play 那份生成,和仓库里的一样', () => {
  assert.equal(read('pages/publish/utils/publish/theme-look.js'), require('../../scripts/gen-shared-copies.js').expectedCopy('pages/publish/utils/publish/theme-look.js', 'pages/play/utils/theme-look.js'))
})

test('取值域与后端 ThemeLook.java 一致(风格 / 参数 / 转场 / 字体)', () => {
  const java = read('../chengyinhub-system/src/main/java/com/chengyinhub/business/util/ThemeLook.java')
  for (const s of look.STYLES) {
    const block = java.slice(java.indexOf('s.put("' + s.value + '"'), java.indexOf(')));', java.indexOf('s.put("' + s.value + '"')) + 4)
    assert.ok(block.length > 0, s.value)
    for (const p of s.params) {
      const m = block.match(new RegExp('"' + p.key + '", set\\(([^)]*)\\)'))
      assert.ok(m, s.value + '.' + p.key)
      assert.deepEqual(m[1].match(/"([A-Z_]+)"/g).map(v => v.slice(1, -1)).sort(), p.options.map(o => o[0]).sort())
    }
  }
  const setOf = name => java.match(new RegExp(name + ' = set\\(([^;]*)\\);'))[1].match(/"([A-Z_]+)"/g).map(v => v.slice(1, -1)).sort()
  assert.deepEqual(setOf('TRANSITIONS'), look.TRANSITIONS.map(t => t[0]).sort())
  assert.deepEqual(setOf('STORY_FONTS'), look.STORY_FONTS.map(t => t[0]).sort())
})

test('至少 10 种转场(不含跟随风格),每种风格的默认转场都在目录里', () => {
  assert.ok(look.TRANSITIONS.filter(t => t[0] !== 'AUTO').length >= 10)
  for (const s of look.STYLES) assert.ok(look.TRANSITIONS.some(t => t[0] === s.transition), s.value)
})

test('未配置 / 读不懂 → 默认星尘 + 跟随风格(渐隐) + 手写,老主题外观不变', () => {
  const def = look.normalizeLook(null)
  assert.equal(def.style, 'STARDUST')
  assert.equal(def.transition, 'AUTO')
  assert.equal(def.storyFont, 'HAND')
  assert.equal(look.resolveTransition(null), 'FADE')   // 2026-12-10 业主「星空渐隐渐现」:星尘默认转场由光圈改为渐隐(look-transition fade 档)
  assert.deepEqual(look.normalizeLook('{bad'), def)
  assert.deepEqual(look.normalizeLook({ style: 'SUN', transition: 'BOOM', storyFont: 'COMIC' }), def)
  assert.equal(look.serializeLook(null), ''); assert.equal(look.serializeLook('{bad'), '')   // audit AU-X3:明确选了星尘也存(否则玩家页当老主题);没选过风格仍存空串
})

test('参数只认本风格的键,错值回落该参数默认;换风格不串参数', () => {
  const n = look.normalizeLook({ style: 'cyber', params: { neon: 'cyan_pink', current: 'NOPE', climate: 'STORM' }, transition: 'warp', storyFont: 'kai' })
  assert.deepEqual(n, { style: 'CYBER', params: { neon: 'CYAN_PINK', current: 'MID', glitch: 'TRANSITION' }, transition: 'WARP', storyFont: 'KAI' })
  assert.equal(look.resolveTransition(n), 'WARP')
  assert.equal(look.resolveTransition({ style: 'SURVIVAL' }), 'FADE')   // 2026-12-10 业主「天气渐隐渐现」:末世默认转场由风刮改为渐隐
  assert.equal(look.lookClass(n), 'look--cyber look-neon--cyan_pink look-current--mid look-glitch--transition story-font--kai')
})

test('每种风格的风格层都能连续画帧(假 canvas),末世返回风速', () => {
  const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : /^create(Radial|Linear)Gradient$/.test(k) ? () => ({ addColorStop() {} }) : () => {}), set: (t, k, v) => { t[k] = v; return true } })
  for (const s of look.STYLES) for (const p of s.params) for (const o of p.options) {
    const n = look.normalizeLook({ style: s.value, params: { [p.key]: o[0] } })
    const state = fx.create(n, 390, 844)
    let w = 0
    for (let t = 0; t < 120; t++) w = fx.draw(state, ctx, 390, 844, 1000 + t * 250)
    assert.equal(typeof w, 'number')
    const m = fx.dustMod(n)
    assert.ok(m.n >= 0 && m.speed > 0, s.value)
  }
  assert.equal(fx.dustMod(look.normalizeLook({ style: 'SURVIVAL' })).n, 0)
})

test('转场组件:除跟随风格外每一种都有进出两段动画', () => {
  const wxss = read('pages/play/components/look-transition/index.wxss')
  for (const [kind] of look.TRANSITIONS) {
    if (kind === 'AUTO') continue
    const k = kind.toLowerCase()
    assert.ok(wxss.includes('.lt--' + k + '.is-in'), k + ' 缺盖上动画')
    assert.ok(wxss.includes('.lt--' + k + '.is-out'), k + ' 缺揭开动画')
  }
})

test('玩家页:根节点挂风格类、转场层已注册、两张远景画布后都有纹理层', () => {
  const wxml = read('pages/play/index.wxml')
  assert.match(wxml, /<view class="play \{\{lookClass\}\}/)
  assert.match(wxml, /<cy-look-transition id="lookTx" kind="\{\{lookTransition\}\}"/)
  assert.ok(!/id="st(Back|Front)"/.test(wxml), '1.06 业主真机:阅读面不再挂 2d 画布(iOS 同层画布吃滚动)');
  assert.equal((wxml.match(/<view class="look-tex(?: \{\{wfxKind === 'xmas' \? 'pw-tilt' : ''\}\}" data-tx="-3" style="\{\{worldFit \? 'display:none' : ''\}\})?"><\/view>/g) || []).length, 2)
  assert.ok(JSON.parse(read('pages/play/index.json')).usingComponents['cy-look-transition'])
  const js = read('pages/play/index.js')
  assert.match(js, /that\._applyLook\(d\.look, d\.diceRun\)/)
  assert.match(js, /this\._withLookTransition\(\(\) => this\.startGame\(node\)\)/)
})

test('发布页:保存上送 look,回读核对画面风格', () => {
  const js = read('pages/publish/fabu/index.js')
  assert.match(js, /look: this\._lookPayload\(\)/)
  assert.match(js, /'formData\.look': detail\.look \|\| ''/)
  assert.match(read('pages/publish/utils/publish/server-draft.js'), /云端保存的画面风格与本机不一致/)
})

test('发布页预览用的风格层是玩家页的逐字副本(作者看到的就是玩家看到的)', () => {
  assert.equal(read('pages/publishkit/utils/publish/look-fx.js'), read('pages/play/utils/look-fx.js'))
  // L04-029:预览只剩常驻画面,不再放转场,publishkit 的 look-transition 副本已删
  assert.equal(fs.existsSync(path.join(ROOT, 'pages/publishkit/components/look-transition')), false)
})

test('画面风格(2026-10-30 业主,对齐原型 v7):预览常驻;风格 → 参数 → 主题配色 → 字体;转场系统配好', () => {
  // 主题配色 = 章节配色同五档,存进 look.palette;不设 = 各章沿用自己的章节配色
  assert.deepEqual(look.PALETTES.map(p => p[0]), ['DEFAULT', 'BLUE', 'RED', 'YELLOW', 'WHITE'])
  assert.equal(look.normalizeLook({ style: 'PAPER' }).palette, undefined, '老主题没有主题配色')
  assert.equal(look.normalizeLook({ style: 'PAPER', palette: 'yellow' }).palette, 'YELLOW')
  assert.equal(look.normalizeLook({ style: 'PAPER', palette: 'GREEN' }).palette, undefined)
  assert.match(look.lookClass({ style: 'PAPER', palette: 'YELLOW' }), /look-palette--yellow/)
  assert.ok(look.STORY_FONTS.some(f => f[0] === 'BOLD'), '新增粗斜字体')
  const java = read('../chengyinhub-system/src/main/java/com/chengyinhub/business/util/ThemeLook.java')
  assert.match(java, /STORY_FONTS = set\("HAND", "SONG", "KAI", "HEI", "BOLD"\)/)
  assert.match(java, /PALETTES = set\("DEFAULT", "BLUE", "RED", "YELLOW", "WHITE", "XMAS"\)/) // xfer-20261207:+ 圣诞(只配星尘)

  const sheet = read('pages/publish/fabu/look-sheet.wxml')
  assert.match(sheet, /<cy-look-preview class="look-pin" embedded="\{\{true\}\}" show="\{\{lookSheetShow\}\}" look="\{\{lookView\.look\}\}" sky="\{\{lookView\.sky\}\}" bind:pop="onLookPopTry" \/>/, '预览常驻、钉在顶部')
  const at = (k) => sheet.indexOf(k)
  // proto-1208 theme:预览 → 一键预设 → 风格 → 主题配色 → 高级(参数 / 字体等分组进了高级)
  assert.ok(at('cy-look-preview') < at('onLookPreset') && at('onLookPreset') < at('onLookStyle') && at('onLookStyle') < at('onLookPalette') && at('onLookPalette') < at('onLookAdvanced') && at('onLookAdvanced') < at('onLookPick'), '预览 → 预设 → 风格 → 主题配色 → 高级')
  // theme-settings-1208:行名按外观(原型 .cp__palh:配色 / 纸 / 天气 / 时段),不再一律「主题配色」
  assert.match(sheet, /<text>\{\{lookView\.palHead\}\}<\/text>/)
  for (const gone of ['onLookTransition', 'lookPreview.show']) assert.ok(!sheet.includes(gone), '作者面板不再有 ' + gone)
  assert.match(read('pages/publish/fabu/index.wxml'), /class="chapter-atmosphere" wx:if="\{\{formData\.productType === 1 && lookView\.hasPalettes\}\}"/, '每章可以单设配色(业主 12-27 写故事定稿);没有配色可选的外观不出这一行')

  const page = { data: { formData: { look: '', chapters: [{ atmospherePreset: 'BLUE' }] } }, setData(patch) { for (const k of Object.keys(patch)) { const ks = k.split('.'); let o = this.data; while (ks.length > 1) o = o[ks.shift()]; o[ks[0]] = patch[k] } } }
  Object.assign(page, require('../../pages/publish/fabu/theme-look-editor.js').methods)
  page._refreshLookView()
  assert.equal(page.data.lookView.palettes.find(p => p.on).value, 'BLUE', '没设主题配色:预览先按第一章的配色')
  assert.equal(page.data.formData.look, '', '只是打开不写')
  const tap = (m, dataset) => page[m]({ currentTarget: { dataset } })
  tap('onLookStyle', { value: 'PAPER' })
  tap('onLookParam', { key: 'paper', value: 'XUAN' })
  tap('onLookPalette', { value: 'YELLOW' })
  tap('onLookFont', { value: 'BOLD' })
  assert.deepEqual(JSON.parse(page.data.formData.look), { style: 'PAPER', params: { paper: 'XUAN', grain: 'MEDIUM', stamp: 'VERIFIED' }, transition: 'AUTO', storyFont: 'BOLD', palette: 'YELLOW' })
  assert.equal(page.data.lookView.summary, '纸本 · 旧纸 · 粗斜', 'xfer-20261207:纸本的黄 = 旧纸')
  tap('onLookStyle', { value: 'CYBER' })
  const n = JSON.parse(page.data.formData.look)
  assert.equal(n.palette, 'YELLOW', '换风格:主题配色保留'); assert.equal(n.storyFont, 'BOLD', '换风格:字体保留'); assert.equal(n.params.neon, 'YELLOW_CYAN', '换风格:参数回新风格默认')

  // 玩家页:主题配色设了就统一各章配色;底色表按风格映射,参数不再改底色
  const play = read('pages/play/index.js')
  assert.equal((play.match(/atmosphereClass\(this\._themePalette\(/g) || []).length, 3)
  const wxss = read('pages/play/index.wxss')
  assert.match(wxss, /\.look--paper \.atmosphere--yellow\{ --atmo-bg:#E4D0A6;/, '纸本 × 黄 = 旧纸(xfer-20261207 原型 palettes.css)')
  assert.ok(!/look-climate--\w+ \{ --look-bg/.test(wxss) && !/look-paper--(xuan|card) \{ --look-bg/.test(wxss), '参数不改底色')
  assert.match(wxss, /\.story-font--bold \.cy-story-hand \{[^}]*font-weight: 900; font-style: italic;/)

  assert.match(read('pages/publishkit/components/look-preview/index.wxml'), /<view class="lp lp--embedded">/)
  assert.ok(!/lookPreview/.test(read('pages/publish/fabu/index.js')), '返回键不再处理已删的弹出预览')
})

test('星尘与末世优化(2026-10-30 业主):字处在环境里、浅底深色粒子、末世四种天气 + 每章时间段', () => {
  const surv = look.STYLES.find(s => s.value === 'SURVIVAL')
  assert.deepEqual(surv.params[0].options.map(o => o[0]), ['CLEAR', 'RAIN', 'STORM', 'SAND', 'SNOW', 'FOG'], '天气:晴 / 雨 / 雷暴 / 沙尘暴 + 雪 / 雾(xfer-20261207)')
  assert.deepEqual(Object.keys(fx.CLIMATE), ['CLEAR', 'RAIN', 'STORM', 'SAND', 'SNOW', 'FOG'])
  assert.ok(fx.CLIMATE.STORM.every(p => p.bolt), '雷暴每一段都会打闪')
  // 每章时间段:只在末世里,按章节顺序,尾部空的不存
  assert.deepEqual(look.normalizeLook({ style: 'SURVIVAL', times: ['dawn', '', 'dusk', ''] }).times, ['DAWN', '', 'DUSK'])
  assert.deepEqual(look.normalizeLook({ style: 'PAPER', times: ['DAWN'] }).times, ['DAWN'])   // proto-1208 theme:每章时段放开到所有风格
  assert.match(read('../chengyinhub-system/src/main/java/com/chengyinhub/business/util/ThemeLook.java'), /TIMES = set\("DAWN", "NOON", "DUSK", "NIGHT"\)/)

  // 白底:粒子画深色;星尘不跟场景的风
  // 漂浮的东西只在星尘里:其它风格不撒浮尘;星尘背景干净(不叠场景光),整片银河自己画;老主题(没配风格)浮尘照旧
  for (const st of ['PAPER', 'SURVIVAL', 'CYBER']) assert.equal(fx.dustMod({ style: st, params: {} }).n, 0, st + ' 不撒浮尘')
  assert.equal(fx.dustMod({ style: 'STARDUST', params: {} }).clean, true)
  assert.deepEqual(fx.dustMod({ style: 'STARDUST', params: {}, legacy: true }), { n: 1, speed: 1, col: null }, '老主题外观不变')
  assert.equal(fx.create({ style: 'STARDUST', params: {}, legacy: true }, 390, 844).kind, 'none')
  assert.match(read('pages/play/utils/play-look.js'), /raw \? \{\} : \{ legacy: true \}/)
  assert.ok(!/_paintSceneLight/.test(read('pages/play/index.js')), '2026-11-21:阅读面不再叠场景光(光晕 / 斜光束 / 散景)')
  const ctx = new Proxy({}, { get: (t, k) => (/^create(Radial|Linear)Gradient$/.test(k) ? () => ({ addColorStop() {} }) : () => {}), set: () => true })
  const storm = fx.create({ style: 'SURVIVAL', params: { climate: 'STORM', volatility: 'VIOLENT', edge: 'HP' }, palette: 'WHITE' }, 390, 844)
  assert.equal(storm.light, true)
  let now = 1e6
  for (let i = 0; i < 1500; i++) { now += 16; fx.draw(storm, ctx, 390, 844, now); fx.drawFront(storm, ctx, 390, 844, now) }
  assert.ok(storm.flashAt > 0, '雷暴打过闪,页面据此把字照亮')
  assert.ok(storm.G.some(d => d.born), '字前面有玻璃上的水珠')
  const dust = fx.create({ style: 'STARDUST', params: { density: 'NORMAL', drift: 'SLOW', tone: 'WHITE' } }, 390, 844)
  assert.equal(dust.kind, 'stardust')
  assert.ok(dust.back.length > dust.front.length && dust.front.length > 0, '字后几颗、字前几颗')
  assert.ok(dust.back.concat(dust.front).every(q => q.shape === 0 || q.shape === 1), '只有方块和三角')
  assert.ok(dust.back.concat(dust.front).every(q => q.s <= 4.4), '都很小')
  assert.ok(new Set(dust.back.map(q => q.c)).size >= 3, '颜色多样')
  const dense = fx.create({ style: 'STARDUST', params: { density: 'DENSE' } }, 390, 844)
  assert.ok(dense.back.length > dust.back.length, '浮尘参数决定数量')
  const y0 = dust.back[0].y; fx.draw(dust, ctx, 390, 844, now); fx.drawFront(dust, ctx, 390, 844, now)
  assert.notEqual(dust.back[0].y, y0, '慢慢漂')
  assert.equal(read('pages/publishkit/utils/publish/look-fx.js'), read('pages/play/utils/look-fx.js'), '发布页预览用同一份')

  // 玩家页接线:字前面那张画 drawFront、打闪照亮字、章节类带时间段
  const js = read('pages/play/index.js'), wxml = read('pages/play/index.wxml'), wxss = read('pages/play/index.wxss')
  assert.ok(!/paint\('stFront'/.test(js), '1.06 业主真机:阅读面前景画布去掉(iOS 同层画布吃滚动)')
  assert.equal((js.match(/\+ this\._chapterTime\(/g) || []).length, 3)
  assert.equal((wxml.match(/\{\{lookLit \? 'is-lit' : ''\}\}/g) || []).length, 2)
  assert.match(wxss, /\.look--cyber \.look-time--dusk \.look-tint, \.look--cyber \.fx-story\.look-time--dusk\{ background-image:/)   // proto-1208 theme:天光画在 .look-tint 层,任何风格都有
  assert.ok(!/look-climate--(winter|heat|bunker)/.test(wxss), '旧气候的样式已清掉')

  // 编辑器:每章时间段(proto-1208 theme:所有风格都有,不再只限末世),再点一次取消
  const page = { data: { formData: { look: '', chapters: [{ name: '早班渡轮' }, { name: '日落之前' }] } }, setData(patch) { for (const k of Object.keys(patch)) { const ks = k.split('.'); let o = this.data; while (ks.length > 1) o = o[ks.shift()]; o[ks[0]] = patch[k] } } }
  Object.assign(page, require('../../pages/publish/fabu/theme-look-editor.js').methods)
  const skyChapters = () => page.data.lookView.groups.find(g => g.key === 'sky').chapters
  page._refreshLookView(); assert.deepEqual(skyChapters().map(t => t.name), ['早班渡轮', '日落之前'], '星尘也有每章时间段')
  page.onLookStyle({ currentTarget: { dataset: { value: 'SURVIVAL' } } })
  assert.deepEqual(skyChapters().map(t => t.name), ['早班渡轮', '日落之前'])
  page.onLookTime({ currentTarget: { dataset: { index: 1, value: 'DUSK' } } })
  assert.deepEqual(JSON.parse(page.data.formData.look).times, ['', 'DUSK'])
  page.onLookTime({ currentTarget: { dataset: { index: 1, value: 'DUSK' } } })
  assert.equal(JSON.parse(page.data.formData.look).times, undefined, '再点一次取消')
  assert.match(read('pages/publish/fabu/look-sheet.wxml'), /bindtap="onLookTime"/)
  assert.match(read('pages/publishkit/components/look-preview/index.wxml'), /id="lpfront"/)
})

test('整流程走查修正(2026-10-30):预览带风格、故事流铺主题底色、浅底状态栏只在故事流里换黑、雷达真的变大', () => {
  // 玩家页预览链(applyPreviewData)在建章节之前落风格(L03-049 起编辑器的未保存草稿预览已删,预览链仍供隔离预览态使用)
  const js = read('pages/play/index.js')
  assert.match(js, /that\._applyLook\(d\.look, d\.diceRun\); const chapter = that\.buildChapter\(d, nodes\);/, '预览链先落风格再建章节')

  // 故事流根节点:章节故事流 chfull 一律铺本路线的章节 / 主题配色(2026-11-21 业主:别每条路线都同一种底);自由探索 fx-story 仍只给选过风格的主题
  const wxml = read('pages/play/index.wxml')
  assert.equal((wxml.match(/\{\{lookOn \? chapter\.atmosphereClass : ''\}\}/g) || []).length, 1, '自由探索 fx-story 一处')
  assert.match(wxml, /<view class="chfull [^"]*\{\{storyTone \|\| chapter\.atmosphereClass\}\}\{\{storyTone \|\| chapter\.atmosphereClass \? ' has-atmo' : ''\}\}\"(?: style="[^"]*")? wx:if="\{\{chapterFull\}\}"/)   // 2026-12-07 parity2:业主「必须和 HTML 原型一模一样」:根节点多了原型 World 背景图 style
  const look = read('pages/play/utils/play-look.js')
  assert.match(look, /lookOn: !look\.legacy/)
  assert.match(read('pages/play/index.wxss'), /\.fx-story\.has-atmo\{ background:var\(--atmo-bg\);/)

  // 浅底状态栏:只在故事流开着时换黑字;封面 / 卡包页仍是深底白字;相册关掉回到故事流的颜色
  // 2026-11-22:浅底判定收到 look-colors.statusBarLight 一处(章节门 / 相册 / 结局都走它),见 play-look-polish-1122.test.js
  assert.match(look, /const light = lookColors\.statusBarLight\(\{/)
  const applyBody = look.slice(look.indexOf('_applyLook(raw, run) {'), look.indexOf('\n    },', look.indexOf('_applyLook(raw, run) {')))
  assert.ok(applyBody.length > 0 && !applyBody.includes('setNavigationBarColor'), '落风格时不直接改状态栏')
  // AUDIT-1122 L01-077:重启粒子不复位状态栏;真正关故事流(不带 keepBar)才复位
  assert.match(js, /_startStoryDust\(\) \{\n    this\._stopStoryDust\(true\);[^\n]*\n    this\._storyStatusBar\(true\);/)
  assert.match(js, /_stopStoryDust\(keepBar\) \{\n    clearInterval\(this\._oddTimer\); if \(!keepBar\) this\._storyStatusBar\(false\);/)
  assert.match(js, /_albumStatusBar\(light\) \{\n[^\n]*\n    this\._syncStatusBar\(\);/)

  // 地图档雷达:本文件在 index.wxss 顶部 @import,选择器要压过后面的 .radar__disc(88rpx);右上角按钮不跟着下移
  const tb = read('pages/play/play-topbar.wxss')
  assert.match(tb, /\.radar__disc\.radar__disc--big\{ position:relative; width:264rpx;/)
  assert.match(tb, /\.chfull\.is-navmap \.fx-story__hd\{ align-items:flex-start; \}/)
  assert.ok(read('pages/play/index.wxss').indexOf('@import "./play-topbar.wxss"') < read('pages/play/index.wxss').indexOf('.radar__disc{'), '顶栏样式先于 .radar__disc 引入,所以必须提高权重')
})

test('故事文字动效(2026-10-30 业主定稿原型 v3):每段滑进来播一次、按风格轮换、作者可在字体下面选一种', () => {
  // 目录:13 种,去掉了翻页 / 盖印 / 逐字;后端同口径
  assert.deepEqual(look.TEXT_FX.map(t => t[0]), ['rise', 'type', 'ink', 'gather', 'glow', 'wipe', 'drop', 'wind', 'signal', 'fog', 'neon', 'scan', 'decode'])
  for (const gone of ['page', 'stamp', 'char']) assert.equal(look.normalizeLook({ style: 'PAPER', textFx: gone }).textFx, undefined, gone + ' 已取消')
  assert.match(read('../chengyinhub-system/src/main/java/com/chengyinhub/business/util/ThemeLook.java'), /TEXT_FX = new HashSet<>\(Arrays\.asList\("rise", "type", "ink", "gather", "glow", "wipe",\s*"drop", "wind", "signal", "fog", "neon", "scan", "decode"\)\)/)
  // 池子:星尘 聚星 / 浮现 / 呼吸光;纸本 打字机 / 墨晕 / 落定;轮换时相邻两段不重复
  assert.deepEqual(look.STYLE_TEXT.STARDUST.pool, ['gather', 'rise', 'glow'])
  assert.deepEqual(look.STYLE_TEXT.PAPER.pool, ['type', 'ink', 'drop'])
  for (const s of look.STYLES) { const seq = [0, 1, 2, 3, 4, 5].map(i => look.textFxFor({ style: s.value }, i)); seq.slice(1).forEach((f, i) => assert.notEqual(f, seq[i], s.value + ' 相邻两段不重复')) }
  assert.equal(look.textFxFor({ style: 'CYBER', textFx: 'ink' }, 3), 'ink', '作者选了一种就全用它')
  assert.equal(look.textFxChars('decode'), true); assert.equal(look.textFxChars('scan'), false)

  // 玩家页:正文段带 fx(逐字类带 chars,标点粘前一字);滑进屏幕(is-in)才播;解码滑进来时才逐拍还原;老主题不带
  const mixin = require('../../pages/play/utils/play-look.js').methods()
  const host = Object.assign({ data: { chapterParas: [] }, setData() {} }, mixin)
  host._look = look.normalizeLook({ style: 'PAPER' })
  const a = host._textFx({ kind: 'image' }, 0), b = host._textFx({ kind: 'text', text: '名单上的字迹已经褪色,' }, 1), c = host._textFx({ kind: 'text', text: '最后一行。' }, 2)
  // proto-1208 READ:原型 revealText / paperWrite 每种外观只有一种显形(纸本 = 笔一个字一个字写),跟随外观时不再在池子里轮换;作者单选的 textFx 不变
  assert.deepEqual(a, {}); assert.equal(b.fx, 'type'); assert.equal(c.fx, 'type', '跟随外观:纸本每段都是笔写')
  host._look = look.normalizeLook({ style: 'PAPER', textFx: 'ink' }); assert.equal(host._textFx({ kind: 'text', text: '作者选的。' }, 0).fx, 'ink', '作者选了一种就全用它')
  host._look = look.normalizeLook({ style: 'SURVIVAL' }); assert.equal(host._textFx({ kind: 'text', text: '玻璃上凝出来的字。' }, 0).fx, 'mist'); assert.equal(host._textFx({ kind: 'text', text: '第二段。' }, 1).chars.length, 3)
  host._look = look.normalizeLook({ style: 'STARDUST' }); assert.equal(host._textFx({ kind: 'text', text: '对焦。' }, 0).fx, 'gather')
  host._look = look.normalizeLook({ style: 'CYBER' }); assert.equal(host._textFx({ kind: 'text', text: '打字。' }, 0).fx, 'type')
  host._look = look.normalizeLook({ style: 'PAPER' })
  assert.equal(b.chars[b.chars.length - 1].ch, '色,', '标点粘在前一个字上')
  host._look = Object.assign(look.normalizeLook(null), { legacy: true })
  assert.deepEqual(host._textFx({ kind: 'text', text: '老主题' }, 0), {}, '没配风格的老主题不加动效')
  const js = read('pages/play/index.js'), wxml = read('pages/play/index.wxml'), wxss = read('pages/play/index.wxss')
  assert.match(js, /\}, item, (?:item\.url \? \{ url: secureOwnMedia\(item\.url\) \} : \{\}, )?this\._textFx\(item, i\)\)\),/)  // 并 #690:配图 / 语音先升 https,再叠文字动效
  assert.match(js, /if \(chapterFull && ln\.fx === 'decode'\) that\._decodeLine\(i\);/)
  assert.match(wxml, /\{\{item\.fx \? 'tfx tfx--' \+ item\.fx : ''\}\}/)
  assert.match(wxml, /class="tfx__c \{\{c\.raw \? 'is-raw' : ''\}\}" style="--i:\{\{c\.i\}\};--r:\{\{c\.r\}\};--dx:\{\{c\.dx\}\}px;--dy:\{\{c\.dy\}\}px;--w:\{\{c\.w\}\}" aria-hidden="true"/)   // motion-story 1/4:--w = 纸本笔在这个字里走多久
  assert.match(wxml, /<text wx:if="\{\{item\.chars\}\}" class="tfx__sr">\{\{item\.text\}\}<\/text>/, '拆成单字后整句仍给读屏')
  for (const fx of ['type', 'ink', 'gather', 'drop', 'wind', 'signal']) assert.match(wxss, new RegExp('\\.tfx--' + fx + '\\.is-in \\.tfx__c\\{'), fx + ' 在 is-in 时显形')
  for (const fx of ['glow', 'wipe', 'fog', 'neon', 'scan']) assert.match(wxss, new RegExp('\\.chfull__para\\.tfx--' + fx + '\\.is-in\\{'), fx)
  const tfxStart = wxss.indexOf('/* ===== 故事文字动效'), tfxNext = wxss.indexOf('/* =====', tfxStart + 10)
  const tfxCss = wxss.slice(tfxStart, tfxNext > 0 ? tfxNext : undefined).replace(/\/\*[\s\S]*?\*\//g, '')   // 2026-12-07 parity2:业主「必须和 HTML 原型一模一样」:后面各车道追加的原型样式不算在故事文字动效这一节里
  assert.ok(!/@keyframes|animation\s*:/.test(tfxCss), '只用过渡,不新增关键帧')
  assert.match(tfxCss, /\.play--reduced-motion \.tfx__c\{ transition:none; opacity:1;/)

  // 编辑器:画面风格面板「字体」下面一行「文字动效」:跟随风格 + 13 种;预览示例正文跟着播
  const sheet = read('pages/publish/fabu/look-sheet.wxml')
  // proto-1208 theme:字体与文字动效进了「高级 · 文字」一组,行由数据驱动(字体在前、文字动效在后)
  assert.match(sheet, /wx:for="\{\{lookView\.groups\}\}"/)
  const page = { data: { formData: { look: '' } }, setData(patch) { for (const k of Object.keys(patch)) { const ks = k.split('.'); let o = this.data; while (ks.length > 1) o = o[ks.shift()]; o[ks[0]] = patch[k] } } }
  Object.assign(page, require('../../pages/publish/fabu/theme-look-editor.js').methods)
  page._refreshLookView()
  const textRows = page.data.lookView.groups.find(g => g.key === 'text').rows
  assert.deepEqual(textRows.map(r => r.label), ['字体', '文字动效'], '在字体下面')
  const textFxs = textRows[1].options
  assert.equal(textFxs.length, 14); assert.equal(textFxs[0].label, '跟随风格'); assert.equal(textFxs[0].on, true)
  page.onLookTextFx({ currentTarget: { dataset: { value: 'decode' } } })
  assert.equal(JSON.parse(page.data.formData.look).textFx, 'decode')
  page.onLookTextFx({ currentTarget: { dataset: { value: '' } } })
  assert.equal(JSON.parse(page.data.formData.look).textFx, undefined, '回到跟随风格 = 不存这一项')   // audit AU-X3:明确选了星尘也存(否则玩家页当老主题)
  assert.match(read('pages/publishkit/components/look-preview/index.wxml'), /class="lp__story tfx tfx--\{\{fx\}\} \{\{fxIn \? 'is-in' : ''\}\}"/)
})

test('发布预览使用本主题章节，选风格面板仍使用示例', () => {
  let config;
  global.Component = value => { config = value; };
  global.Behavior = value => value;   // look-preview 接入全站减少动态 behavior(L04-095)
  const file = '../../pages/publishkit/components/look-preview/index.js';
  delete require.cache[require.resolve(file)]; require(file); delete global.Component; delete global.Behavior;
  const page = { data: {}, properties: {}, _stop() {}, _playText() {}, setData(patch) { Object.assign(this.data, patch); } };
  const own = { kick: '自己的主题', title: '自己的章节', story: '自己的正文', opt: '' };
  const observe = config.observers['show, look, content'];
  observe.call(page, true, null, own); clearTimeout(page._t);
  assert.deepEqual(page.data.sample, own);
  observe.call(page, true, null, null); clearTimeout(page._t);
  assert.equal(page.data.sample.title, '提篮桥的方舟');
});
