/* 夹具：四主题五配色的墨和底，和故事页一致 */
const T = {
  stardust: { default: ['#f2f2f0', '#0a0a0a'], red: ['#fff4f5', '#2a0e12'], yellow: ['#fffbef', '#2a2208'], blue: ['#f2f4ef', '#0e1914'], white: ['#111318', '#f5f6f8'] },
  paper: { default: ['#eee6d2', '#1c1a18'], red: ['#2a2420', '#f2ead8'], yellow: ['#2e2416', '#e4d0a6'], blue: ['#2a1e12', '#b08c62'], white: ['#1f1c18', '#f4f0e6'] },
  survival: { default: ['#e4e7e9', '#0e1012'], red: ['#f3e3e0', '#1c0a0a'], yellow: ['#fff2dc', '#2a1d0c'], blue: ['#eaf0e6', '#111a14'], white: ['#14202b', '#e3e9ee'] },
  cyber: { default: ['#ecebe4', '#0b0b0f'], red: ['#fff1ec', '#2a2442'], yellow: ['#ffebdd', '#2a1712'], blue: ['#eef2f6', '#1c2128'], white: ['#ffffff', '#1a2230'] },
};
const tone = (look, pal) => { const s = T[look] || T.stardust, c = s[pal] || s.default; return { ink: c[0], bg: c[1], face: '#15181a', ok: '#7fe0a8', no: '#ff9a9a', gold: '#ffd76a' }; };
module.exports = { tone };
