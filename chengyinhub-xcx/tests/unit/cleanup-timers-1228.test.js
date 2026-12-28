'use strict'
const test = require('node:test'), assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path')
const X = path.resolve(__dirname, '../..')

test('pages/play onUnload 清理 _coverT / _spotT / _chEnterSafe / _landT / _airT', () => {
  const js = fs.readFileSync(path.join(X, 'pages/play/index.js'), 'utf8')
  const start = js.indexOf('  onUnload() {')
  assert.ok(start > 0, '找不到 onUnload()')
  const end = js.indexOf('\n  onHide() {', start)
  assert.ok(end > start, '找不到 onHide()')
  const body = js.slice(start, end)
  for (const name of ['_coverT', '_spotT', '_chEnterSafe', '_landT', '_airT']) {
    assert.match(body, new RegExp(`clearTimeout\\(this\\.${name}\\)`), `onUnload 必须清理 ${name}`)
    assert.match(body, new RegExp(`this\\.${name}\\s*=\\s*null`), `onUnload 清理后必须把 ${name} 置为 null`)
  }
})

test('run-pet tick 执行时先将 _raf 归零，避免歇息期间保留失效帧句柄', () => {
  const js = fs.readFileSync(path.join(X, 'pages/playrun/components/run-pet/index.js'), 'utf8')
  assert.match(js, /tick = \(\) => \{\s*this\._raf = 0;/, 'tick 开始时必须把已触发的 _raf 归零')
})
