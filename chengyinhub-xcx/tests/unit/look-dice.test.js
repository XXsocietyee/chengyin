// 开了掷骰的末世主题:故事页、画布、玩法卡片和掷骰那一层是同一个橙;纸本蓝换成网页的底和强调。没开的一字不变
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')
const ROOT = path.join(__dirname, '../..')
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8')
const LC = require('../../pages/play/utils/look-colors.js')
const gen = require('../../scripts/gen-look-palettes.js')
const { SKINS } = (() => { const t = require('../../pages/playrun/skins/table.js'); return { SKINS: t.TABLE || t.SKINS || t } })()
const PALS = ['default', 'blue', 'red', 'yellow', 'white']

test('五档主色在掷骰层、画布、样式里都是同一个值', () => {
  const css = read('pages/play/look-tokens.wxss')
  PALS.forEach((p) => {
    const acc = SKINS.survival[p].acc.toUpperCase()
    const c = LC.colorsFor({ style: 'SURVIVAL', palette: p.toUpperCase(), dice: true })
    assert.equal(c.a, acc, p)
    const line = css.split('\n').find((l) => l.startsWith('.look-dice') && l.includes('.atmosphere--' + p + ' {'))
    assert.match(line, new RegExp('--lk-a:' + acc + ';'), p)
    assert.match(line, new RegExp('--look-a:' + acc + ';'), p)
    assert.match(line, new RegExp('--gk-hi:' + acc + ';'), p)
    const rgb = [1, 3, 5].map((i) => parseInt(acc.slice(i, i + 2), 16)).join(',')
    assert.ok(line.includes('--lk-a-rgb:' + rgb + ';'), p)
  })
})

test('主色块上的字取对比度高的那个,小字用的那一档对底和卡片都够 4.5:1', () => {
  ['DEFAULT', 'BLUE', 'WHITE'].forEach((k) => {
    const p = gen.dice('SURVIVAL', k), other = p.onA === '#FFFFFF' ? '#0B0B0C' : '#FFFFFF'
    assert.ok(gen.contrast(p.a, p.onA) >= 4.5 && gen.contrast(p.a, p.onA) >= gen.contrast(p.a, other), k)
    ;[p.bg, p.card].forEach((g) => assert.ok(gen.contrast(gen.aText(p), g) >= 4.5, k))
  })
})

test('没开掷骰的主题一字不变', () => {
  assert.deepEqual(LC.colorsFor({ style: 'SURVIVAL', palette: 'DEFAULT' }), { a: '#A99BFF', ink: '#E4E7E9', bg: '#0E1012' })
  assert.equal(LC.colorsFor({ style: 'SURVIVAL', palette: 'BLUE' }).a, '#F2CF63')
  assert.equal(LC.colorsFor({ style: 'SURVIVAL', palette: 'WHITE' }).a, '#185F6D')
  assert.deepEqual(LC.colorsFor({ style: 'PAPER', palette: 'BLUE' }), { a: '#521811', ink: '#2A1E12', bg: '#B08C62' })
  ;['STARDUST', 'PAPER', 'CYBER'].forEach((style) => PALS.forEach((p) => {
    if (style + p === 'PAPERblue') return
    const look = { style, palette: p.toUpperCase() }
    assert.deepEqual(LC.colorsFor(Object.assign({ dice: true }, look)), LC.colorsFor(look), style + p)
  }))
})

