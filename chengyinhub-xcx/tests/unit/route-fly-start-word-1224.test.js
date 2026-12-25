'use strict'
// 开了掷骰的路线图，窄屏上「起点」「终点」两个字不许被屏沿切掉。路线是假后端那组坐标；四种屏宽、四套外观、快慢两遍逐格量。
const test = require('node:test'), assert = require('node:assert/strict'), path = require('path')
const X = path.join(__dirname, '../..'), dir = path.join(X, 'pages/playkit/components/route-fly'), RF = require(path.join(dir, 'timeline.js')), LAY = require(path.join(X, 'pages/play/utils/route-fly.js'))
const { beside, opening, move, PIN, FLAG } = require(path.join(dir, 'beside.js'))
const ROAD = LAY.layoutFromCoords(Array.from({ length: 8 }, (_, i) => [0.001 + (i % 3) * 0.0011, 0.001 + i * 0.0009]))
// 字那一块，从线上那一点量（index.wxss 的 .s-* / .f-*）
const START = { b: [-19, 13, 19, 33], r: [13, -10, 51, 10], l: [-51, -10, -13, 10], br: [7, 13, 45, 33], bl: [-45, 13, -7, 33] }
const END = { r: [4, -21, 42, -1], l: [-42, -21, -4, -1], ru: [0, -66, 38, -46], lu: [-38, -66, 0, -46] }
const SIZES = [[320, 568], [360, 780], [390, 844], [430, 932]], LOOKS = ['stardust', 'cyber', 'paper', 'survival'], STEP = 16, SWEEP = 15   // 前后 15 格 = 240 毫秒

function walk(W, H, look, quick) {
  const tl = opening(ROAD, { W, H, quick }), side = beside(tl, ROAD, { W, H, top: 0.6, look }), pts = ROAD.stopPts
  const frames = []; for (let t = 0; t <= tl.T_END; t += STEP) { const cam = tl.frameAt(t).cam; frames.push(pts.map((q) => RF.project(cam, q, W, H, 0.6))) }
  const on = (p) => !!p && p.x >= 0 && p.x <= W && p.y >= 0 && p.y <= H
  /** 出屏的格数；镜头正把那一站甩出去、甩进来的格子不算 */
  const cut = (k, box) => frames.filter((f, i) => { for (let j = Math.max(0, i - SWEEP); j <= Math.min(frames.length - 1, i + SWEEP); j++) if (!on(frames[j][k])) return false; const r = move(box, f[k]); return r[0] < 4 || r[1] < 4 || r[2] > W - 4 || r[3] > H - 4 }).length
  /** 旗换到这一侧会不会盖到站号牌 */
  const covers = (s) => frames.some((f) => { const e = f[pts.length - 1]; if (!on(e)) return false; const a = move(FLAG[s], e); return f.slice(1, -1).some((p) => { if (!p) return false; const b = move(PIN[look] || PIN[''], p, 1.2); return Math.min(a[2], b[2]) > Math.max(a[0], b[0]) && Math.min(a[3], b[3]) > Math.max(a[1], b[1]) }) })
  return { side, cut, covers, last: pts.length - 1 }
}

for (const [W, H] of SIZES) {
  test(`${W} 宽：「起点」整个在屏里`, () => {
    for (const look of LOOKS) for (const quick of [true, false]) { const r = walk(W, H, look, quick); assert.equal(r.cut(0, START[r.side.start]), 0, `${look} ${quick ? '快' : '慢'} 起点在 ${r.side.start} 出屏`) }
  })
  test(`${W} 宽：「终点」整个在屏里；做不到只能是因为别的侧也出屏或会盖站号`, () => {
    for (const look of LOOKS) for (const quick of [true, false]) {
      const r = walk(W, H, look, quick), n = r.cut(r.last, END[r.side.flag]); if (!n) continue
      assert.ok(W < 390, `${W} ${look} ${quick ? '快' : '慢'} 终点在 ${r.side.flag} 出屏 ${n} 格`)
      for (const s in END) if (!r.cut(r.last, END[s])) assert.ok(r.covers(s), `${s} 那侧在屏里又不盖站号，该换过去`)
    }
  })
}
test('390 宽选哪一侧不变：起点在下，终点旗朝右、字在上', () => {
  for (const look of LOOKS) for (const quick of [true, false]) { const { side } = walk(390, 844, look, quick); assert.deepEqual([side.start, side.flag], ['b', 'ru']) }
})
