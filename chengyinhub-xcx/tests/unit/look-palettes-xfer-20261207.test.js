'use strict'
/* xfer-20261207 外观移植(LOOKS 车道):原型的配色(业主决定 1)、第 5 种外观圣诞(决定 4)、弹层材质(不描边)。
 * 配色唯一来源 = scripts/gen-look-palettes.js;这里钉住:生成物是最新的、对比度达标、各份镜像一致、圣诞与后端同口径。 */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.resolve(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')
const gen = require('../../scripts/gen-look-palettes.js')
const lc = require('../../pages/play/utils/look-colors.js')
const look = require('../../pages/play/utils/theme-look.js')
const lookFx = require('../../pages/play/utils/look-fx.js')
const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '')

test('生成物是最新的:look-tokens ×2 / look-colors / 权益卡预览 / 玩家页 atmosphere / 编辑器预览与色板', () => {
  const stale = gen.plan().filter((x) => x.want !== x.have).map((x) => x.file)
  assert.deepEqual(stale, [], '运行 node scripts/gen-look-palettes.js')
  assert.equal(read('pages/publish/fabu/look-tokens.wxss'), require('../../scripts/gen-shared-copies.js').expectedCopy('pages/publish/fabu/look-tokens.wxss', 'pages/play/look-tokens.wxss'))
})

test('自动对比度(原型 ink.js 改成生成时算):正文 / 弱字 / 次字对底、卡片、弹窗 >= 4.5:1,主色对底 >= 3:1', () => {
  for (const p of gen.all()) {
    const tag = p.style + ' × ' + p.key
    for (const t of ['ink', 'mute', 'dim']) for (const g of ['bg', 'card', 'pop']) {
      assert.ok(gen.contrast(p[t], p[g]) >= 4.5, `${tag} ${t} ${p[t]} on ${g} ${p[g]} = ${gen.contrast(p[t], p[g]).toFixed(2)}`)
    }
    assert.ok(gen.contrast(p.a, p.bg) >= 3, tag + ' a')
    assert.ok(gen.contrast(p.b, p.bg) >= 3, tag + ' b')
    assert.ok(gen.contrast(p.onA, p.a) >= 4.5, tag + ' on-a')
  }
})

