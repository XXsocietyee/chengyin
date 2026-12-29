'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

// 仅取交接表中明确写了「缺对应图」的编号。
const expected = `
A04 B08 B09 B11 G01 G02 G03 G04 G05 G06
G08 G09 G10 G12 F205 F206 D25 D26 D27 D28
E04 E05 E06 E07 H01 H02 H03 H04 H05 H06
H07 H09 H10 H11 H12 H13 I05 L1-039 L1-043 L1-044
L1-049 L1-056 L1-065 L1-066 L1-069 L1-072 L1-075 L1-078 L1-079 L1-081
L1-116 L2-008 L2-030 L2-037 L2-052 L4-087 L5-007 L5-015 L5-016 L5-018
L5-025 L5-026 L5-033 L5-036 L5-039 L5-040 L5-053 L5-207 L5-213 L5-215
L5-220 L5-250 L5-251 L5-252 L5-253 L5-254 L5-284 L5-286 L5-307 L5-308
L5-310 L5-314 L5-317 L5-318 L5-320 L5-323 L5-410 L5-411 L5-412 L5-413
L5-414 L5-415 L5-416 L5-417 L5-418 L5-419 L5-420 L5-421 L5-422 L5-423
L5-426 L5-439 L5-446 L5-449 L5-452 L5-482 L5-488 L5-497 L5-502 L5-522
L5-528 L5-540 L5-542 L5-548 L5-556 L5-568 L5-588 L5-589 L5-590 L5-591
L5-592 L5-593 L5-594 L5-595 L5-596 L5-597 L5-598 L5-599 L5-600 L5-601
L5-602 L5-603 L5-604 L5-605 L5-606 L5-607 L5-608 L5-609 L5-610 L5-611
L5-612 L5-613 L5-614 L5-615 L5-616 L5-618 L5-619 L5-777 L5-782 L5-785
L5-788 L5-819 L5-820 L5-843 L5-844 PN-033 PN-034 PN-035 PN-036 PN-037
PN-039 F-023
`.trim().split(/\s+/)

test('12 月 28 日缺图的每项都有唯一记录，四套图可读或写明缺口', () => {
  const rows = fs.readFileSync(path.join(__dirname, 'README.md'), 'utf8')
    .split('\n').filter(line => /^\|[A-Z]/.test(line))
  assert.deepEqual(rows.map(line => line.split('|')[1]).sort(), expected.slice().sort())
  const seen = new Set()
  for (const line of rows) {
    const [, id, evidence, finding, owner] = line.split('|')
    assert.ok(finding && owner, id)
    if (evidence === '未截') {
      assert.match(finding, /缺|未|无法|不能|不在/, id)
      continue
    }
    const photos = [...evidence.matchAll(/\]\(([^)]+\.jpg)\)/g)]
    assert.ok(photos.length, id)
    for (const [, file] of photos) {
      if (seen.has(file)) continue
      seen.add(file)
      const data = fs.readFileSync(path.join(__dirname, file))
      assert.equal(data.readUInt16BE(0), 0xffd8, file)
      assert.equal(data.readUInt16BE(data.length - 2), 0xffd9, file)
    }
  }
  const sheets = fs.readdirSync(__dirname).filter(f => f.endsWith('.jpg'))
  assert.ok(sheets.length > 0)
  for (const file of sheets) assert.ok(seen.has(file), file)
})
