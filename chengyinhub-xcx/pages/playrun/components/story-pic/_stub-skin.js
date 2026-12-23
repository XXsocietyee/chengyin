'use strict'
// 替身:playrun/skins/ 还没推到 feat/dice-run。来了以后换成它,删掉这个文件。
// 盖层的底色 = 故事页同一外观、同一配色的 --lk-bg(pages/play/look-tokens.wxss 24-49 行同值)。
// 末世那条波浪边是 SVG 背景图,里面读不到 CSS 变量,所以要有色值。
const BG = {
  stardust: { default: '#0A0A0A', blue: '#0E1914', red: '#2A0E12', yellow: '#2A2208', white: '#F5F6F8' },
  paper: { default: '#1C1A18', blue: '#B08C62', red: '#F2EAD8', yellow: '#E4D0A6', white: '#F4F0E6' },
  survival: { default: '#0E1012', blue: '#111A14', red: '#1C0A0A', yellow: '#2A1D0C', white: '#E3E9EE' },
  cyber: { default: '#0B0B0F', blue: '#1C2128', red: '#2A2442', yellow: '#2A1712', white: '#1A2230' },
}
function bg(look, pal) { const t = BG[look] || BG.stardust; return t[pal] || t.default }
module.exports = { BG, bg }
