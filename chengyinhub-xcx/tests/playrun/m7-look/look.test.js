'use strict'
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const { all, sum } = require('./same.js'), X = path.join(__dirname, '../../..'), read = (f) => fs.readFileSync(path.join(X, f), 'utf8')
const D = require(path.join(X, 'components/proto-pop/deckle.js')), text = (t) => JSON.stringify(t)

test('没开掷骰：背包、底部卡、工具卡、列表卡展开的节点和 feat/dice-run 一样', () => { assert.deepEqual(sum(all(X)), require('./same.base.json')) })

test('没开掷骰：新加的样式一条都碰不到（每个选择器都带 look-dice，或者只有掷骰才挂的 is-dice、pb--）', () => {
  for (const [f, from] of [['components/proto-pop/sheet/index.wxss', '开了掷骰的主题'], ['pages/play/components/list-sheet/index.wxss', '开了掷骰的主题'], ['pages/playkit/components/proto-bag/index.wxss', '开了掷骰的主题']]) {
    const s = read(f), at = s.indexOf(from); assert.ok(at > 0, f); const css = s.slice(s.indexOf('*/', at) + 2).split('/* Skyline 彩虹边 */')[0].replace(/\/\*[\s\S]*?\*\//g, '').replace(/url\("[^"]*"\)/g, '')
    const heads = [...css.matchAll(/([^{}]+)\{/g)].flatMap((m) => m[1].split(',').map((x) => x.trim())); assert.ok(heads.length > 3, f)
    heads.forEach((h) => assert.match(h, /\.look-dice\b|\.is-dice\b|^\.pb--(stardust|paper|survival|cyber)\b/, f + ' ' + h))
  }
  assert.match(read('pages/play/index.wxss'), /^\.cyb\.look-dice\.look--paper\.look-palette--default \{ --cyb-bg: rgba\(62,57,51,\.82\); \}/m)
})

test('开了掷骰：节点一个不多一个不少，只有类名和行内样式不同（邮票的号码 stamps.js 有意写短，不算）', () => {
  const bare = (t) => (typeof t === 'string' ? t.replace(/^No\.(?=\d\d$)/, '') : [t[0], Object.fromEntries(Object.entries(t[1]).filter(([k, v]) => typeof v !== 'function' && k !== 'class' && !/^(style|look|data-press-look)$/.test(k))), t[2].map(bare)])
  const off = all(X), on = all(X, ' look-dice'); for (const k of Object.keys(off)) { if (!k.includes('look--') || k.startsWith('页面')) continue; assert.deepEqual(on[k].map(bare), off[k].map(bare), k); assert.match(text(on[k]), /look-dice/, k) }
  for (const [k, n] of [['背包点开', '丢弃、使用'], ['背包', '装进背包、恢复']]) assert.equal(text(on[k + ' look--paper look-palette--default']).split('background-image:url(').length - 1, 2, n + '各一块印字'); assert.match(text(on['背包 look--survival look-palette--default']), /--s0:#1A2233/)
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
