'use strict'
// r17-L07(路线图 #7,c5 性能审查 P0/P1):解码路径更新、玩法预发、前几章封顶、出发前底图临时文件、组件 pageLifetimes.hide。
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('fs')
const path = require('path')

const ROOT = path.resolve(__dirname, '../..')
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8')

/** 按小程序 setData 的路径语义落数据:a[1].b / a.b */
function applyPath(data, key, value) {
  const parts = []
  key.replace(/([^.[\]]+)|\[(\d+)\]/g, (_, name, idx) => { parts.push(name != null ? name : Number(idx)); return '' })
  let o = data
  for (let i = 0; i < parts.length - 1; i += 1) { if (o[parts[i]] == null) o[parts[i]] = typeof parts[i + 1] === 'number' ? [] : {}; o = o[parts[i]] }
  o[parts[parts.length - 1]] = value
}

test('解码:第一拍整段写乱码,之后每拍只按路径写几个字;总字节从 O(n²) 降到 O(n);切后台落定原文', () => {
  const realST = global.setTimeout, realCT = global.clearTimeout
  const pending = []
  global.setTimeout = (fn, ms) => { pending.push({ fn, ms }); return pending.length }
  global.clearTimeout = (id) => { if (pending[id - 1]) pending[id - 1].fn = null }
  try {
    const api = require('../../pages/play/utils/play-look.js').methods()
    const text = '夜城的霓虹在雨里一个字一个字地亮起来，像有人在远处慢慢地敲着键盘。'.repeat(3)
    const chars = Array.from(text).map((ch, k) => ({ k, i: k, ch, r: '0.5', dx: '1.0', dy: '1.0', w: 0 }))
    const bytes = []
    const page = Object.assign(Object.create(api), {
      data: { reducedMotion: false, readSkip: false, chapterParas: [{ text, chars }] },
      setData(patch) { bytes.push(JSON.stringify(patch).length); for (const [k, v] of Object.entries(patch)) applyPath(this.data, k, v) },
    })
    page._decodeLine(0)
    assert.ok(page.data.chapterParas[0].chars.every((c) => c.raw), '第一拍:整段乱码')
    const first = bytes[0]
    // 跑完一半
    for (let s = 0; s < chars.length / 2; s += 1) { const p = pending[pending.length - 1]; if (p && p.fn) { const f = p.fn; p.fn = null; f() } }
    const half = Math.floor(chars.length / 2)
    assert.deepEqual(page.data.chapterParas[0].chars.slice(0, half).map((c) => c.ch).join(''), Array.from(text).slice(0, half).join(''), '前一半已还原')
    assert.ok(page.data.chapterParas[0].chars.slice(0, half).every((c) => c.raw === false))
    const later = bytes.slice(1)
    assert.ok(later.every((b) => b < 400), '之后每拍只写几个路径:' + Math.max(...later) + 'B')
    assert.ok(later.every((b) => b < first / 10), '每拍远小于整段')
    // 切后台:落定全文、不再有计时
    page.onHide = undefined
    assert.equal(page._settleDecode(), 1)
    assert.equal(page.data.chapterParas[0].chars.map((c) => c.ch).join(''), text)
    assert.ok(page.data.chapterParas[0].chars.every((c) => !c.raw))
    assert.deepEqual(page._decodeTimers, {})
    assert.deepEqual(page._decodeReal, {}, '原文副本落定后释放')
    // 段被换掉:路径写不落到新段上
    page._decodeLine(0)
    page.data.chapterParas = [{ text: '另一段', chars: [{ ch: '另' }, { ch: '一' }, { ch: '段' }] }]
    const n = bytes.length
    const p = pending[pending.length - 1]; p.fn()
    assert.equal(bytes.length, n, '段变了就停手')
  } finally { global.setTimeout = realST; global.clearTimeout = realCT }
  const js = read('pages/play/index.js')
  assert.match(js, /onHide\(\) \{[\s\S]{0,1500}this\._settleDecode\(\);/, 'onHide 落定解码')
})
