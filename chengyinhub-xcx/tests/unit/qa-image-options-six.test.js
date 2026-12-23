const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const config = require('../../pages/publish/utils/publish/advanced-game-config')

/* 选择题有图没图都是 2 至 6 个 */
const make = (n, img) => {
  const model = config.defaultConfig()
  Object.assign(model.qa, { enabled: true, mode: 'PICK', title: '哪一张是她拍的', options: [] })
  for (let i = 0; i < n; i++) {
    const row = { id: 'o' + i, label: '第' + (i + 1) + '张', fb: '', correct: i === 0 }
    if (img(i)) Object.assign(row, { img: 'https://example.com/' + i + '.jpg', alt: row.label })
    model.qa.options.push(row)
  }
  return config.validate(model) || ''
}
const CAP = '选项问答须为 2 至 6 个选项'

test('每个选项都配了图：2 至 6 张都行，1 张和 7 张不行', () => {
  for (const n of [2, 4, 5, 6]) assert.equal(make(n, () => true), '', String(n))
  assert.equal(make(1, () => true), CAP)
  assert.equal(make(7, () => true), CAP)
})

test('没配图、有一个没配图：也是 2 至 6 个', () => {
  assert.equal(make(6, () => false), '')
  assert.equal(make(6, i => i !== 4), '')
  assert.equal(make(7, () => false), CAP)
})

test('编辑页的「添加选项」和校验用同一个上限', () => {
  const wxml = fs.readFileSync(path.join(__dirname, '../../pages/publish/temp/index.wxml'), 'utf8')
  const most = new Function('return ' + /var qaMost = (function[\s\S]*?\n {2}\});/.exec(wxml)[1])()
  assert.equal(most({ qa: {} }), 6)
  assert.equal(most({ qa: { table: {} } }), 12)
  assert.equal(most({ qa: { table: {} }, accusation: { enabled: true } }), 4)
  assert.equal(most({ qa: {}, accusation: { enabled: false } }), 6)
  assert.ok(wxml.includes('advanced.qa.options.length < opt.qaMost(advanced)'))
})
