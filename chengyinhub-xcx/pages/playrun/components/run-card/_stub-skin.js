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

/* 卡面：[页底, 页墨, 卡墨, 次墨, 强调, 卡面起, 卡面止]。量自跑起来的原型 .sc__face；末世原型是毛玻璃，取它盖在天上的结果色。 */
const CARD = {
  stardust: {
    default: ['#0a0a0a', '#f2f2f0', '#f2f2f0', '#9aa0aa', '#e9e2d0', '#1d1f26', '#08080a'],
    red: ['#2a0e12', '#fff4f5', '#fff4f5', '#e0aab1', '#ffb8ac', '#1d1f26', '#08080a'],
    yellow: ['#2a2208', '#fffbef', '#fffbef', '#dfcd9a', '#f2d58a', '#1d1f26', '#08080a'],
    blue: ['#0e1914', '#f2f4ef', '#f2f4ef', '#a6b4ab', '#dce8d2', '#1d1f26', '#08080a'],
    white: ['#f5f6f8', '#111318', '#111318', '#575e6c', '#111318', '#ffffff', '#e4e7ed'],
  },
  paper: {
    default: ['#1c1a18', '#eee6d2', '#eee6d2', '#bdb299', '#d9a93f', '#33312f', '#33312f'],
    red: ['#f2ead8', '#2a2420', '#2a2420', '#5d524c', '#b02c24', '#f3ecdc', '#f3ecdc'],
    yellow: ['#e4d0a6', '#2e2416', '#2e2416', '#47381f', '#8a2b1c', '#e7d5af', '#e7d5af'],
    blue: ['#d2b286', '#1e140a', '#1e140a', '#2a1e12', '#8e2a1e', '#d7ba92', '#d7ba92'],
    white: ['#f4f0e6', '#1f1c18', '#1f1c18', '#5f5950', '#b0302a', '#f5f2e9', '#f5f2e9'],
  },
  survival: {
    default: ['#0e1012', '#e4e7e9', '#f2f5f4', '#dfe4e5', '#ff8a3d', '#3a4354', '#343b4a'],
    red: ['#1c0a0a', '#f3e3e0', '#f2f5f4', '#dfe4e5', '#7fe6c4', '#5f7892', '#546e87'],
    yellow: ['#2a1d0c', '#fff2dc', '#f2f5f4', '#dfe4e5', '#8fd3ff', '#5079ae', '#5f83b6'],
    blue: ['#111a14', '#eaf0e6', '#f2f5f4', '#dfe4e5', '#ffb35c', '#708299', '#60758f'],
    white: ['#e3e9ee', '#14202b', '#14202b', '#3b4753', '#d4561e', '#bcc0bd', '#b5bab8'],
  },
  cyber: {
    default: ['#0b0b0f', '#ecebe4', '#ecebe4', '#bebebf', '#f3e600', '#10363a', '#0b0b0f'],
    red: ['#2a2442', '#fff1ec', '#fff1ec', '#e4d2d8', '#ff9e7a', '#3e4268', '#2a2442'],
    yellow: ['#2a1712', '#ffebdd', '#ffebdd', '#e9c8b6', '#ffb347', '#552729', '#2a1712'],
    blue: ['#1c2128', '#eef2f6', '#eef2f6', '#c9d0d8', '#9fd0ff', '#353b43', '#1c2128'],
    white: ['#1a2230', '#ffffff', '#ffffff', '#e1e6ec', '#ff3b4e', '#154250', '#1a2230'],
  },
};
const SHAPE = { stardust: ['radial', 22], paper: ['flat', 6], survival: ['down', 22], cyber: ['slant', 14] };

function cardBase(look, pal) {
  const l = CARD[look] ? look : 'stardust';
  const c = CARD[l][pal] || CARD[l].default;
  return { look: l, bg: c[0], pageInk: c[1], ink: c[2], mute: c[3], acc: c[4], face: [c[5], c[6]], shape: SHAPE[l][0], radius: SHAPE[l][1] };
}

module.exports = { DIE, CARD, dieBase, cardBase };