test('配色就是原型:纸本 5 种真纸、城市 = 时段、末世 = 天气;名字随风格变', () => {
  assert.deepEqual(look.PALETTE_LABELS.PAPER, { DEFAULT: '乌金笺', BLUE: '牛皮纸', RED: '红格信笺', YELLOW: '旧纸', WHITE: '宣纸' })
  assert.deepEqual(look.PALETTE_LABELS.CYBER, { DEFAULT: '夜晚', BLUE: '阴天', RED: '黎明', YELLOW: '黄昏', WHITE: '白天' })
  assert.deepEqual(look.PALETTE_LABELS.SURVIVAL, { DEFAULT: '雷暴', BLUE: '雪', RED: '雨', YELLOW: '晴', WHITE: '雾' })
  assert.deepEqual(look.PALETTE_LABELS, gen.LABELS)
  assert.equal(look.paletteLabel('PAPER', 'RED'), '红格信笺')
  // 原型 palettes.css 的几个关键值(纸本 / 城市是整套换掉的)
  assert.deepEqual(lc.colorsFor({ style: 'PAPER', palette: 'BLUE' }).bg, '#B08C62', '牛皮纸')
  assert.deepEqual(lc.colorsFor({ style: 'PAPER', palette: 'DEFAULT' }), { a: '#D9A93F', ink: '#EEE6D2', bg: '#1C1A18' }, '乌金笺')
  assert.deepEqual(lc.colorsFor({ style: 'CYBER', palette: 'WHITE' }).bg, '#1A2230', '城市白天仍是深底(原型)')
  // 镜像:look-colors 与 topic 权益卡预览同一张表
  const topic = require('../../pages/topic/utils/look-preview.js')
  if (topic.LOOK_COLORS) assert.deepEqual(topic.LOOK_COLORS, lc.LOOK_COLORS)
  assert.match(read('pages/topic/utils/look-preview.js'), /PAPER: \{ DEFAULT: \{ a: '#D9A93F', ink: '#EEE6D2', bg: '#1C1A18' \}/)
})

test('浅底由底色亮度算:look-colors.isLight 与画布 look-fx.LIGHT、生成器三方一致', () => {
  for (const p of gen.all()) {
    assert.equal(lc.isLight({ style: p.style, palette: p.key }), p.light, p.style + p.key)
    assert.equal(lookFx.isLight({ style: p.style, palette: p.key }), p.light, 'look-fx ' + p.style + p.key)
  }
  const tokens = read('pages/play/look-tokens.wxss')
  for (const p of gen.all().filter((x) => x.light)) assert.ok(tokens.includes(`.play.look--${p.style.toLowerCase()}.look-palette--${p.key.toLowerCase()}`), '浅底冷却条 ' + p.style + p.key)
})

test('第 5 种外观圣诞 = 星尘 + XMAS:前后端同口径;别的风格丢掉 XMAS', () => {
  assert.equal(look.normalizeLook({ style: 'STARDUST', palette: 'xmas' }).palette, 'XMAS')
  assert.equal(look.normalizeLook({ style: 'PAPER', palette: 'XMAS' }).palette, undefined)
  assert.equal(look.isXmas({ style: 'STARDUST', palette: 'XMAS' }), true)
  assert.match(look.lookClass({ style: 'STARDUST', palette: 'XMAS' }), /look-palette--xmas/)
  assert.deepEqual(look.PALETTES.map((p) => p[0]), ['DEFAULT', 'BLUE', 'RED', 'YELLOW', 'WHITE'], '章节配色仍是五档')
  for (const f of ['pages/publish/utils/publish/theme-look.js', 'pages/publishkit/utils/publish/theme-look.js']) assert.equal(read(f), require('../../scripts/gen-shared-copies.js').expectedCopy(f, 'pages/play/utils/theme-look.js'), f)
  const java = read('../chengyinhub-system/src/main/java/com/chengyinhub/business/util/ThemeLook.java')
  assert.match(java, /PALETTES = set\("DEFAULT", "BLUE", "RED", "YELLOW", "WHITE", "XMAS"\)/)
  assert.match(java, /XMAS\.equals\(pal\) && !"STARDUST"\.equals\(style\)/)
  assert.match(java, /"climate", set\("CLEAR", "RAIN", "STORM", "SAND", "SNOW", "FOG"\)/)
  assert.deepEqual(look.styleOf('SURVIVAL').params[0].options.map((o) => o[0]), ['CLEAR', 'RAIN', 'STORM', 'SAND', 'SNOW', 'FOG'])
  // 主题配色 XMAS 铺到各章:章节 atmosphere 不能把它退回黑(否则 .look--stardust .atmosphere--default 盖掉圣诞色)
  assert.equal(require('../../utils/chapter-atmosphere.js').atmosphereClass('XMAS'), 'atmosphere--xmas')
  assert.ok(!require('../../utils/chapter-atmosphere.js').PRESETS.some((p) => p.value === 'XMAS'), '章节编辑器不出圣诞档')
  // 圣诞配色:藏青 / 雪白 / 暖金(原型 palettes.css [data-pal=xmas])
  assert.deepEqual(lc.colorsFor({ style: 'STARDUST', palette: 'XMAS' }), { a: '#F2E6CF', ink: '#F4F6FC', bg: '#1A2550' })
  const tokens = read('pages/play/look-tokens.wxss')
  assert.match(tokens, /\.look--stardust\.look-palette--xmas, \.look--stardust \.atmosphere--xmas \{ --lk-bg:#1A2550;/)
  // 毛衣针脚纹理:内联 SVG,不进包图片
  const wxss = read('pages/play/index.wxss')
  assert.match(wxss, /\.look--stardust\.look-palette--xmas \{ --lk-tex: [^}]*url\("data:image\/svg\+xml,/)
})

test('圣诞的雪 / 末世雪雾:安静稀疏、只在字后面;降低动态不跑画布循环', () => {
  const s = lookFx.create({ style: 'STARDUST', palette: 'XMAS', params: {} }, 375, 800)
  assert.equal(s.kind, 'xmas')
  assert.equal(s.S.length, 26, '原型:26 片')
  assert.ok(lookFx.CLIMATE.SNOW && lookFx.CLIMATE.FOG)
  const play = read('pages/play/index.js')
  assert.match(play, /if \(this\.data\.reducedMotion\) return;\s+\/\/ 降低动态:静止的星点即可,不跑 rAF/)
  assert.equal(read('pages/publishkit/utils/publish/look-fx.js'), read('pages/play/utils/look-fx.js'))
})

// audit AU-X9:外观名按原型 core.js:28 叫「城市」,星尘蓝档叫「松绿」
test('编辑器:圣诞不给作者选(parity-20261207 业主:只属于圣诞寻树);已是圣诞的主题显示第 5 块(没有配色行);末世选配色天气跟着换', () => {
  const page = { data: { formData: { look: '', chapters: [{}] } }, setData(patch) { for (const k of Object.keys(patch)) { const ks = k.split('.'); let o = this.data; while (ks.length > 1) o = o[ks.shift()]; o[ks[0]] = patch[k] } } }
  Object.assign(page, require('../../pages/publish/fabu/theme-look-editor.js').methods)
  page._refreshLookView()
  assert.deepEqual(page.data.lookView.styles.map((s) => s.label), ['星尘', '纸本', '末世', '城市'])
  const tap = (m, value) => page[m]({ currentTarget: { dataset: { value } } })
  tap('onLookStyle', 'XMAS')
  assert.notEqual(JSON.parse(page.data.formData.look || '{}').palette, 'XMAS', '作者点不到圣诞')
  page.data.formData.look = JSON.stringify({ style: 'STARDUST', palette: 'XMAS' }); page._refreshLookView()
  assert.deepEqual(page.data.lookView.styles.map((s) => s.label), ['星尘', '纸本', '末世', '城市', '圣诞'])
  assert.equal(page.data.lookView.palettes.length, 0, '圣诞没有配色行')
  assert.equal(page.data.lookView.hasPalettes, false)
  assert.ok(page.data.lookView.styles.find((s) => s.value === 'XMAS').on)
  tap('onLookStyle', 'SURVIVAL')
  assert.equal(JSON.parse(page.data.formData.look).palette, 'DEFAULT', '离开圣诞配色回黑')
  tap('onLookPalette', 'BLUE')
  assert.equal(JSON.parse(page.data.formData.look).params.climate, 'SNOW', '末世 · 雪')
  assert.equal(page.data.lookView.palettes.find((p) => p.on).label, '雪')
  // theme-settings-1208:WXML 里 arr.length 在视图层取不到(DevTools 实测),子类行的有无改读 JS 算好的 hasPalettes
  assert.equal(page.data.lookView.hasPalettes, true, '离开圣诞后子类行回来')
  assert.match(read('pages/publish/fabu/look-sheet.wxml'), /class="chapter-atmosphere look-palettes" wx:if="\{\{lookView\.hasPalettes\}\}"/)
})

test('弹层不描边(业主):每种外观一种材质 —— 玻璃色散 / 毛边纸 / 天气玻璃 / 交通卡色条', () => {
  const t = strip(read('pages/play/look-tokens.wxss'))
  const body = (sel) => { const i = t.indexOf(sel + ' {'); assert.ok(i >= 0, sel); return t.slice(i, t.indexOf('}', i)) }
  assert.doesNotMatch(body('.lk-pop'), /border:/)
  assert.doesNotMatch(body('.lk-card'), /border:/)
  assert.doesNotMatch(t, /\.lk-pop[^{]*\{[^}]*border(-color)?:\s*[^;]*solid/)
  assert.match(body('.look--stardust .lk-pop'), /rgba\(0,214,255,\.4\)/, '星尘:色散边')
  assert.match(body('.look--paper .lk-pop'), /mask-image: var\(--lk-deckle\)/, '纸本:毛边')
  assert.match(body('.look--survival .lk-pop'), /backdrop-filter: blur/, '末世:磨砂天气玻璃(不再是锈)')
  assert.doesNotMatch(t, /lk-rust/)
  assert.match(body('.look--cyber .lk-pop'), /inset 14rpx 0 0 var\(--lk-a\)/, '城市:前缘色条')
  assert.doesNotMatch(t, /@keyframes|transition:\s*all/)
})

test('纸本五种纸纹全是 CSS / 内联 SVG;红格信笺按行高画朱线', () => {
  const wxss = read('pages/play/index.wxss')
  for (const k of ['blue', 'red', 'yellow', 'white']) assert.match(wxss, new RegExp('\\.look--paper\\.look-palette--' + k + ' \\{ --lk-tex: '), k)
  assert.match(wxss, /\.look--paper \{ --lk-tex: radial-gradient\([^;]*url\("data:image\/svg\+xml,/, '默认乌金笺')
  assert.match(wxss, /\.look--paper\.look-palette--red \.chfull__para\.cy-story-hand \{ background-image: repeating-linear-gradient\(180deg, transparent 0, transparent calc\(1\.95em - 2rpx\)/)
  assert.doesNotMatch(wxss, /look-paper--kraft \.look-tex/, '纸张参数不再给纸染色(纸由配色决定)')
})
