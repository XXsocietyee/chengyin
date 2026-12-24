'use strict'
// 故事页上原来用遮罩图画的几颗图标（cy-icon）。Skyline 里遮罩图还没到的那几格会先露出整块底色，这里换成先上好色的图：没到就什么都不画。
// 形状和 components/cy/icon/icons.wxss 同一组路径；颜色照它们在故事页上的样子。只有开了掷骰、跑在 Skyline 上才有，别处还是 cy-icon。
const P = {
  check: 'M15 10L11 14L9 12M12 21C7.02944 21 3 16.9706 3 12C3 7.02944 7.02944 3 12 3C16.9706 3 21 7.02944 21 12C21 16.9706 16.9706 21 12 21Z',
  more: [17, 11, 5].map((x) => `M${x} 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0Z`).join(''),
  back: 'M15 19L8 12L15 5',
  go: 'M9 5L16 12L9 19',
  flag: 'M4 21V15.6871M4 15.6871C9.81818 11.1377 14.1818 20.2363 20 15.6869V4.31347C14.1818 8.86284 9.81818 -0.236103 4 4.31327V15.6871Z',
  play: 'M9 5.5L19 12L9 18.5V5.5Z',
}
const pic = (d, hex) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none'><path d='${d}' stroke='${hex}' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/></svg>`)
const lum = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255].reduce((s, v, i) => s + [0.2126, 0.7152, 0.0722][i] * (v / 255 <= 0.03928 ? v / 255 / 12.92 : Math.pow((v / 255 + 0.055) / 1.055, 2.4)), 0) }

/** c 是这套外观的 { a 主色, ink 字色, bg 底色 }（pages/play/utils/look-colors.js）；solid = 圆钮是实心的字色（深纸那套），图标反过来用底色 */
function icons(c, solid) {
  const on = lum(c.a) > 0.179 ? '#0B0B0C' : '#FFFFFF', white = '#FFFFFF'   /* ds-ok 同 look-tokens.wxss 的 --lk-on-a */
  return { more: pic(P.more, solid ? c.bg : c.ink), play: pic(P.play, c.ink), ok: pic(P.check, on), tick: pic(P.check, c.bg), back: pic(P.back, c.bg), flag: pic(P.flag, white), go: pic(P.go, white) }
}
module.exports = { icons }
