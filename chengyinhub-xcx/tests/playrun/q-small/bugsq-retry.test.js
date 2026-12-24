'use strict'
// node --test tests/playrun/q-small/bugsq-retry.test.js
// 真机第 38 条：开着掷骰的，「再交一次」摆在返回那一行，不跟题面走，才不会和「还没回来」那条叠在一起
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const wxml = fs.readFileSync(path.join(__dirname, '../../../pages/playrun/components/q-shell/index.wxml'), 'utf8')

test('掷骰的「再交一次」按返回那一行定高', () => {
  const tag = /<view wx:if="\{\{dice && \(st\.off \|\| st\.re\) && !go\}\}"[^>]*>/.exec(wxml)
  assert.ok(tag, '掷骰那一颗没了')
  assert.match(tag[0], /style="top:\{\{f\.rowTop - 4\}\}px/)
})
