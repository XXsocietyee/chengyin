'use strict'

/* 圣诞颂歌下一版集成(2026-12-14):六条线合起来之后才有的约束。
   - Lane D 约定落到 Lane A 的两个留言时刻:标题含「小时候」/「明年」、showPrevious 0、写完不说「下一个人会看到」;
   - 运行时只有明确配了 showPrevious 才下发,客户端 showPrevious === 0 才换提示,老节点不变;
   - Lane C「第 N 棵树」只数有坐标的据点(时刻不撑大树号)。 */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const REPO = path.resolve(__dirname, '../../..')
const read = (p) => fs.readFileSync(path.join(REPO, p), 'utf8')
const gen = require(path.join(REPO, 'scripts/xmas/build-xmas-topics.js'))
const XW = require('../../utils/xmas-words.js')
const { pickPlayKit } = require('../../pages/play/utils/playkit-view.js')

test('两个留言时刻:标题对得上 Lane D 的选句规则,私人(showPrevious 0)', () => {
  const { routes } = gen.build()
  for (const b of routes) {
    const notes = b.moments.list.map((m) => gen.momentConfig(m)).filter((c) => c.note)
    assert.equal(notes.length, 2, b.route.id)
    assert.deepEqual(notes.map((c) => c.note.title), ['给小时候的你', '明年的你'])
    notes.forEach((c) => assert.equal(c.note.showPrevious, 0))
  }
  const w = XW.words([{ title: '给小时候的你', text: '别怕' }, { title: '明年的你', text: '回家' }])
  assert.equal(XW.sayFor(w, 'future'), '回家')
  assert.equal(XW.sayFor(w, 'past'), '别怕')
})

test('私人留言写完的提示:showPrevious 明确为 0 才换,没下发的老节点照旧', () => {
  assert.equal(pickPlayKit({ playKit: { note: { enabled: true, title: '明年的你', showPrevious: 0, done: false } } }).selfOnly, true)
  assert.equal(pickPlayKit({ playKit: { note: { enabled: true, title: '留言', done: false } } }).selfOnly, false)
  assert.equal(pickPlayKit({ playKit: { note: { enabled: true, title: '留言', showPrevious: 3, done: false } } }).selfOnly, false)
  const comp = read('chengyinhub-xcx/pages/playkit/components/playkit-note/index.js')
  assert.match(comp, /this\.data\.selfOnly \? '收好了，只有你看得见' : '留在了这里，下一个人会看到'/)
  assert.match(read('chengyinhub-xcx/pages/playkit/components/playkit/index.wxml'), /self-only="\{\{kit\.selfOnly\}\}"/)
  assert.match(read('chengyinhub-system/src/main/java/com/chengyinhub/business/service/impl/AdvancedGameRuntimeServiceImpl.java'),
    /if \(cfg\.has\("showPrevious"\)\) value\.put\("showPrevious", showPrevious\);/)
})

test('树下留一句的「第 N 棵树」只数有坐标的据点', () => {
  const xml = read('chengyinhub-system/src/main/resources/mapper/business/XmasTreeLineMapper.xml')
  const sel = xml.slice(xml.indexOf('<select id="selectStopNo"'))
  assert.match(sel, /n\.longitude is not null and n\.latitude is not null/)
})
