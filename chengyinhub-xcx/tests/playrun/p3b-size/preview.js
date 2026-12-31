'use strict'
// 只预览同一 job 回读的合成用例截图。保留原始 PNG 供复查，日志按文件分组。
const fs = require('node:fs')
const assert = require('node:assert/strict')
const { chromium } = require('playwright')
async function main() {
  const b = await chromium.launch()
  try {
    const p = await b.newPage()
    for (const file of fs.readdirSync('p3b-review').sort()) {
      if (!/^\d+[-a-z0-9]+\.png$/.test(file)) continue
      const bytes = fs.readFileSync('p3b-review/' + file)
      assert.deepEqual(bytes, fs.readFileSync('p3b-out/' + file))
      const jpg = await p.evaluate(async src => {
        const im = new Image()
        im.src = src
        await im.decode()
        const c = document.createElement('canvas')
        c.width = im.width
        c.height = im.height
        c.getContext('2d').drawImage(im, 0, 0)
        return c.toDataURL('image/jpeg', 0.84).split(',')[1]
      }, 'data:image/png;base64,' + bytes.toString('base64'))
      console.log('::group::' + file)
      for (const chunk of jpg.match(/.{1,4096}/g)) console.log('P3B', file, chunk)
      console.log('::endgroup::')
    }
  } finally { await b.close() }
}
main().catch(e => { console.error(e); process.exitCode = 1 })
