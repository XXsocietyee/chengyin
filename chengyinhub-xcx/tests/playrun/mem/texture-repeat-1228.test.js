'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const kit = require('../../../pages/playrun/components/q-kit/gl.js')

test('更新同一张贴图仍要绑定槽位，逐字节相同才省上传', () => {
  let slot, bound, uploads = 0, freed = 0
  const gl = {
    TEXTURE0: 100, RGBA: 6408, createTexture: () => ({}), deleteTexture: () => freed++,
    activeTexture(i) { slot = i }, bindTexture(_, t) { bound = t },
    pixelStorei() {}, texParameteri() {}, texImage2D() { uploads++ },
  }
  const a = kit.tex(gl, null, { dynamic: true }), b = kit.tex(gl, null, { dynamic: true })
  const frame = { w: 1, h: 2, data: new Uint8Array(8) }
  a.set(frame, 1); b.set(frame, 1)
  assert.equal(a.set({ ...frame, data: frame.data.slice() }, 3), a)
  assert.equal(slot, 103); assert.equal(bound, a.t); assert.equal(uploads, 2)
  frame.data[7] = 1; a.set(frame)
  assert.equal(uploads, 3)
  a.set({ ...frame, w: 2, h: 1 }); a.set(frame)
  a.set({ ...frame, fmt: 6409 }); a.set(frame)
  assert.equal(uploads, 7)
  const canvas = { width: 1, height: 2 }
  a.set(canvas); a.set(canvas); a.set(frame)
  a.set({ ...frame, data: null }); a.set(frame)
  assert.equal(uploads, 12)
  a.free(); b.free(); assert.equal(freed, 2)
})

test('真题进场和结算：同一帧的材料、图题、排序、阅读笔迹重复送到同一纹理只传一次', async t => {
  const seen = new Set(), repeats = new Set()
  const original = kit.tex
  let kind
  t.mock.method(kit, 'tex', (gl, src, opt) => {
    let calls = 0
    const proxy = new Proxy(gl, { get(g, key) {
      return key === 'texImage2D' ? (...args) => { calls++; g.texImage2D(...args) } : g[key]
    } })
    const tex = original(proxy, src, opt), put = tex.set
    tex.set = (s, u) => {
      put(s, u)
      if (s.data && s.w > 1 && (!opt || !opt.repeat) && s.w < 500) {
        seen.add(kind)
        const n = calls
        put(s, u)
        if (calls !== n) repeats.add(kind)
      }
      return tex
    }
    return tex
  })
  const { createBook } = require('./book.js'), { phone, quiz } = require('./parts.js')
  const kinds = ['spell', 'image', 'sorting', 'story']
  for (kind of kinds) {
    const book = createBook()
    phone(book)
    await quiz(book, 'cyber', kind, 3150)
    assert.deepEqual(book.used, [])
  }
  assert.deepEqual([...seen], kinds)
  assert.deepEqual([...repeats], [])
})
