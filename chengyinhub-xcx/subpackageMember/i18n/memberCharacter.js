/* subpackageMember 字典(ns: memberCharacter)。WXML 写 {{L.key || '中文原文'}}:中文原文是 zh 的唯一来源,只被 WXML 用的 key 只写 en;JS 里 t() 取的 key 中英都写。 */
const i18n = require('../../utils/i18n');
module.exports = i18n.register('memberCharacter', {
  zh: {
    stloading: '正在读取角色卡', stlogin: '登录后查看本人角色卡', stforbidden: '无权查看角色卡', stunavailable: '暂时无法查看该主题', stmissingparam: '链接已失效',
    stsessionchanged: '登录状态已变更', stupgrade: '请更新小程序', sterror: '角色卡暂时无法读取', wxLogin: '微信登录', reload: '重新加载', back: '返回'
  },
  en: {
    isEn: true,
    stloading: 'Loading character card', stlogin: 'Log in to see your character card', stforbidden: 'You can\'t view this character card', stunavailable: 'This topic can\'t be viewed right now', stmissingparam: 'This link has expired',
    stsessionchanged: 'Your login changed', stupgrade: 'Please update the mini-program', sterror: 'Character card can\'t be loaded right now', wxLogin: 'Log in with WeChat', reload: 'Reload', back: 'Back',
    navTitle: 'My character card', mine: 'My character card', template: 'Character template', running: 'Game in progress', created: 'Created', notCreated: 'Not created yet',
    rangeOf: ', range ', to: ' to ', range: 'Range ', momentum: 'Momentum', facet: 'Facet', aspect: 'Game trait', refresh: 'Refresh card'
  }
});
