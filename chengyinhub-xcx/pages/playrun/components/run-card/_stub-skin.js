/* 替身：base 组的 playrun/skins/ 推上来以后换掉并删除本文件。
 * 骰子颜色抄自原型 skin.js 的 DSKIN.T：[底色, 数字, 棱]。 */
const DIE = {
  stardust: { default: ['#e6e9ef', '#ffffff', '#ffffff'], blue: ['#1f6a5a', '#e6fff6', '#9fe3cf'], red: ['#b3322b', '#ffeadf', '#ffb9a4'], yellow: ['#e2ad35', '#2b1d05', '#fff0bf'], white: ['#1b1c21', '#ffffff', '#8a8f9c'] },
  paper: { white: ['#26231f', '#f4ecdb', '#a59a86'], red: ['#b23a2a', '#fff1dc', '#ffc7ae'], yellow: ['#f6ebcf', '#5a2c16', '#a9824f'], blue: ['#27405f', '#f3e7cd', '#a9bcd2'], default: ['#17130f', '#e4b850', '#b98f35'] },
  survival: { yellow: ['#c98f45', '#23170a', '#ffe0ad'], blue: ['#27475f', '#eef8ff', '#9cc3dc'], default: ['#373c43', '#ffd54a', '#98a1ab'], red: ['#9a4a28', '#ffe6c9', '#e9a37b'], white: ['#a3a9ac', '#14181a', '#e8ecee'] },
  cyber: { white: ['#f4f5f8', '#e6256b', '#ff8fb8'], blue: ['#16263c', '#86d8ff', '#4aa8e0'], red: ['#331628', '#ff9dba', '#ff5f8f'], yellow: ['#35200f', '#ffbe57', '#ff8a3c'], default: ['#12151d', '#ff7bcb', '#5fe3ff'] },
};

function dieBase(look, pal) {
  const t = DIE[look] || DIE.stardust;
  return t[pal] || t.default;
}

module.exports = { DIE, dieBase };
