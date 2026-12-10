// 共享组件的中英文案(命名空间 cy;中文 i18n/cy.js,英文在设置分包 main-en/cy.js)。
// 组件属性默认值与种类表仍写中文(调用方 API 不变);显示前用 z() 按中文原文查 'z.<中文>' 键,
// 查不到原样返回 —— 调用方自己传的中文也一并能译。WXML 里同理:{{L['z.' + text] || text}}。
const i18n = require('../../utils/i18n.js')

i18n.register('cy', require('../../i18n/cy.js'))

function t(key, params) {
  return i18n.t('cy', key, params)
}

function z(text) {
  if (!text || i18n.lang() === 'zh') return text
  const key = 'z.' + text
  const out = i18n.t('cy', key)
  return out === key ? text : out
}

module.exports = { i18n, t, z, behavior: i18n.behavior('cy') }
