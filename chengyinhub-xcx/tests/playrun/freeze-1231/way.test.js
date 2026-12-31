'use strict'
const test = require('node:test')
const { route } = require('./route')

test('手动翻章盖幕期间，旧章底滚停测量迟到不再翻一次', async t => {
  const w = await route('cyber', true)
  t.after(() => w.close())
  await w.check()
})
