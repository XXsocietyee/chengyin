'use strict'
const assert = require('node:assert/strict')
const { page, pick: find } = require('../../lib/wxml-nodes.js')
const render = page(require('../../lib/play-wxml.js').playWxml())

// 只点页面实际渲染出来的行，事件和数值型 dataset 都取自 WXML。
function options(w) {
  return find(render(w.page.data), 'tp__option').map(([, a, children]) => {
    assert.equal(a.catchtap, 'onToldPick')
    assert.equal(a['aria-role'], 'button')
    const dataset = { token: a['data-token'], index: a['data-index'] }
    return { ...dataset, text: children.join(''), tap: () => w.page[a.catchtap]({ currentTarget: { dataset } }) }
  })
}
function pick(w, index) {
  const rows = options(w).filter(r => r.index === index)
  assert.equal(rows.length, 1, '正文只能有一个对应选项')
  rows[0].tap()
}
// game 是段落类型。要看该段真正画出的是正文还是站卡。
function inlineRow(w, index) {
  const row = find(render(w.page.data), 'chfull__para')[index]
  if (!row || find([row], 'dc').length) return null
  const lines = find([row], 'tp')
  if (lines.length !== 1) return null
  const text = children => children.map(n => typeof n === 'string' ? n : text(n[2])).join('')
  return text(lines[0][2])
}
module.exports = { options, pick, inlineRow }
