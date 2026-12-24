const table = require('./table.js');
const { lookOf, palOf, isPlain } = require('../core/look.js');

// 没开掷骰的主题用故事页原来的颜色，和 table.js 只差这几项。纸本蓝的底和强调要跟故事页，进出不跳色；对、错、提示字也得照那个深一点的底来
const PLAIN = {
  survival: { default: { acc: '#A99BFF' }, blue: { acc: '#F2CF63' }, white: { acc: '#185F6D' } },
  paper: { blue: { bg: '#B08C62', acc: '#521811', words: ['#0d3317', '#5e0500', '#3a290d'] } },
};

// 一套配色的原始值。dice === false，或者 pal 带 -plain，就是没开掷骰
function row(look, pal, dice) {
  const l = lookOf(look);
  const p = palOf(pal);
  const c = table[l][p];
  return dice === false || isPlain(pal) ? { ...c, ...(PLAIN[l] || {})[p] } : c;
}

module.exports = { row };
