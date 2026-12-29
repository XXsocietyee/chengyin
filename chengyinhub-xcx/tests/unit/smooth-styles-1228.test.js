'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

// 一个选择器只需要一份相同声明；同时保留关动效、浅色图标和整屏遮底。
for (const [file, selector, property, value] of [
  ['components/cy/btn/index.wxss', '.btn--reduced-motion.btn--nudge', 'transform', 'none'],
  ['components/cy/post-card/index.wxss', '.post-card--light .post-card__share-icon', 'filter', 'none'],
  ['pages/play/play-overlays.wxss', '.pov', 'background', 'var(--cy-color-play-page)'],
  ['pages/play/play-overlays.wxss', '.sc-hero', 'background', 'var(--cy-color-play-page)']
]) test(file + ' ' + selector + ' 保留一份有效声明', () => {
  const css = fs.readFileSync(path.join(__dirname, '../..', file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(m => m[1].split(',').some(s => s.trim() === selector))
  const values = rules.flatMap(m => m[2].split(';')).map(s => s.split(':').map(v => v.trim()))
    .filter(([k]) => k === property).map(([, v]) => v)
  assert.deepEqual(values, [value])
})
