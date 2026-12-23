/* 镜头替身，照原型 play3d.js。形状同 run-die/engine/view.js */
'use strict';
const EYE = 9.6;
function createView(W, H) {
  const v = {
    W, H, f: 603 * Math.max(0.72, H / 844), hz: 0, dz: 0, dx: 0, Y: r => 200 + (H - 350) * r,
    proj(x, y, z) { const d = Math.max(0.01, -z - v.dz), k = v.f / d; return { x: W / 2 + (x - v.dx) * k, y: v.hz + (EYE - y) * k }; },
    dist: y => EYE * v.f / Math.max(8, y - v.hz), ground: (d, x) => [v.dx + (x || 0), 0, -v.dz - d]
  };
  v.hz = v.Y(0.1); return v;
}
module.exports = { createView, EYE };
