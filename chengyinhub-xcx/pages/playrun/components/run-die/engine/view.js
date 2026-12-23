/* 镜头。世界：x 向右，y 向上，z 朝自己（越远越负）；眼睛高 9.6，平视，地平线在屏幕 hz 那一行。照原型 play3d.js 54、72、124 行。
   dz 往前压、dx 往旁边挪，随时可以改，下一帧就跟上。 */
const EYE = 9.6, NEAR = 1, FAR = 300;
function createView(W, H) {
  const v = {
    W, H, f: 0, hz: 0, dz: 0, dx: 0,
    size(w, h) { v.W = w; v.H = h; v.f = 603 * Math.max(.72, h / 844); v.hz = v.Y(.1); },
    Y: r => 200 + (v.H - 350) * r,                                   // 画里从上到下的第几成，换成屏幕 y
    proj(x, y, z) { const d = Math.max(.01, -z - v.dz), k = v.f / d; return {x: v.W / 2 + (x - v.dx) * k, y: v.hz + (EYE - y) * k}; },
    dist: y => EYE * v.f / Math.max(8, y - v.hz),                    // 地上这一行离镜头多远
    ground: (d, x) => [v.dx + (x || 0), 0, -v.dz - d],               // 镜头前面 d 远、偏右 x 的那块地
    eye: () => [v.dx, EYE, -v.dz],
    /* 投影 × 镜头，列优先，直接给着色器的 vp */
    matrix(o) {
      const a = 2 * v.f / v.W, b = 2 * v.f / v.H, s = 1 - 2 * v.hz / v.H, c = -(FAR + NEAR) / (FAR - NEAR), d = -2 * FAR * NEAR / (FAR - NEAR), m = o || new Float32Array(16);
      m[0] = a; m[1] = 0; m[2] = 0; m[3] = 0; m[4] = 0; m[5] = b; m[6] = 0; m[7] = 0; m[8] = 0; m[9] = -s; m[10] = c; m[11] = -1;
      m[12] = -a * v.dx; m[13] = -b * EYE - s * v.dz; m[14] = c * v.dz + d; m[15] = -v.dz;
      return m;
    }
  };
  v.size(W, H);
  return v;
}
module.exports = {createView, EYE};
