'use strict'
// 业主手机上挑出的几屏：封面的字和点阵、按钮的糊影、纸本顶栏、红印拿掉、慢网只留一条提示。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const X = path.join(__dirname, '../../..'), read = (f) => fs.readFileSync(path.join(X, f), 'utf8')
const LC = require(path.join(X, 'pages/play/utils/look-colors.js'))
const FLIP = 'pages/playkit/components/chapter-flip/index'
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')
const ratio = (a, b) => { const [x, y] = [LC.luminance(a), LC.luminance(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }
const cover = (c, a, under) => hex(rgb(c).map((v, i) => v * a + rgb(under)[i] * (1 - a)))
const rule = (css, sel) => { const line = css.split('\n').find((l) => l.startsWith(sel + ' {')); assert.ok(line, '没有 ' + sel); return line }

test('第二章起的封面：字、按钮的字、点阵章号都 >= 7:1 / 4.5:1，底图再亮也一样', () => {
  const css = read(FLIP + '.wxss'), cap = rule(css, '.cf--dice .cf__cap'), a = +/rgba\(var\(--cap-rgb\), (\.\d+)\) 50px/.exec(cap)[1], dim = +/, (\.\d+)\)/.exec(rule(css, '.cf--gate.cf--dice .bd__scrim'))[1]
  assert.match(cap, /padding: 120rpx/, '最上面那行字在渐变走完以后')
  assert.match(rule(css, '.cf--dice .cf__ck, .cf--dice .cf__cd'), /color: inherit/)
  for (const style of ['STARDUST', 'PAPER', 'SURVIVAL', 'CYBER']) for (const palette of Object.keys(LC.LOOK_COLORS[style])) {
    const c = LC.colorsFor({ style, palette, dice: true }), at = style + ' ' + palette, fog = style === 'SURVIVAL', paper = style === 'PAPER'
    const under = paper ? [c.bg] : ['#ffffff', '#000000'], ink = fog ? '#F2F5F4' : c.ink   // 纸本门没有图，底下就是纸
    under.forEach((u) => assert.ok(ratio(ink, cover(fog ? '#0A1014' : c.bg, a, u)) >= 7, at + ' 字'))
    if (paper) assert.ok((palette === 'DEFAULT' ? ratio(c.bg, c.a) : ratio(c.bg, c.ink)) >= 7, at + ' 按钮')
    if (style === 'CYBER') { assert.ok(ratio('#0B0B0C', c.a) >= 7, at + ' 按钮'); assert.ok(ratio(c.a, cover(c.bg, dim, '#808080')) >= 4.5, at + ' 点阵') }
  }
})

test('开始阅读：停稳以后没有阴影、没有缩放，也只有一份', () => {
  const css = read(FLIP + '.wxss'), wxml = read(FLIP + '.wxml')
  assert.match(rule(css, '.cf--dice .cf__cap'), /text-shadow: none;/, '城市、末世的字影会传给按钮里的字')
  assert.match(css, /\.cf__cap\.is-in \.cf__go \{ opacity: 1; transform: none; \}/)
  assert.equal(wxml.split('>开始阅读<').length, 2); assert.equal(wxml.split('>{{cap.go}}<').length, 2, '章末写去哪一站')
  assert.match(wxml, /<block wx:if="\{\{!cap\.end\}\}"><view class="cf__go" wx:if="\{\{!first\}\}"[\s\S]*?<\/block>\s*<view class="cf__go" wx:elif="\{\{cap\.go\}\}"/, '两颗同时出了')
})

test('只有开了掷骰的才换样子，第一章也算：开关从页面的外观带过来，规则都挂在 cf--dice 下', () => {
  const page = Object.assign({ data: {} }, require(path.join(X, 'pages/play/utils/play-fly.js')).methods())
  page._look = { style: 'CYBER', palette: 'DEFAULT' }; assert.equal(page._gateLook().dice, false)
  page._look.dice = true; assert.equal(page._gateLook().dice, true)
  const cls = /\{\{(look && look\.dice[^}]*)\}\}/.exec(read(FLIP + '.wxml'))[1], on = (look, first) => new Function('look', 'first', 'return ' + cls)(look, first)
  assert.equal(on({ dice: true }, false), 'cf--dice'); assert.equal(on({ dice: true }, true), 'cf--dice', '第一章的章名也压在花纹上'); assert.equal(on({ dice: false }, false), ''); assert.equal(on(null, false), '')
  read(FLIP + '.wxss').split('\n').filter((l) => /--cap-rgb/.test(l)).forEach((l) => assert.match(l, /^\.cf--dice/))
})

