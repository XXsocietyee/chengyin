'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const zlib = require('node:zlib')
const { loadFont } = require('../../../pages/playrun/core/assets.js')
const bytes = Buffer.from(require('./tiny.json').woff2, 'base64')
const buffer = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.length)

test('一份缓存字体：只读一次，文字和轮廓复用原始字节，拆到下一轮再解压', async () => {
  const log = []
  let packed
  const disk = {
    readFile(o) {
      log.push('read')
      setTimeout(() => log.push('yield-read'), 0)
      o.success({ data: o.encoding ? bytes.toString('base64') : buffer(bytes) })
    },
    writeFile(o) { packed = Buffer.from(o.data); o.success() },
    readCompressedFile(o) { log.push('unzip'); o.success({ data: buffer(zlib.brotliDecompressSync(packed)) }) },
    unlink(o) { o.success() }
  }
  const api = {
    env: { USER_DATA_PATH: 'u' },
    getFileSystemManager: () => disk,
    downloadFile(o) { log.push('download'); o.fail() },
    arrayBufferToBase64: b => Buffer.from(b).toString('base64'),
    base64ToArrayBuffer(s) { log.push('roundtrip'); return buffer(Buffer.from(s, 'base64')) },
    loadFontFace(o) {
      log.push(o.source.includes(bytes.toString('base64')) ? 'data' : 'url')
      setTimeout(() => log.push('yield-face'), 0)
      o.success()
    }
  }
  const opts = { family: 'CyMaShan', path: 'font.woff2', renderer: 'skyline', bytes: bytes.length, api }
  assert.deepEqual(await Promise.all([loadFont(opts), loadFont(opts)]), ['CyMaShan', 'CyMaShan'])
  assert.deepEqual(log, ['read', 'yield-read', 'data', 'yield-face', 'unzip'])
})
