'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { chromium } = require('playwright')
const root = path.resolve(__dirname, '../../..')
const looks = ['stardust', 'paper', 'survival', 'cyber']
function css(file, width) {
  return fs.readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/@import\s+["']([^'"]+)["'];?/g, (_, f) => css(f.startsWith('/') ? path.join(root, f) : path.join(path.dirname(file), f), width))
    .replace(/([\d.]+)rpx/g, (_, n) => n * width / 750 + 'px')
}
async function open(t, width = 320, height = 568) {
  const b = await chromium.launch({ executablePath: process.env.CHROME || undefined })
  t.after(() => b.close())
  return b.newPage({ viewport: { width, height }, reducedMotion: 'reduce' })
}
module.exports = { root, looks, css, open }