test('开了掷骰的纸本蓝:画布、故事页、编辑页和题里是同一个底、同一个强调', () => {
  const s = SKINS.paper.blue
  assert.deepEqual([s.bg.toUpperCase(), s.acc.toUpperCase()], ['#D2B286', '#8E2A1E'])
  assert.deepEqual(LC.colorsFor({ style: 'PAPER', palette: 'BLUE', dice: true }), { a: '#8E2A1E', ink: '#2A1E12', bg: '#D2B286' })
  const lines = read('pages/play/look-tokens.wxss').split('\n').filter((l) => l.startsWith('.look-dice.look--paper'))
  assert.equal(lines.length, 1, '别的四档不写')
  assert.ok(lines[0].startsWith('.look-dice.look--paper.look-palette--blue, .look-dice.look--paper .atmosphere--blue {'))
  ;['--lk-bg:#D2B286;', '--lk-bg-rgb:210,178,134;', '--look-bg:#D2B286;', '--atmo-bg:#D2B286;', '--lk-a:#8E2A1E;', '--lk-a-rgb:142,42,30;', '--look-a:#8E2A1E;'].forEach((x) => assert.ok(lines[0].includes(x), x))
  const small = /--lk-a-text:(#\w+);/.exec(lines[0])[1], p = gen.dice('PAPER', 'BLUE')
  ;[p.bg, p.card].forEach((g) => assert.ok(gen.contrast(small, g) >= 4.5, '小字用加深的那一档'))
  assert.ok(gen.contrast(p.ink, p.bg) >= 4.5 && gen.contrast(p.a, p.onA) >= 4.5)
  assert.ok(read('pages/publish/fabu/look-sheet.wxss').includes('.look-dice .look-pal--paper .atmosphere-swatch--blue{ background:#D2B286; color:' + small + '; }'))
  assert.ok(read('pages/publishkit/components/look-preview/index.wxss').includes('.lpv.look-dice.look--paper.look-palette--blue { --lp-bg: #D2B286; --lp-acc: ' + small + '; }'))
})

test('没开掷骰的主题做题:纸本蓝、末世用故事页原来的颜色;开了的照掷骰的', async () => {
  global.getApp = global.getApp || (() => ({ globalData: {}, getUserID: () => 7, getAuthorization: () => '', getSession: () => ({ getRevision: () => 1 }) }))
  global.wx = global.wx || { getStorageSync: () => '' }
  const { methods } = require('../../pages/playrun/story/quiz.js')
  const open = async (cls) => {
    const page = Object.assign({ data: { lookClass: cls, advancedPlay: { node: { nodeId: 1 } } }, setData(d) { Object.assign(this.data, d) } }, methods({ passed: () => false, lookOf: (c) => /look--(\w+)/.exec(c)[1], mineMap: () => ({}) }))
    Object.assign(page, { _quizAsk() {}, _quizFrom: (go) => go([]), _quizFeed: (q, kit) => kit, _quizHintOn: () => false, _quizWatch() {}, _quizAim: (on, then) => then(false) })
    page._quizOpen('k', { type: 'CHOICE' }, 0)
    await new Promise((r) => setTimeout(r, 0))   // 开题先量位置，下一拍才给数据
    return page.data.quiz
  }
  const { colors } = require('../../pages/playrun/components/q-kit/colors.js')
  const slip = require('../../pages/playrun/components/q-choice/engine/draw.js').palette
  for (const p of PALS) for (const l of ['stardust', 'paper', 'survival', 'cyber']) for (const on of ['', ' look-dice']) {
    const cls = `look--${l} look-palette--${p}${on}`, q = await open(cls), c = LC.colorsFor({ style: l, palette: p.toUpperCase(), dice: !!on })
    assert.deepEqual([q.look, q.pal, q.data.dice], [l, p, !!on], cls)
    assert.equal(colors(l, p, q.data.dice).bg.toUpperCase(), c.bg, cls)
    assert.equal(slip(l, p, q.data.dice).bg.toUpperCase(), c.bg, cls + ' 竹简')
    if (l === 'survival') assert.equal(colors(l, p, q.data.dice).acc.toUpperCase(), c.a, cls)
  }
  const shell = read('pages/playrun/components/q-shell/index.wxml').match(/<q-[a-z]+ [^>]*>/g)
  assert.equal(shell.length, 9)
  shell.forEach((t) => {
    const name = /<(q-[a-z]+)/.exec(t)[1]
    assert.match(t, / dice="\{\{dice\}\}"/, name)
    assert.match(read(`pages/playrun/components/${name}/index.js`), /\n    dice: \{ type: Boolean, value: true \}/, name)
  })
  assert.match(read('pages/playrun/components/q-shell/index.js'), /const dice = !!\(p\.run && p\.run\.enabled\) \|\| !!d\.dice/)
})

test('没配配色、配色读不懂时,开了掷骰按默认那一档', () => {
  assert.equal(LC.colorsFor({ style: 'SURVIVAL', dice: true }).a, '#FF8A3D')
  assert.equal(LC.colorsFor({ style: 'SURVIVAL', palette: 'nope', dice: true }).a, '#FF8A3D')
})

test('页面只有开了掷骰才挂 look-dice', () => {
  const page = { data: {}, setData(d) { Object.assign(this.data, d) }, _applyMapLook() {}, _syncCityFrame() {} }
  const apply = require('../../pages/play/utils/play-look.js').methods()._applyLook
  const raw = JSON.stringify({ style: 'SURVIVAL', palette: 'DEFAULT' })
  apply.call(page, raw); const off = page.data.lookClass, key = page._lookKey
  assert.doesNotMatch(off, /look-dice/); assert.equal(page._look.dice, undefined)
  apply.call(page, raw, { enabled: false }); assert.equal(page.data.lookClass, off); assert.equal(page._lookKey, key)
  apply.call(page, raw, { enabled: true }); assert.equal(page.data.lookClass, off + ' look-dice'); assert.notEqual(page._lookKey, key)
})

test('玩法卡片跟着换:挂了 look-dice 才有 gk-dice,颜色同值', () => {
  const { gkLookClass } = require('../../pages/playkit/utils/gk-look-host.js')
  assert.equal(gkLookClass('look--survival look-palette--blue'), 'gk-look--survival gk-pal--blue')
  assert.equal(gkLookClass('look--survival look-palette--blue look-dice'), 'gk-look--survival gk-pal--blue gk-dice')
  const css = read('pages/playkit/style/gk-looks.wxss')
  Object.entries(LC.DICE_A.SURVIVAL).forEach(([k, a]) => assert.ok(css.includes(`.gk-dice.gk-look--survival.gk-pal--${k.toLowerCase()} { --gk-hi: ${a};`), k))
})

test('没开掷骰的题面:skin 第三个参数给 false,主色和故事页没开掷骰时一样;其他主题不变', () => {
  const { skin, skinVars } = require('../../pages/playrun/skins/index.js')
  PALS.forEach((p) => {
    assert.equal(skin('survival', p, false).acc.toUpperCase(), LC.colorsFor({ style: 'SURVIVAL', palette: p.toUpperCase() }).a, p)
    assert.equal(skin('survival', p).acc, SKINS.survival[p].acc)
    assert.deepEqual(skin('survival', p, true), skin('survival', p))
    assert.ok(skinVars('survival', p, false).includes('--pr-acc:' + skin('survival', p, false).acc))
    ;['stardust', 'paper', 'cyber'].forEach((l) => { if (l + p !== 'paperblue') assert.deepEqual(skin(l, p, false), skin(l, p)) })
  })
})

test('编辑页:打开掷骰,末世那几格和预览换成橙,关掉换回紫;存下来的外观一个字不多', () => {
  const editor = require('../../pages/publish/fabu/theme-look-editor.js')
  const form = (enabled) => ({ look: '{"style":"SURVIVAL","palette":"DEFAULT"}', chapters: [], journeyRules: JSON.stringify({ diceRun: { enabled } }) })
  const page = Object.assign({ data: Object.assign({}, editor.data, { formData: form(true) }), setData(p) { Object.keys(p).forEach((k) => { if (k.startsWith('formData.')) this.data.formData[k.slice(9)] = p[k]; else this.data[k] = p[k] }) } }, editor.methods)
  page._refreshLookView()
  assert.equal(page.data.lookView.dice, true); assert.match(page.data.lookView.cls, / look-dice$/); assert.equal(page.data.lookView.look.dice, true)
  page.onLookPalette({ currentTarget: { dataset: { value: 'BLUE' } } })
  assert.equal(page.data.lookView.dice, true); assert.doesNotMatch(page.data.formData.look, /dice/)
  page.data.formData.journeyRules = form(false).journeyRules; page._refreshLookView()
  assert.equal(page.data.lookView.dice, false); assert.doesNotMatch(page.data.lookView.cls, /look-dice/); assert.equal('dice' in page.data.lookView.look, false)
  for (const bad of ['', '{', '{}', undefined]) assert.equal(editor.diceOn({ journeyRules: bad }), false)
  const sheet = read('pages/publish/fabu/look-sheet.wxss'), prev = read('pages/publishkit/components/look-preview/index.wxss')
  Object.keys(LC.DICE_A.SURVIVAL).forEach((k) => {
    const want = gen.aText(gen.dice('SURVIVAL', k)), p = k.toLowerCase()
    assert.ok(sheet.includes(`.look-dice .look-pal--survival .atmosphere-swatch--${p}{ color:${want}; }`), p)
    assert.ok(prev.includes(`.lpv.look-dice.look--survival.look-palette--${p} { --lp-acc: ${want}; }`), p)
  })
})
