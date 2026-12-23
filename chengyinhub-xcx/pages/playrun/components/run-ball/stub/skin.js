'use strict'
// 替身：playrun/skins/ 到了以后换掉。颜色只写在这一处，值取自原型（各主题各配色故事页的 --ink、--bg）。
const INK = {
  stardust: { default: ['#F2F2F0', '#0A0A0A'], red: ['#FFF4F5', '#2A0E12'], yellow: ['#FFFBEF', '#2A2208'], blue: ['#F2F4EF', '#0E1914'], white: ['#111318', '#F5F6F8'] },
  paper: { default: ['#EEE6D2', '#1C1A18'], red: ['#2A2420', '#F2EAD8'], yellow: ['#2E2416', '#E4D0A6'], blue: ['#1E140A', '#D2B286'], white: ['#1F1C18', '#F4F0E6'] },
  survival: { default: ['#E4E7E9', '#0E1012'], red: ['#F3E3E0', '#1C0A0A'], yellow: ['#FFF2DC', '#2A1D0C'], blue: ['#EAF0E6', '#111A14'], white: ['#14202B', '#E3E9EE'] },
  cyber: { default: ['#ECEBE4', '#0B0B0F'], red: ['#FFF1EC', '#2A2442'], yellow: ['#FFEBDD', '#2A1712'], blue: ['#EEF2F6', '#1C2128'], white: ['#FFFFFF', '#1A2230'] },
}
const COL = { hp: '#ff453a', sta: '#ffb800' }
const TUBE = '#5b616e', CORE = '#ffffff', EDGE = '#fff8ea'   // 没亮的灯管、灯芯、撕纸的白边

function skin(look, pal) {
  const L = INK[look] ? look : 'stardust'
  const p = INK[L][pal] || INK[L].default
  return { look: L, ink: p[0], bg: p[1], col: COL, tube: TUBE, core: CORE, edge: EDGE }
}
// 宠物替身的色块和气泡（原型气泡：白底、近黑字、16px）
const PET = { pet: 'background:#8a8f9c;color:#ffffff;font-size:14px', bub: 'background:#ffffff;color:#111111;font-size:16px' }
module.exports = { skin, INK, COL, PET }
