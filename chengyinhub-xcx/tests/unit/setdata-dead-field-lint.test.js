'use strict'
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), { spawnSync } = require('node:child_process')
const { classifyRefs } = require('../../scripts/setdata-dead-field-lint.js')

const at = (tag, attr) => ({ file: 'x.wxml', tag, attr, line: 1 }), using = new Map([['x.wxml', new Map([['cy-map', '/nowhere/cy-map']])]])

test('只有 canvas 的 aria-label 算用到;真的死字段照样抓得到', () => {
  assert.equal(classifyRefs([at('canvas', 'aria-label')], using), null)
  assert.equal(classifyRefs([at('view', 'aria-label')], using), 'B1', 'view 上只剩 aria-label 仍要报')
  assert.equal(classifyRefs([at('image', 'aria-label')], using), 'B1')
  assert.equal(classifyRefs([at('view', 'data-id'), at('view', 'aria-label')], using), 'B2')
  for (const [tag, attr, want] of [['view', 'aria-disabled', 'B1'], ['cy-map', 'accessibility-label', 'B1'], ['cy-map', 'aria-label', 'B1'], ['view', 'data-id', 'B2'], ['view', 'id', 'B2']]) assert.equal(classifyRefs([at(tag, attr)], using), want, tag + ' ' + attr)
})

test('门禁自己的自证全过(含完全没人用的字段判红)', () => {
  const r = spawnSync(process.execPath, [path.join(__dirname, '../../scripts/setdata-dead-field-lint.js'), '--selftest'], { encoding: 'utf8' })
  assert.equal(r.status, 0, r.stdout + r.stderr)
})
