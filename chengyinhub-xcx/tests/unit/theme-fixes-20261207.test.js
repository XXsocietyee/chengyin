'use strict'

/* sql/draft_20261207_theme_fixes.sql 护栏:与生成器一致;数组形 when 全部改对象形;五套原型主题的最后分支每个选项都有 ADD_TAG;
   结局配置 2 个带 HAS_TAG + 1 个兜底,章节 id 指向本主题的结局章;每条 UPDATE 都带只改一次的守卫。 */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const REPO = path.resolve(__dirname, '../../..')
const gen = require(path.join(REPO, 'scripts/themes/build-theme-fixes-20261207.js'))
const snap = JSON.parse(fs.readFileSync(path.join(REPO, 'docs/handoff/official-20-topics-snapshot.json'), 'utf8'))
const TAG_RE = /^tag\.[a-z][a-z0-9_]{0,47}$/

test('theme fixes SQL 与生成器一致', () => {
  assert.equal(fs.readFileSync(gen.OUT, 'utf8'), gen.build())
})

test('快照里每个数组形 when 都有一条改对象形的 UPDATE,且只在仍是数组时生效', () => {
  const sql = gen.build()
  let n = 0
  for (const t of snap) for (const c of t.chapters) for (const b of c.blocks || []) {
    if (!Array.isArray(b.when)) continue
    n++
    const obj = JSON.stringify({ op: 'HAS_TAG', value: b.when[0].value })
    assert.ok(sql.indexOf("CAST('" + obj + "' AS JSON)") > 0, b.key)
    assert.ok(sql.indexOf("WHERE id=" + c.id + " AND topic_id=" + t.id) > 0, b.key)
  }
  assert.equal(n, 6)
  assert.equal((sql.match(/= 'ARRAY';/g) || []).length, n)
  assert.ok(sql.indexOf("JSON_OBJECT('op', 'ADD_TAG', 'value', 'tag.gentle')") > 0, '一猫三主 tag.gentle 的设置方')
})

test('五套原型主题:选项 ADD_TAG、结局 2+兜底、look 只在为空时写', () => {
  const sql = gen.build()
  for (const id of Object.keys(gen.LOOKS)) {
    const t = snap.find((x) => String(x.id) === id)
    const m = sql.match(new RegExp("CAST\\('(\\{\"endings\"[^']*)' AS JSON\\)\\),\\n {7}update_by='fix_theme_data_20261207', update_time=NOW\\(\\)\\n WHERE id=" + id + ' '))
    assert.ok(m, id)
    const endings = JSON.parse(m[1]).endings
    assert.equal(endings.length, 3)
    assert.equal(endings.filter((e) => e.fallback).length, 1)
    const endIds = t.chapters.filter((c) => /^结局/.test(c.name)).map((c) => Number(c.id))
    for (const e of endings) {
      assert.ok(endIds.includes(e.chapterId))
      assert.match(e.code, /^[A-Za-z0-9_-]{1,32}$/)
      if (!e.fallback) { assert.equal(e.when.length, 1); assert.match(e.when[0].value, TAG_RE); assert.ok(sql.indexOf("'value', '" + e.when[0].value + "'") > 0) }
    }
    assert.ok(new RegExp("WHERE id=" + id + " AND \\(look_json IS NULL OR look_json = ''\\)").test(sql))
  }
  assert.equal((sql.match(/AND JSON_EXTRACT\(advanced_config_json, '[^']+\.effects'\) IS NULL;/g) || []).length, 15)
})
