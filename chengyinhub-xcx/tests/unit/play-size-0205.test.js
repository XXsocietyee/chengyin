'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { flat, refs } = require('../../scripts/wxss-merge-check')
const read = f => fs.readFileSync(path.join(__dirname, '../..', f), 'utf8')

test('六种玩法就地共用判定记号和回弹，减弱动态仍覆盖普通按压', () => {
  const sources = new Set()
  for (const name of ['estimate', 'hidden', 'predict', 'pricepair', 'profile', 'random']) {
    const file = 'pages/playkit/components/playkit-' + name + '/index.wxss'
    const css = flat(file, read)
    const active = css.match(/\.gk \.sbtn2--press\s*\{[^}]*\}/g)
    assert.equal(active?.length, 1, name)
    assert.match(active[0], /opacity: 1; transform: scale\(\.975, \.96\); transition: transform var\(--liq-in,/)
    assert.match(css, /\.gmark-d \{ margin: 8rpx 0 19rpx; \}/)
    assert.match(css, /\.gk \.sbtn2 \{ transition: opacity \.2s ease, transform var\(--liq-out,/)
    const reduced = css.slice(css.indexOf(active[0]) + active[0].length)
    assert.match(reduced, /\.gk\.gk--reduced \.sbtn2 \{ transition: none; \}/)
    assert.match(reduced, /\.gk\.gk--reduced \.sbtn2--press \{ transform: none; opacity: \.85; \}/)
    for (const f of [file, ...refs(file, read(file))]) {
      if (read(f).includes(active[0])) sources.add(f)
    }
  }
  assert.equal(sources.size, 1, '六份相同的规则应只在玩法包内保留一份')
  assert.match([...sources][0], /^pages\/playkit\/style\//)
})