test('开了掷骰的深纸：返回、背包、更多都是米白底墨色图标（>= 4.5:1），掷骰时返回不被改回深底；没开的不变', async () => {
  const css = read('pages/play/index.wxss'), sky = require(path.join(X, 'pages/play/utils/story-sky.js')), B = require(path.join(X, 'pages/play/utils/dice-bar.js')), c = LC.colorsFor({ style: 'PAPER', palette: 'DEFAULT', dice: true })
  assert.match(css, /\n\.play\.look-dice\.look--paper\.look-palette--default \.chfull\.is-proto \.fx-story__act \{ background: var\(--lk-ink\); color: var\(--lk-bg\); \}/)
  assert.match(css, /\n\.rd-back\.look-dice\.look--paper\.look-palette--default, [^{]*\{ --cyb-bg: var\(--lk-ink\); --cyb-ink: var\(--lk-bg\); \}/)
  assert.ok(ratio(c.ink, c.bg) >= 4.5)
  const off = 'look--paper look-palette--default', icon = sky.icoVars(off + ' look-dice'); assert.equal(icon.split('%23' + c.bg.slice(1)).length, 4, 'Skyline 的背包、返回也是墨色'); assert.ok(sky.icoVars(off).includes('%23EEE6D2'), '没开掷骰')
  for (const p of ['blue', 'red', 'yellow', 'white']) assert.equal(sky.icoVars('look--paper look-palette--' + p + ' look-dice'), sky.icoVars('look--paper look-palette--' + p))
  for (const [style, palette, want] of [['PAPER', 'DEFAULT', ''], ['CYBER', 'DEFAULT', '--cyb-bg:rgba(11,11,15,.66);']]) {   // 顶上那一条是中灰：两套都要压影子
    const d = { shade: '' }, page = { data: { dice: d, chapter: { atmosphereClass: '' } }, _look: { style, palette }, _diceLook: { top: () => [150, 150, 150] } }, b = B.create(page, (p) => Object.assign(d, p))
    b.view('duel', ''); await new Promise((r) => setTimeout(r, 60)); assert.match(d.shade, /^opacity:1;/); assert.equal(d.backFx, want); b.free()
  }
})

test('纸本的红印整套没了：页面、样式、数据、分包文件里一处不剩', () => {
  const files = []; (function walk(d) { fs.readdirSync(path.join(X, d), { withFileTypes: true }).forEach((f) => (f.isDirectory() ? walk(d + '/' + f.name) : /\.(js|wxml|wxss)$/.test(f.name) && files.push(d + '/' + f.name))) })('pages/play'); files.push('pages/playrun/story/host.js', 'pages/playrun/story/look.js')
  assert.deepEqual(files.filter((f) => /dice-seal|has-seals|dice\.seals|sealsOf|story\/seals/.test(read(f))), []); assert.equal(fs.existsSync(path.join(X, 'pages/playrun/story/seals.js')), false)
})

test('慢网：总控有提示条时顶栏下面只剩它；点「再试一次」路线一起重读，好了两条都没有；没开掷骰的老提示照旧', async (t) => {
  const { open, H } = require('../story-page/kit.js'), cond = /class="play-timebar" wx:if="\{\{([^}]*)\}\}"/.exec(read('pages/play/index.wxml'))[1], shown = (d) => !!new Function('d', 'with(d){return ' + cond + '}')(d)
  let off = false, asked = 0; const w = await open({ rolls: [15], net: () => off, serve: (r) => { if (r.url !== '/api/play/route-state') return false; asked += 1; if (off) r.fail({ errMsg: 'request:fail timeout' }); else r.success({ code: 200, data: null }); return true } }), d = () => w.page.data; t.after(() => w.close())
  await w.enter(); await w.tap('run-duel'); await w.until(() => w.run.start, '开局'); if (!w.run.start.final) await w.tap('run-duel', 1); await w.tap('run-duel'); await w.tap('run-open'); await w.tap('run-points'); await w.until(() => w.run.stat, '分点'); await w.tap('run-points'); await w.until(() => w.scene === 'story', '进故事')
  w.page.refreshRouteState = H.loadPageConfig().refreshRouteState; w.page._applyRouteState = () => { w.page.setData({ routeNotice: '' }); return true }
  off = true; w.page.refreshRouteState(); await w.until(() => d().routeNotice, '老的那条'); assert.equal(d().routeNotice, '网络异常，请重试'); assert.equal(shown(d()), true, '只有它的时候照常露')
  w.page._diceTell('stopped'); await w.until(() => w.stage.c.data.notice, '总控的提示条', 9000); assert.equal(d().dice.note, true); assert.equal(shown(d()), false); assert.equal(shown(Object.assign({}, d(), { storyMap: true })), true, '地图开着时总控藏起来，路线提示照旧')
  const n = asked, again = () => w.stage.c.onPress({ currentTarget: { dataset: { on: 'notice', do: 'reread' } } })
  again(); await w.until(() => asked > n && w.stage.c.data.notice, '又没连上', 9000); await w.until(() => d().dice.note, '还压着'); assert.equal(shown(d()), false)
  off = false; again(); await w.until(() => !w.stage.c.data.notice && !d().dice.note, '两边都好了', 9000); assert.equal(d().routeNotice, ''); assert.equal(shown(d()), false)
  assert.equal(shown({ loading: false, routeNotice: '网络异常，请重试', dice: { on: false }, storyMap: false }), true, '没开掷骰')
})

test('大地图底下那张卡跟下一站那张同一身料子；没开掷骰的还是原来的黑底；故事走完罗盘下写「结局」', () => {
  const css = read('pages/play/index.wxss'), html = read('pages/play/index.wxml'), L = require(path.join(X, 'pages/playrun/components/story-next/look.js'))
  assert.match(html, /class="story-map__card" style="\{\{dice\.card\}\}"/); assert.match(html, /dice\.walked && allDone \? '结局' : dice\.walked \|\| dice\.near\.text/)
  for (const [k, was] of [['--nc-card', '#111111'], ['--nk', '#FFFFFF'], ['--nh', '#FFFFFF'], ['--no', '#000000'], ['--nr', '38rpx']]) assert.ok(css.includes(`var(${k}, ${was})`), k)
  for (const look of ['stardust', 'paper', 'survival', 'cyber']) for (const k of ['--nc-card', '--nk', '--nh', '--no']) assert.match(L.vars(L.tint(look, 'default')), new RegExp(k + ':#[0-9a-fA-F]{6}'))
})

test('开了掷骰的深纸：面板开着时接替的那颗返回钮（.rd-low）同 .rd-back，不是米白底配浅色图标', () => {
  const css = read('pages/play/index.wxss')
  assert.match(css, /\n\.rd-back\.look-dice\.look--paper\.look-palette--default, \.rd-low\.look-dice\.look--paper\.look-palette--default \{ --cyb-bg: var\(--lk-ink\); --cyb-ink: var\(--lk-bg\); \}/)
})
