'use strict'
// 《最后一件失物》的八站。坐标是编的一小块格子路,不是任何真实路线;纬度挑在 1 图上像素 ≈ 0.5 米的地方,和网页样例的比例一样。
const NAMES = ['没有签的那一件', '洇开的两个字', '断成四截的带子', '登记簿上的四个人', '阁楼的箱子', '十一年', '隔着一条河', '天亮以前']
const Z = 17, N = 256 * Math.pow(2, Z), X0 = 27000000, Y0 = 8675818
/** 图上像素 → 经纬度(z17 墨卡托反算) */
const ll = (x, y) => ({ lng: (x + X0) / N * 360 - 180, lat: Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + Y0) / N))) * 180 / Math.PI })
/** 网页 cityLayout 的 path / stopPts → 烘好的路线清单(同线上 maps/<id>.json 的格式) */
const manifest = (L, more) => Object.assign({ W: L.W || 1600, H: L.H || 1600, x0: X0, y0: Y0, z: Z, km: 1.2, pr: 1, path: L.path.map((p) => [p.x, p.y]), stops: L.stopPts.map((s) => [s.x, s.y, s.k]), img: { dark: 'd.png', light: 'l.png', flat: { dark: 'd.png', light: 'l.png' } } }, more)
/** 测试用的一条折线:先往上 400,再往右 400,再往上 400 …… 每站在折线中段 */
const GRID = (() => {
  const path = [{ x: 200, y: 1500 }], stopPts = [{ x: 200, y: 1500, k: 0 }]
  for (let i = 0; i < 8; i += 1) { const a = path[path.length - 1], b = { x: a.x, y: a.y - 80 }, c = { x: a.x + 160, y: a.y - 80 }; path.push(b, c); stopPts.push({ x: c.x, y: c.y, k: path.length - 1 }) }
  return { W: 1700, H: 1700, path, stopPts }
})()
/** 走完 done 站、正往下一站去的页面数据 */
function pageData(L, done) {
  const nodes = NAMES.map((name, i) => Object.assign({ nodeId: 9001 + i, name, address: '', done: i < done }, ll(L.stopPts[i + 1].x, L.stopPts[i + 1].y)))
  return { nodes, nextNode: nodes[done], lookOn: true, dice: { on: true }, fmNodes: nodes.map((n) => ({ nodeId: n.nodeId, lat: n.lat, lng: n.lng })), fmPolyline: [{ points: nodes.map((n) => ({ latitude: n.lat, longitude: n.lng })) }], fmPlayer: null, mapPopup: { show: false } }
}
module.exports = { NAMES, ll, manifest, GRID, pageData }
