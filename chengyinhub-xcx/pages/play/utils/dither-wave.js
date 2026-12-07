// 「答对」那一刻的抖点波(wave-2,gap_looks #17,原型 dither.js ditherWave,参考 inspora「dither waves」):
// 一圈有序抖动(4×4 Bayer)的彩色小方点,从按下的位置(默认题卡底部)向外扫过整块,橙 → 红 → 品红 → 紫 → 蓝,扫完就没了。
// 纯计算,可单测;画在 components/dither-wave 的 canvas 2d 上。降低动态不播(组件直接不跑)。
// 判定的 ✓ / ✗ 仍是 play-verdict(wave-2 默认「保留判定印」),这里只加这一道光。
var BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(function (v) { return (v + 0.5) / 16; });
var DUR_MS = 1050;
var CELL = 5;

/** 这一波要多大:从 (ox, oy) 到最远角的距离 + 波带宽。 */
function geometry(W, H, ox, oy) {
  var maxR = Math.max(Math.hypot(ox, oy), Math.hypot(W - ox, oy), Math.hypot(ox, H - oy), Math.hypot(W - ox, H - oy));
  return { maxR: maxR, bw: Math.max(90, maxR * 0.5) };
}

/** 第 t(0…1)帧要点亮的格子:[{ x, y, s, c }],c = CSS 颜色。 */
function frame(t, W, H, ox, oy) {
  var g = geometry(W, H, ox, oy), e = 1 - Math.pow(1 - t, 2.2), R = e * (g.maxR + g.bw), out = [];
  var cols = Math.ceil(W / CELL), rows = Math.ceil(H / CELL);
  for (var j = 0; j < rows; j++) {
    for (var i = 0; i < cols; i++) {
      var cx = i * CELL + CELL / 2, cy = j * CELL + CELL / 2, d = Math.hypot(cx - ox, cy - oy), u = (R - d) / g.bw;
      if (u <= 0 || u >= 1) continue;
      var k = Math.pow(Math.sin(u * Math.PI), 0.7) * (1 - t * 0.35);
      if (k <= BAYER4[(i & 3) + (j & 3) * 4]) continue;
      var hue = ((38 - u * 190 + Math.sin(cx * 0.01 + t * 3) * 14) % 360 + 360) % 360;
      out.push({ x: i * CELL, y: j * CELL, s: CELL - 1, c: u < 0.06 ? '#FFFFFF' : 'hsl(' + hue.toFixed(0) + ',96%,' + (58 + (1 - u) * 10).toFixed(0) + '%)' }); // ds-ok 原型抖点波色
    }
  }
  return out;
}

module.exports = { BAYER4: BAYER4, DUR_MS: DUR_MS, CELL: CELL, geometry: geometry, frame: frame };
