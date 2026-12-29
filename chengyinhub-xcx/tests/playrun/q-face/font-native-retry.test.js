'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const zlib = require('node:zlib')
const { loadFont } = require('../../../pages/playrun/core/assets.js')
const pen = require('../../../pages/playrun/components/q-kit/pen.js')
const bytes = Buffer.from(require('./tiny.json').woff2, 'base64')
const buffer = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.length)

test('重新进故事：原字节没到仍重试，已成功的全局 native 字体只注册一次', async () => {
  let reads = 0, packed, available = false
  const log = []
  const disk = {
    readFile(o) {
      reads++
      if (available) o.success({ data: buffer(bytes) })
      else o.fail()
    },
    writeFile(o) { packed = Buffer.from(o.data); o.success() },
    readCompressedFile(o) { o.success({ data: buffer(zlib.brotliDecompressSync(packed)) }) },
    unlink(o) { o.success() }
  }
  const api = {
    env: { USER_DATA_PATH: 'u' },
    getFileSystemManager: () => disk,
    downloadFile(o) { o.fail() },
    arrayBufferToBase64: b => Buffer.from(b).toString('base64'),
    loadFontFace(o) {
      assert.equal(o.global, true)
      log.push(o.scopes.join('+'))
      if (log.length === 1) o.fail()
      else o.success()
    }
  }
  const family = 'CyMaShan'
  const enter = () => loadFont({ family, path: 'font.woff2', bytes: bytes.length, renderer: 'skyline', api })
  assert.equal(await enter(), null)
  for (let i = 0; i < 3; i++) {
    assert.deepEqual(await Promise.all([enter(), enter()]), [family, family])
    assert.equal(pen.has(family), false)
  }
  available = true
  assert.equal(await enter(), family)
  assert.equal(pen.has(family), true)
  assert.equal(await enter(), family)
  assert.equal(reads, 5)
  assert.deepEqual(log, ['native', 'native', 'webview+skyline'])
})
