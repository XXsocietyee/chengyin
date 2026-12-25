'use strict'
// 自己编的一条线路：没有真地名、真坐标。清单、站点、片子的 camera 数，形状和线上那份一样。
const N = 6, FRAMES = 60, BASE = 'https://web/maps/'
const clamp = (v) => Math.max(0, Math.min(1, v))
/** 路线在末格上的样子：一条弯线，40 个点 */
const road = Array.from({ length: 41 }, (_, i) => [+(0.5 + 0.17 * Math.sin(i / 40 * 5)).toFixed(4), +(0.77 - i / 40 * 0.6).toFixed(4)])
const at = Array.from({ length: N }, (_, i) => i * 8), len = 40 * 30
/** 第 f 格：镜头从第一站拉远到看见全程 */
function shot(f) {
  const u = f / (FRAMES - 1), z = 1 + 3 * (1 - u) * (1 - u), c = [road[0][0] * (1 - u) + 0.5 * u, road[0][1] * (1 - u) + 0.5 * u]
  const put = (p) => [+clamp(0.5 + (p[0] - c[0]) * z).toFixed(4), +clamp(0.5 + (p[1] - c[1]) * z).toFixed(4)]
  return { f, route: road.map(put), stops: at.map((i) => put(road[i])) }
}
const camera = (n = N) => ({ attr: '© OpenStreetMap 贡献者', fps: 30, frames: FRAMES, size: [1080, 2340], len, stopAt: at.slice(0, n).map((i) => i * 30), routeAt: road.map((_, i) => i * 30), cam: Array.from({ length: FRAMES }, (_, f) => shot(f)).map((s) => ({ ...s, stops: s.stops.slice(0, n) })) })
const FILM = { video: 'a-film.mp4', first: 'a-first.jpg', last: 'a-last.jpg', map: 'a-map.jpg', camera: 'a-camera.json' }
/** 清单：一张 1000×1800 的图，站点落在线上。经纬度从 0.001 起，海里 */
const Z = 17, X0 = 16777216, Y0 = 16770000, ll = (x, y) => { const n = 256 * Math.pow(2, Z), k = Math.PI - 2 * Math.PI * (y + Y0) / n; return { lng: (x + X0) / n * 360 - 180, lat: 180 / Math.PI * Math.atan(Math.sinh(k)) } }
const path = road.map((p) => [Math.round(p[0] * 1000), Math.round(p[1] * 1800)])
const manifest = (film = { 'paper-blue': FILM }) => ({ W: 1000, H: 1800, z: Z, x0: X0, y0: Y0, km: 1.2, path, stops: at.map((i) => [path[i][0], path[i][1], i]), film })
/** 片子自己的清单：五样都是整条地址，和线路清单不在一处 */
const FILM_BASE = 'https://web/film/', filmList = () => ({ film: { 'paper-blue': Object.fromEntries(Object.entries(FILM).map(([k, n]) => [k, BASE + n])) } })
const NAMES = ['旧书铺', '修表摊', '茶水间', '晒谷场', '小码头', '钟楼下']
const nodes = (n = N) => at.slice(0, n).map((i, k) => ({ nodeId: k + 1, name: `${k + 1} · ${NAMES[k]}`, chapterId: 1, done: true, doneAt: k + 1, imgUrl: k === 3 ? '' : `https://web/pic/${k}.jpg`, ...ll(path[i][0], path[i][1]) }))
module.exports = { N, FRAMES, BASE, FILM, FILM_BASE, filmList, road, at, shot, camera, manifest, nodes, ll }
