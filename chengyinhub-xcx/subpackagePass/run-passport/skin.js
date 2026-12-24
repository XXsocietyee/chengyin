// 护照要的几样颜色：look、pal 和那一套配色的原始值（acc、acc2、die）。整份 skins/index.js 会把题目、骰子的材质都带过来，不用
const { row } = require('./lib/skins/row.js');
const { lookOf, palOf } = require('./lib/core/look.js');
const { rgb } = require('./lib/skins/color.js');

module.exports = { skin: (look, pal) => ({ ...row(look, pal), look: lookOf(look), pal: palOf(pal) }), rgb };
