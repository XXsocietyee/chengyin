'use strict'
// 掷骰的纸本章节门：字写完停着给人看，纸上的灯影慢慢走，四条毛边轻轻起伏。画在字底下那块画布上，字、印、排版都不动。
// 一层灯晕、一层压边，都是时刻的函数，不记东西、不建图
const TAU = Math.PI * 2, IN = 900   // 门淡进来的时候一起亮起来
/** 灯心走到哪：两条慢的正弦叠着，不来回重样。[横几成, 竖几成, 多亮] */
const lamp = (t) => { const s = t / 1000; return [.5 + .20 * Math.sin(s * TAU / 9) + .06 * Math.sin(s * TAU / 5.3 + 1), .40 + .09 * Math.sin(s * TAU / 7 + 2), 1 + .10 * Math.sin(s * TAU / 3.1)] }
/** 第 i 条边上第 u 处（0～1）往里翘多少（390 宽的稿） */
const edge = (i, u, t) => { const s = t / 1000; return 13 + 4.5 * Math.sin(u * 7 + i * 1.9 + s * TAU / 4.2) + 2.5 * Math.sin(u * 17 + i * 3.1 - s * TAU / 2.9) + 1.2 * Math.sin(u * 53 + i) }
/** dark：深纸（乌金笺）灯是暖的、边是亮的一线；浅纸灯是白的、边是影子 */
function draw(x, W, H, S, t, dark) {
  const [a, b, k] = lamp(t), on = Math.max(0, Math.min(1, t / IN)), r = Math.max(W, H) * .62, g = x.createRadialGradient(W * a, H * b, 0, W * a, H * b, r), c = dark ? '255,236,208' : '255,255,248', p = (dark ? .12 : .34) * k * on   /* ds-ok 灯的颜色 */
  x.save(); x.globalAlpha = 1
  g.addColorStop(0, `rgba(${c},${p.toFixed(4)})`); g.addColorStop(.45, `rgba(${c},${(p * .42).toFixed(4)})`); g.addColorStop(1, `rgba(${c},0)`)   /* ds-ok */
  x.fillStyle = g; x.fillRect(0, 0, W, H)
  const N = 26, side = [(u, d) => [d, u * H], (u, d) => [u * W, H - d], (u, d) => [W - d, (1 - u) * H], (u, d) => [(1 - u) * W, d]]
  x.fillStyle = `rgba(${dark ? '0,0,0' : '74,52,30'},${((dark ? .13 : .05) * on).toFixed(4)})`   /* ds-ok 边上压下去的一圈 */
  for (let z = 0; z < 2; z += 1) { x.beginPath(); side.forEach((at, i) => { for (let n = 0; n <= N; n += 1) { const u = n / N, q = at(u, edge(i, u, t) * S * (1 + z * .7)); if (i || n) x.lineTo(q[0], q[1]); else x.moveTo(q[0], q[1]) } }); x.closePath(); x.moveTo(0, 0); x.lineTo(W, 0); x.lineTo(W, H); x.lineTo(0, H); x.closePath(); x.fill('evenodd') }
  x.restore()
}
module.exports = { lamp, edge, draw, IN }
