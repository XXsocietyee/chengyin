'use strict'
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const assert = require('node:assert/strict')
const { run } = require('./run')

// 与 P3a 相同的公开样图版本。可以预先用 git archive 放在仓库根目录。
const revision = '03691b75279bc348529a94c5752bcda13b112e6d'
const root = path.resolve(__dirname, '../../../..')
const art = new Map()
async function readArt(file) {
  assert.match(file, /^pet-art\/(peng2?|douya|mashu|gudu|mian)\/\w+(@stage)?\.webp$/)
  if (!art.has(file)) {
    const local = path.join(root, file)
    if (fs.existsSync(local)) return fs.readFileSync(local)
    const url = 'https://raw.githubusercontent.com/XXsocietyee/chengyin/' + revision + '/' + file
    const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(8000) })
    assert.equal(res.status, 200, file)
    const bytes = Buffer.from(await res.arrayBuffer())
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP')
    art.set(file, bytes)
  }
  return art.get(file)
}
for (const look of ['paper', 'stardust']) {
  test(look + ' 五只宠物的动作像素与长气泡不重叠', async () => {
    const out = fs.mkdtempSync(path.join(os.tmpdir(), 'p3d-pets-'))
    await run(look, 'quiz', undefined, ['peng', 'douya', 'mashu', 'gudu', 'mian'], { readArt, out })
    assert.equal(fs.readdirSync(out).filter(name => name.endsWith('.png')).length, 15)
  })
}
