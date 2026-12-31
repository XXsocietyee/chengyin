'use strict'
// 仅拼本任务的合成截图。原图在 artifact 中，日志供无法直接展开 zip 的审阅端查看。
const { chromium } = require('playwright')
const fs = require('node:fs')
const assert = require('node:assert/strict')
async function review(look) {
  const browser = await chromium.launch({ headless: true })
  try {
    const page = await browser.newPage()
    for (const mode of ['desk', 'field']) {
      const shots = []
      for (const view of ['story', 'quiz']) for (const width of [320, 366, 430]) {
        const name = [look, mode, width, view].join('-') + '.png'
        const bytes = fs.readFileSync('review/' + name)
        assert.ok(bytes.equals(fs.readFileSync('freeze-shots/' + name)))
        shots.push('data:image/png;base64,' + bytes.toString('base64'))
      }
      const data = await page.evaluate(async shots => {
        const canvas = document.createElement('canvas')
        canvas.width = 1116
        canvas.height = 1628
        const ctx = canvas.getContext('2d')
        for (const [i, src] of shots.entries()) {
          const img = new Image()
          img.src = src
          await img.decode()
          ctx.drawImage(img, [0, 320, 686][i % 3], i < 3 ? 0 : 814)
        }
        return canvas.toDataURL('image/jpeg', 0.85).split(',')[1]
      }, shots)
      for (const chunk of data.match(/.{1,4096}/g)) console.log('P1-' + mode + ' ' + chunk)
    }
  } finally { await browser.close() }
}
review(process.argv[2]).catch(e => { console.error(e); process.exitCode = 1 })
