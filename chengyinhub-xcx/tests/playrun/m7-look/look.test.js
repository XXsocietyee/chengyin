'use strict'
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { all, sum } = require('./same.js'), X = path.join(__dirname, '../../..'), read = (f) => fs.readFileSync(path.join(X, f), 'utf8')
const D = require(path.join(X, 'components/proto-pop/deckle.js')), text = (t) => JSON.stringify(t)

test('没开掷骰：背包、底部卡、工具卡、列表卡展开的节点和 feat/dice-run 一样', () => { assert.deepEqual(sum(all(X)), require('./same.base.json')) })

// 这几块整块只有掷骰才挂（下面核挂的条件），里面的类不用再带前缀
const ONLY = { 'pages/playkit/components/list-sheet/index.wxss': /^(\.ls--(paper|cyber) )?\.ls-(tap|k)\b/, 'pages/playkit/components/proto-bag/index.wxss': /^\.pb-drop(?![a-z])/ }
test('没开掷骰：新加的样式一条都碰不到（每个选择器都带 look-dice，或者只有掷骰才挂的 is-dice、pb--）', () => {
  for (const [f, from] of [['components/proto-pop/sheet/index.wxss', '开了掷骰的主题'], ['pages/playkit/components/list-sheet/index.wxss', '开了掷骰的主题'], ['pages/playkit/components/proto-bag/index.wxss', '开了掷骰的主题']]) {
    const s = read(f), at = s.indexOf(from); assert.ok(at > 0, f); const css = s.slice(s.indexOf('*/', at) + 2).split('/* Skyline 彩虹边 */')[0].replace(/\/\*[\s\S]*?\*\//g, '').replace(/url\("[^"]*"\)/g, '')
    const heads = [...css.matchAll(/([^{}]+)\{/g)].flatMap((m) => m[1].split(',').map((x) => x.trim())); assert.ok(heads.length > 3, f)
    heads.filter((h) => !(ONLY[f] && ONLY[f].test(h))).forEach((h) => assert.match(h, /\.look-dice\b|\.is-dice\b|^\.pb--(stardust|paper|survival|cyber)\b/, f + ' ' + h))
  }
  // 刚得的徽章那张：盖在 badge 里，badge 只从 drop 来，drop 只有掷骰才给
  const bag = read('pages/playkit/components/proto-bag/index.wxml'); assert.equal((bag.match(/class="pb-drop[ "]/g) || []).length, 1); assert.match(bag, /<view wx:if="\{\{badge\}\}" class="pb-drop /)
  assert.match(read('pages/play/theme-backpack.wxml'), / drop="\{\{dice\.on && [^"]*: null\}\}"/)
  // 列表卡里能点的行、自己带的眉标，只有 pick / stay 才有；这两样只有掷骰才挂
  assert.match(read('pages/playkit/components/list-sheet/index.wxml'), /<text wx:if="\{\{stay\}\}" class="ls-k">[\s\S]*<view wx:if="\{\{pick\}\}" class="ls-list">\s*<view [^>]*class="ls-tap"/)
  const use = ['pages/play', 'pages/playkit/components'].flatMap((d) => fs.readdirSync(path.join(X, d), { recursive: true }).filter((n) => String(n).endsWith('.wxml')).map((n) => path.join(d, String(n)))).flatMap((n) => (read(n).match(/<list-sheet [^>]*>/g) || []).filter((t) => / (pick|stay)[ =]/.test(t)).map((t) => [n, t]))
  assert.equal(use.length, 2); use.forEach(([n, t]) => assert.ok(/wx:if="\{\{dice\.on && /.test(t) || n.includes('lead-sheet'), n))
  assert.match(read('pages/play/play-help.wxml'), /<lead-sheet wx:if="\{\{dice\.on && kitReady\}\}"/)
  assert.match(read('pages/play/index.wxss'), /^(?:.*, )?\.rd-back\.look-dice\.look--paper\.look-palette--default(?:, [^{]*)? \{ --cyb-bg: var\(--lk-ink\); --cyb-ink: var\(--lk-bg\); \}/m)
})

test('开了掷骰：节点一个不多一个不少，只有类名和行内样式不同（邮票的号码 stamps.js 有意写短，不算）', () => {
  const bare = (t) => (typeof t === 'string' ? t.replace(/^No\.(?=\d\d$)/, '') : [t[0], Object.fromEntries(Object.entries(t[1]).filter(([k, v]) => typeof v !== 'function' && k !== 'class' && !/^(style|look|data-press-look)$/.test(k))), t[2].map(bare)])
  // 掷骰局：收藏挪进物品那一栏，多一行归零，空栏写「还没有」；别的一个不差
  const mine = (t) => typeof t !== 'string' && /(^| )(pb-sr|pb-heal|pb-empty)( |$)/.test(t[1].class || ''), cut = (t) => (typeof t === 'string' ? t : [t[0], t[1], t[2].filter((c) => !mine(c)).map(cut)])
  const off = all(X), on = all(X, ' look-dice'); for (const k of Object.keys(off)) { if (!k.includes('look--') || k.startsWith('页面')) continue; assert.deepEqual(on[k].map(cut).map(bare), off[k].map(cut).map(bare), k); assert.match(text(on[k]), /look-dice/, k) }
  for (const [k, n, c] of [['背包点开', '恢复、丢弃、使用', 3], ['背包', '装进背包、恢复', 2]]) assert.equal(text(on[k + ' look--paper look-palette--default']).split('background-image:url(').length - 1, c, n + '各一块印字'); assert.match(text(on['背包 look--survival look-palette--default']), /--s0:#1A2233/)
  assert.doesNotMatch(text(on['底部卡 look--paper look-palette--red']), /--tear:/)
})

test('纸本印字的颜色和外观变量同一份；画出来的是能解析的 SVG', () => {
  const { colorsFor } = require(path.join(X, 'pages/play/utils/look-colors.js')), rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(',')
  for (const [k, [, acc, , ink]] of Object.entries(D.DICE_PAPER)) { const c = colorsFor({ style: 'PAPER', palette: k.toUpperCase(), dice: true }); assert.equal(acc, c.a, k); assert.equal(ink, rgb(c.ink), k) }
  const look = 'look--paper look-palette--red look-dice', u = D.inkUrl(160, 50, 7, look, true), svg = decodeURIComponent(/svg\+xml,([^"]+)"/.exec(u)[1]); assert.match(svg, /^<svg [^>]+><path d="M[\d. L]+Z" fill="#B02C24"\/><path d="[^"]+" fill="#FBF6EC"\/><\/svg>$/); assert.doesNotMatch(svg, /NaN|undefined/)
  assert.equal(u, D.inkUrl(160, 50, 7, look, true), '同一个种子每次一样'); assert.equal(D.sheetUrl(0, 10, 1, look), ''); assert.ok(D.isDice(look) && !D.isDice('look--paper') && !D.isDice(''))
})

test('面板底部只留网页那 30px，不再加一份安全区；没开掷骰照旧加', () => {
  const s = read('components/proto-pop/sheet/index.wxss'); assert.match(s, /\n\.look-dice \.sh__in \{ padding-bottom: 58rpx; \}/); assert.match(s, /\n\.sh__in \{ padding: 31rpx 42rpx calc\(58rpx \+ env\(safe-area-inset-bottom\)\)/)
})
