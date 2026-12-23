const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const config = require('../../pages/publish/utils/publish/advanced-game-config')

/* 选图题可以到 6 张;别的选择题还是 2 至 4 个 */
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
const CAP = '选项问答须为 2 至 4 个选项'

test('每个选项都配了图：2 至 6 张都行，1 张和 7 张不行', () => {
  for (const n of [2, 4, 5, 6]) assert.equal(make(n, () => true), '', String(n))
  assert.equal(make(1, () => true), CAP)
  assert.equal(make(7, () => true), CAP)
})

test('没配图、有一个没配图：第 5 个照旧不行', () => {
  assert.equal(make(4, () => false), '')
  assert.equal(make(5, () => false), CAP)
  assert.equal(make(5, i => i !== 4), CAP)
})

test('编辑页的「添加选项」和校验用同一个上限', () => {
  const wxml = fs.readFileSync(path.join(__dirname, '../../pages/publish/temp/index.wxml'), 'utf8')
  const most = new Function('return ' + /var qaMost = (function[\s\S]*?\n {2}\});/.exec(wxml)[1])()
  const list = (n, img) => Array.from({ length: n }, (_, i) => ({ img: img(i) ? 'x' : '' }))
  assert.equal(most([]), 4)
  assert.equal(most(list(4, () => false)), 4)
  assert.equal(most(list(4, () => true)), 6)
  assert.equal(most(list(5, i => i !== 4)), 4)
  assert.ok(wxml.includes('advanced.qa.options.length < opt.qaMost(advanced.qa.options)'))
})
