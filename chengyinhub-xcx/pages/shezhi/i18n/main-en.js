// 主包页面与主包组件的英文词典(按命名空间)。放在设置分包:中文用户不下载;
// utils/i18n.js loadMainEn() 在英文下 require.async 拉一次。中文原文在主包 i18n/<ns>.js。
module.exports = {
  common: require('./main-en/common.js'),
  cy: require('./main-en/cy.js'),
  home: require('./main-en/home.js'),
  template: require('./main-en/template.js'),
  clubs: require('./main-en/clubs.js'),
  me: require('./main-en/me.js'),
  roam: require('./main-en/roam.js')
}
