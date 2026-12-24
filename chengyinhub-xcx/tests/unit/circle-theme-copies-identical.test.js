'use strict'

// 圈层主题候选表只在 pages/play 与 pages/topic 两个分包里用。主包已满(3 MiB 发版棘轮),所以不放 utils/,
// 两个分包各留一份;分包之间不能互相 require,这里钉住两份必须逐字一致,防止改一份忘了另一份。
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')

const ROOT = path.resolve(__dirname, '../..')
const PLAY = 'pages/play/utils/circle-theme.js'
const TOPIC = 'pages/topic/utils/circle-theme.js'

test('圈层主题候选表:topic 那份由 play 那份生成,候选表本身逐项一致,且不回到主包', () => {
  const topic = fs.readFileSync(path.join(ROOT, TOPIC), 'utf8')
  assert.equal(topic, require('../../scripts/gen-shared-copies.js').expectedCopy(TOPIC, PLAY), TOPIC + ' 必须由 ' + PLAY + ' 生成')
  assert.equal(fs.existsSync(path.join(ROOT, 'utils/circle-theme.js')), false, '候选表不放主包 utils/')
  const a = require(path.join(ROOT, PLAY))
  const b = require(path.join(ROOT, TOPIC))
  // 减包 size-h(2026-12-24):topic 只用 themeOf / validateSelection,别的导出不带;候选表与角色名仍在里面,逐个主题比
  assert.deepEqual(Object.keys(b).sort(), ['themeOf', 'validateSelection'])
  for (const code of [...a.PRIMARY_THEME_CODES, ...Object.keys(a.THEMES), 'NOPE', '', null]) {
    assert.deepEqual(b.themeOf(code), a.themeOf(code), String(code))
  }
  assert.equal(String(b.validateSelection), String(a.validateSelection))
})
