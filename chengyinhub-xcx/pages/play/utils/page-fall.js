'use strict'
// 进掷骰:正在读的那一页绕着底边倒下去,变成地面;掷完再立起来(原型 stage.js 88-119)。
// p:0 立着,1 倒平。WebView 由 page-fall.wxs 逐帧画,Skyline 由 fallUpdater 画;三份式子一样,tests/playrun/m7-h 逐点对拍。
// 透视写在自己的 transform 里,不用给外层加样式:先挪到地平线,做透视,再挪回来,最后绕底边转。
const DOWN = 560
const UP = 520
const TITLE = 280   // 换成新的一页时:标题先到,过这么久正文才写
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x)
const io = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2)
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }

/** 倒了几度 */
function angle(look, p) {
  if (look === 'stardust') return 90 * io(p)
  if (look === 'survival') return p < 0.58 ? 90 * Math.pow(p / 0.58, 2) : 90
  if (look === 'cyber') return 90 * io(Math.min(1, Math.round(p * 7) / 7))
  return p < 0.74 ? 90 * Math.pow(p / 0.74, 2.4) : 90 - 5 * Math.sin((p - 0.74) / 0.26 * Math.PI) * (1 - p) * 3
}
/** 字还剩多少 */
function ink(look, p) {
  if (look === 'stardust') return 1 - sm(0.35, 0.95, p)
  if (look === 'survival') return 1 - sm(0.8, 1, p)
  if (look === 'cyber') return 1 - sm(0.85, 1, p)
  return 1 - sm(0.62, 1, p)
}
/** 地平线离屏顶多少、焦距多少。和掷骰画布同一套镜头(dice 接口第 2 节);两边对不上,地面就会跳一下 */
const lens = (H) => ({ hz: 200 + (H - 350) * 0.1, f: 603 * Math.max(0.72, H / 844) })
const turn = (deg, H, hz, f) => `translateY(${(hz - H).toFixed(1)}px) perspective(${f.toFixed(1)}px) translateY(${(H - hz).toFixed(1)}px) rotateX(${deg.toFixed(2)}deg)`

/** Skyline。g = { p, H, hz, f, v } 都是共享变量,v 是这一页收起了多少(0 露着,1 收起):动画每一帧都写透明度,只写在行内会被它盖回去,立到一半要收起就收不掉(12-24 真机)。遮罩抠不出形,末世的化边、城市的收条在这里只剩角度和淡出 */
function fallUpdater(g, look) {
  const { p, H, hz, f } = g, v = g.v || { value: 0 }
  const kind = look === 'stardust' ? 0 : look === 'survival' ? 2 : look === 'cyber' ? 3 : 1
  return () => {
    'worklet'
    const q = p.value, hid = v.value
    if (q <= 0.001) return { transform: 'none', opacity: 1 - hid, filter: 'none' }
    const ease = (t) => { 'worklet'; return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2 }
    const step = (a, b) => { 'worklet'; const t = Math.min(Math.max((q - a) / (b - a), 0), 1); return t * t * (3 - 2 * t) }
    let deg = 0
    let left = 0
    if (kind === 0) { deg = 90 * ease(q); left = 1 - step(0.35, 0.95) }
    else if (kind === 2) { deg = q < 0.58 ? 90 * Math.pow(q / 0.58, 2) : 90; left = 1 - step(0.8, 1) }
    else if (kind === 3) { deg = 90 * ease(Math.min(1, Math.round(q * 7) / 7)); left = 1 - step(0.85, 1) }
    else { deg = q < 0.74 ? 90 * Math.pow(q / 0.74, 2.4) : 90 - 5 * Math.sin((q - 0.74) / 0.26 * Math.PI) * (1 - q) * 3; left = 1 - step(0.62, 1) }
    const up = (hz.value - H.value).toFixed(1)
    const back = (H.value - hz.value).toFixed(1)
    return {
      transform: 'translateY(' + up + 'px) perspective(' + f.value.toFixed(1) + 'px) translateY(' + back + 'px) rotateX(' + deg.toFixed(2) + 'deg)',
      opacity: left * (1 - hid),
      filter: kind === 0 && q > 0.02 && q < 0.99 ? 'blur(' + (q * q * 5).toFixed(1) + 'px)' : 'none',
    }
  }
}
module.exports = { DOWN, UP, TITLE, angle, ink, lens, turn, fallUpdater }
