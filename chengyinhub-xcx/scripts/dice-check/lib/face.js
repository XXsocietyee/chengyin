'use strict'
/* 从最后一帧真正送进显卡的顶点和矩阵，独立反算朝人的是几号面。不调用骰子组的任何函数。
   依据：接口第 4 节「face 是最后真正朝人的那一面」；原型 die.js:27「正对着玩家的是侧面一圈里法线离地 19.47 度的那几面」，视线仰角 READ=.36。 */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.hypot(...a) || 1, unit = a => a.map(v => v / len(a))
const mul = (m, p) => [0, 1, 2].map(i => m[i] * p[0] + m[4 + i] * p[1] + m[8 + i] * p[2] + m[12 + i])
function read(cv, near) {
  if (!cv || !cv.die) return { why: '没抓到带 num 属性的骰子网格' }
  let best = null
  for (const d of cv.die) {
    const mk = Object.keys(d.u).find(k => /^(u_?)?model(Matrix)?$/i.test(k)) || Object.keys(d.u).find(k => /model/i.test(k) && !/view|proj/i.test(k) && d.u[k].length === 16), M = d.u[mk], pk = Object.keys(d.a).find(k => /pos/i.test(k))
    if (!M || M.length !== 16 || !pk) continue
    const c = [M[12], M[13], M[14]], off = near ? len(sub(c, near)) : 0; if (best && off >= best.off) continue; best = { d, M, c, off, P: d.a[pk], N: d.a.num }
  }
  if (!best) return { why: '找不到骰子的模型矩阵（名字里要有 model）' }
  const { d, M, c, P, N } = best, F = P.buf.data, G = N.buf.data, ps = (P.stride || P.size * 4) / 4, ns = (N.stride || N.size * 4) / 4, faces = {}
  for (let k = 0; k < d.n; k++) { const i = d.idx ? d.idx.data[k + d.idx.off / d.idx.data.BYTES_PER_ELEMENT] : d.first + k, n = Math.round(G[N.off / 4 + i * ns]); if (n < 1 || n > 20) continue; const o = P.off / 4 + i * ps, f = faces[n] = faces[n] || [0, 0, 0]; f[0] += F[o]; f[1] += F[o + 1]; f[2] += F[o + 2] }
  if (Object.keys(faces).length !== 20) return { why: '网格里只有 ' + Object.keys(faces).length + ' 个面有编号' }
  const e = [0, 9.6, 0], az = Math.atan2(e[0] - c[0], e[2] - c[2]), R = .36, eye = [Math.sin(az) * Math.cos(R), Math.sin(R), Math.cos(az) * Math.cos(R)], o0 = mul(M, [0, 0, 0])
  const l = Object.entries(faces).map(([n, v]) => [+n, dot(unit(sub(mul(M, v), o0)), eye)]).sort((a, b) => b[1] - a[1])
  const down = Math.min(...Object.values(faces).map(v => unit(sub(mul(M, v), o0))[1]))
  return { n: l[0][0], cos: l[0][1], margin: l[0][1] - l[1][1], flat: down < -.995, c, u: d.u }
}
module.exports = { read }
