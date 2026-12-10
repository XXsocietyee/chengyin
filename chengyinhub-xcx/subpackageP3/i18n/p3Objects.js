/* subpackageP3 字典(ns: p3Objects,藏品册)。WXML 写 {{L.key || '中文原文'}}:中文原文是 zh 的唯一来源,只被 WXML 用的 key 只写 en;JS 里 t() 取的 key 中英都写(分类名 cat0..cat8 只在英文时用,中文直接用分类键)。 */
const i18n = require('../../utils/i18n');
module.exports = i18n.register('p3Objects', {
  zh: { catFail: '这一类没读到，再点一次试试', item: '藏品', renamed: '已改名', netFail: '网络异常，请重试', renameFail: '改名没成功，请稍后重试' },
  en: {
    isEn: true,
    catFail: 'Couldn\'t load this category — tap again', item: 'Collectible', renamed: 'Renamed', netFail: 'Network error — please retry', renameFail: 'Rename didn\'t go through — please try again later',
    cat0: 'All', cat1: 'Electronics', cat2: 'Clothing', cat3: 'Shoes & bags', cat4: 'Food & drink', cat5: 'Books & stationery', cat6: 'Toys & figures', cat7: 'Everyday items', cat8: 'Other',
    filterLabel: 'Filter by category, current: ', drop: 'Let them fall', gather: 'Gather into a ball', loginToView: 'Log in to see your album', denied: 'Your current role can\'t view this', goLogin: 'Log in',
    cantOpen: 'Couldn\'t open the collectibles album', empty: 'Nothing collected yet', emptyCat: 'Nothing collected in this category yet', category: 'Category', name: 'Name', itemInfo: 'Item info', place: 'Place',
    generating: 'Generating 3D', rename: 'Rename', cardName: 'Card name', namePh: 'Give this card a name', save: 'Save'
  }
});
