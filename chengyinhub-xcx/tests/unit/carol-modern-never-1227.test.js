'use strict'
// 圣诞颂歌主题在任何一步（第 0～8 步）都不能进入 modern 模式；不依赖测试夹具 pin() 覆回 carol。
const test = require('node:test')
const assert = require('node:assert/strict')
const { walk } = require('../playrun/m7-aa/trace.js')

test('圣诞颂歌（d.carol === true，非 9920001 主题号）：第 0～8 步 modern 始终为 false', async () => {
  const got = await walk({ style: 'STARDUST', carol: true })
  assert.ok(got.length >= 9)
  for (let i = 0; i <= 8; i += 1) {
    assert.equal(got[i].data.carol, true, `step ${i} (${got[i].name}) carol must be true`)
    assert.equal(!!got[i].data.modern, false, `step ${i} (${got[i].name}) modern must be false`)
  }
})
