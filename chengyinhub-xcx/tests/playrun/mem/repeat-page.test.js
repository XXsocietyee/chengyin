'use strict'
// 故事页整页进出 30 次（换十来个玩家连着玩那样）：账上要是 0，拆掉的页面不能还被谁拿着。一次走到开局就走。
const test = require('node:test'), assert = require('node:assert/strict'), v8 = require('node:v8'), vm = require('node:vm')
const { play, createBook } = require('./game.js'), { rest } = require('./allow.js'), { sleep } = require('../story-page/kit.js')
v8.setFlagsFromString('--expose-gc'); const gc = vm.runInNewContext('gc')

/** 测试环境每进一次都重新载页面模块，Node 还在父模块的 children 里拿着旧的那份（连着它的假 wx 和页面），小程序里没有这回事 */
const drop = () => Object.values(require.cache).forEach((m) => { m.children = m.children.filter((c) => require.cache[c.id] === c) })

test('星尘 故事页进出 30 次', async (t) => {
  const book = createBook(), refs = [], heap = []
  for (let i = 0; i < 30; i += 1) {
    assert.deepEqual(rest(await play('stardust', book, ['start'], { seen: (p) => refs.push(new WeakRef(p)) })), [], `第 ${i + 1} 次离开还剩`)
    drop()
    if (i % 5 === 4) { gc(); gc(); heap.push(Math.round(process.memoryUsage().heapUsed / 1048576)) }
  }
  await sleep(500); gc(); await sleep(50); gc()
  t.diagnostic(`每 5 次后脚本堆 MB：${heap.join(' ')}；还被拿着的页面 ${refs.filter((r) => r.deref()).length}/${refs.length}`)
  assert.deepEqual([...new Set(book.used)], [])
  assert.ok(refs.filter((r) => r.deref()).length <= 2, '拆掉的页面还被拿着')
})
