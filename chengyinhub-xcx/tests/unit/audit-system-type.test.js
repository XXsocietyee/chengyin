'use strict'
// AUDIT-SYSTEM(proto-parity-1208)排版三处对齐原型:
//   · 城市外观玩法眉标字距 .1em(gameskin.css:167),末世仍 .12em(:157);
//   · 秒表大读数字体随外观(games.css:173 .swt 走 --ui),只有末世 / 城市等宽 —— 不再一律回退等宽;
//   · 标题折行均衡 text-wrap: balance:.gk__t(games.css:4)、.sh h2(v4.css:57)、.chh__t(world.css:193)、.brief__t(world.css:94)。
const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')
const ROOT = path.resolve(__dirname, '../..')
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')

test('城市眉标 .1em 在末世 / 城市共用规则之后(层叠取后者)', () => {
  const css = read('pages/playkit/style/gk-frame.wxss')
  const shared = css.indexOf('.gk-look--survival .gk-k, .gk-look--cyber .gk-k {')
  const cyber = css.indexOf('.gk-look--cyber .gk-k { letter-spacing: calc(var(--gk-fs-k) * .1); }')
  assert.ok(shared >= 0 && cyber > shared)
})

test('秒表读数:无 --gk-num-font 时继承外观字体,不回退等宽', () => {
  const css = read('pages/playkit/components/playkit-stopwatch/index.wxss')
  const swt = css.match(/\.swt\s*\{[^}]*\}/g) || []
  assert.ok(swt.length >= 2)
  swt.forEach((r) => {
    const fam = r.match(/font-family:\s*([^;]+);/)
    if (fam) assert.equal(fam[1].trim(), 'var(--gk-num-font, inherit)', r)
  })
  const looks = read('pages/playkit/style/gk-looks.wxss')
  assert.match(looks, /\.gk-look--survival \{[^}]*--gk-num-font:/)
  assert.match(looks, /\.gk-look--cyber \{[^}]*--gk-num-font:/)
  assert.doesNotMatch(looks, /\.gk-look--(stardust|paper) \{[^}]*--gk-num-font:/)
})

test('四类标题 text-wrap: balance', () => {
  assert.match(read('pages/playkit/style/gk-kit.wxss'), /\.gk-t \{ text-wrap: balance; \}/)
  assert.match(read('components/proto-pop/sheet/index.wxss'), /\.sh__h2 \{ text-wrap: balance; \}/)
  const play = read('pages/play/index.wxss')
  assert.match(play, /\.chfull\.is-proto \.chh__t \{ text-wrap: balance; \}/)
  assert.match(play, /\.st-intro--brief \.st-intro__t\{ text-wrap: balance; \}/)
})
