// 替身：四套主题 × 五种配色。底座的 playrun/skins/ 合进来以后换掉，颜色只在这一处。
// ink 字，bg 主按钮上的字，sky 天色（把手描边），acc 点缀；veil 是字底下那层渐变，只有末世三种亮天色需要（不垫，小字看不清）。
const T = {
  stardust: {
    default: ['#f2f2f0', '#0a0a0a', '#0e0e0f', '#e9e2d0'], red: ['#fff4f5', '#2a0e12', '#2d1217', '#ffb8ac'], yellow: ['#fffbef', '#2a2208', '#2d260d', '#f2d58a'],
    blue: ['#f2f4ef', '#0e1914', '#121d19', '#dce8d2'], white: ['#111318', '#f5f6f8', '#edeef0', '#111318'],
  },
  paper: {
    default: ['#eee6d2', '#1c1a18', '#272522', '#d9a93f'], red: ['#2a2420', '#f2ead8', '#ede5d5', '#b02c24'], yellow: ['#2e2416', '#e4d0a6', '#dccaa5', '#8a2b1c'],
    blue: ['#1e140a', '#d2b286', '#d0b38b', '#8e2a1e'], white: ['#1f1c18', '#f4f0e6', '#eae6de', '#b0302a'],
  },
  survival: {
    default: ['#e4e7e9', '#0e1012', '#2a3348', '#ff8a3d'], red: ['#f3e3e0', '#1c0a0a', '#7d8d9f', '#7fe6c4', [16, 26, 38, 0.3]], yellow: ['#fff2dc', '#2a1d0c', '#47699c', '#8fd3ff', [16, 34, 62, 0.42]],
    blue: ['#eaf0e6', '#111a14', '#a7b1be', '#ffb35c', [16, 26, 38, 0.3]], white: ['#14202b', '#e3e9ee', '#b3b2aa', '#d4561e'],
  },
  cyber: {
    default: ['#ecebe4', '#0b0b0f', '#07070b', '#f3e600'], red: ['#fff1ec', '#2a2442', '#171527', '#ff9e7a'], yellow: ['#ffebdd', '#2a1712', '#140d0d', '#ffb347'],
    blue: ['#eef2f6', '#1c2128', '#0f1319', '#9fd0ff'], white: ['#ffffff', '#1a2230', '#0c1018', '#ff3b4e'],
  },
};
function skin(look, pal) {
  const f = T[look] || T.stardust, k = f[pal] || f.default;
  return { ink: k[0], bg: k[1], sky: k[2], acc: k[3], veil: k[4] || null };
}
/** 写在组件根上的变量 */
function vars(look, pal) {
  const k = skin(look, pal);
  return `--ro-ink:${k.ink};--ro-bg:${k.bg};--ro-sky:${k.sky};--ro-acc:${k.acc}`;
}
function veil(look, pal) {
  const v = skin(look, pal).veil;
  return v ? `background:linear-gradient(rgba(${v[0]},${v[1]},${v[2]},0),rgba(${v.join(',')}) 28%,rgba(${v.join(',')}))` : '';
}
module.exports = { T, skin, vars, veil };
