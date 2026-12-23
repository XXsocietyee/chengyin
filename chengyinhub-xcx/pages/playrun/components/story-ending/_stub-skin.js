/* 替身：base 组的 playrun/skins/ 推上来以后换掉并删除。
   ink / bg 与故事页 pages/play/utils/look-colors.js 一致；die 抄自原型 skin.js 的 DSKIN.T：[底, 数字, 棱]。 */
const TONE = {
  stardust: { default: ['#F2F2F0', '#0A0A0A'], blue: ['#F2F4EF', '#0E1914'], red: ['#FFF4F5', '#2A0E12'], yellow: ['#FFFBEF', '#2A2208'], white: ['#111318', '#F5F6F8'] },
  paper: { default: ['#EEE6D2', '#1C1A18'], blue: ['#2A1E12', '#B08C62'], red: ['#2A2420', '#F2EAD8'], yellow: ['#2E2416', '#E4D0A6'], white: ['#1F1C18', '#F4F0E6'] },
  survival: { default: ['#E4E7E9', '#0E1012'], blue: ['#EAF0E6', '#111A14'], red: ['#F3E3E0', '#1C0A0A'], yellow: ['#FFF2DC', '#2A1D0C'], white: ['#14202B', '#E3E9EE'] },
  cyber: { default: ['#ECEBE4', '#0B0B0F'], blue: ['#EEF2F6', '#1C2128'], red: ['#FFF1EC', '#2A2442'], yellow: ['#FFEBDD', '#2A1712'], white: ['#FFFFFF', '#1A2230'] },
};
const DIE = {
  stardust: { default: ['#e6e9ef', '#ffffff', '#ffffff'], blue: ['#1f6a5a', '#e6fff6', '#9fe3cf'], red: ['#b3322b', '#ffeadf', '#ffb9a4'], yellow: ['#e2ad35', '#2b1d05', '#fff0bf'], white: ['#1b1c21', '#ffffff', '#8a8f9c'] },
  paper: { white: ['#26231f', '#f4ecdb', '#a59a86'], red: ['#b23a2a', '#fff1dc', '#ffc7ae'], yellow: ['#f6ebcf', '#5a2c16', '#a9824f'], blue: ['#27405f', '#f3e7cd', '#a9bcd2'], default: ['#17130f', '#e4b850', '#b98f35'] },
  survival: { yellow: ['#c98f45', '#23170a', '#ffe0ad'], blue: ['#27475f', '#eef8ff', '#9cc3dc'], default: ['#373c43', '#ffd54a', '#98a1ab'], red: ['#9a4a28', '#ffe6c9', '#e9a37b'], white: ['#a3a9ac', '#14181a', '#e8ecee'] },
  cyber: { white: ['#f4f5f8', '#e6256b', '#ff8fb8'], blue: ['#16263c', '#86d8ff', '#4aa8e0'], red: ['#331628', '#ff9dba', '#ff5f8f'], yellow: ['#35200f', '#ffbe57', '#ff8a3c'], default: ['#12151d', '#ff7bcb', '#5fe3ff'] },
};
const pick = (t, look, pal) => { const s = t[look] || t.stardust; return s[pal] || s.default; };
const tone = (look, pal) => { const t = pick(TONE, look, pal); return { ink: t[0], bg: t[1] }; };
const dieBase = (look, pal) => pick(DIE, look, pal);

module.exports = { TONE, DIE, tone, dieBase };
