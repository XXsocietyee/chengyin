/* 截图和浏览器里的检查从这儿进：骰子、场景，和铺底用的两种颜色 */
const {skin} = require('../../../skins/index.js'), {groundOf} = require('../../run-win/engine/skin.js');
module.exports = {...require('../engine/scene'), ...require('../engine/die'), floor: (l, p) => ({bg: skin(l, p).bg, low: 'rgb(' + groundOf(l, p).low.map(Math.round) + ')'})};
