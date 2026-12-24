/* 镜头。世界：x 向右，y 向上，z 朝自己（越远越负）；眼睛高 9.6，平视，地平线在屏幕 hz 那一行。照原型 play3d.js 54、72、124 行。
   dz 往前压、dx 往旁边挪，随时可以改，下一帧就跟上。bob：砸地那一下眼睛高低差多少，画面跟着一沉。 */
const EYE = 9.6, NEAR = 1, FAR = 300;
/* 手里那颗自己的镜头：正对着它，退到 PULL 倍远、视角跟着收窄，所以中心还在原处、一样大，只是不再上小下大。
   m 是场景那套，h = {p 骰子中心, u 用几成}；两套都按「中心那一点的 w 是 1」对齐再混，中间每一刻中心都不动 */
const PULL = 4;
function level(m, v, {p, u}) {
  const D = -p[2] - v.dz, e = [v.dx - p[0], EYE + v.bob - p[1], D], L = Math.hypot(...e), c = e.map(q => q / L), n = Math.hypot(c[0], c[2]), a = [c[2] / n, 0, -c[0] / n], b = [c[1] * a[2], c[2] * a[0] - c[0] * a[2], -c[1] * a[0]];
  const at = j => (m[j] * p[0] + m[4 + j] * p[1] + m[8 + j] * p[2] + m[12 + j]) / D, X = at(0), Y = at(1), kx = 2 * v.f / D / v.W, ky = 2 * v.f / D / v.H, C = m[10], d = m[14] - C * v.dz, dot = q => q[0] * p[0] + q[1] * p[1] + q[2] * p[2];
  for (let i = 0; i < 4; i++) {
    const w = i < 3 ? -c[i] / (PULL * L) : 1 + dot(c) / (PULL * L), x = i < 3 ? a[i] : -dot(a), y = i < 3 ? b[i] : -dot(b), t = [X * w + kx * x, Y * w + ky * y, -C * w + (i < 3 ? 0 : d / D), w];
    for (let j = 0; j < 4; j++) m[i * 4 + j] = m[i * 4 + j] / D * (1 - u) + t[j] * u;
  }
}
function createView(W, H) {
  const v = {
    W, H, f: 0, hz: 0, dz: 0, dx: 0, bob: 0,
    size(w, h) { v.W = w; v.H = h; v.f = 603 * Math.max(.72, h / 844); v.hz = v.Y(.1); },
    Y: r => 200 + (v.H - 350) * r,                                   // 画里从上到下的第几成，换成屏幕 y
    proj(x, y, z) { const d = Math.max(.01, -z - v.dz), k = v.f / d; return {x: v.W / 2 + (x - v.dx) * k, y: v.hz + (EYE + v.bob - y) * k}; },
    dist: y => EYE * v.f / Math.max(8, y - v.hz),                    // 地上这一行离镜头多远
    ground: (d, x) => [v.dx + (x || 0), 0, -v.dz - d],               // 镜头前面 d 远、偏右 x 的那块地
    eye: () => [v.dx, EYE + v.bob, -v.dz],
    /* 投影 × 镜头，列优先，直接给着色器的 vp。h：手里那颗自己的镜头，见 level */
    matrix(o, h) {
      const a = 2 * v.f / v.W, b = 2 * v.f / v.H, s = 1 - 2 * v.hz / v.H, c = -(FAR + NEAR) / (FAR - NEAR), d = -2 * FAR * NEAR / (FAR - NEAR), m = o || new Float32Array(16);
      m[0] = a; m[1] = 0; m[2] = 0; m[3] = 0; m[4] = 0; m[5] = b; m[6] = 0; m[7] = 0; m[8] = 0; m[9] = -s; m[10] = c; m[11] = -1;
      m[12] = -a * v.dx; m[13] = -b * (EYE + v.bob) - s * v.dz; m[14] = c * v.dz + d; m[15] = -v.dz; if (h && h.u) level(m, v, h);
      return m;
    }
  };
  v.size(W, H);
  return v;
}
module.exports = {createView, EYE, PULL};
