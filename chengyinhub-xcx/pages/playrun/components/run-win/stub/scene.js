/* 替身：骰子组的 run-die/engine/scene.js 到了就换掉。形状照 dice-iface 第 2、3 节，只有够输赢这一段跑起来的部分。 */
function makeView(W, H, o) {
  const v = { W, H, f: 603 * H / 844, hz: 200 + (H - 350) * .1, dz: 0, dx: 0 }; Object.assign(v, o || {});
  v.dist = y => 9.6 * v.f / Math.max(8, y - v.hz); v.ground = (d, x) => [v.dx + x, 0, -(v.dz + d)]; v.proj = (x, y, z) => { const D = Math.max(.5, -z - v.dz); return { x: v.W / 2 + (x - v.dx) * v.f / D, y: v.hz + (9.6 - y) * v.f / D }; }; return v;
}
function createScene(o) {
  const cv = o.canvas, k = Math.min(o.dpr || 1, 1365 / Math.max(o.W, o.H)); let gl = o.gl || null;
  if (cv && !gl) { cv.width = Math.round(o.W * k); cv.height = Math.round(o.H * k); gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true, preserveDrawingBuffer: !!o.keep }); }
  const L = [], clock = o.clock; let raf = 0, on = false, lt = 0;
  const s = { gl, view: makeView(o.W, o.H, o.view), look: o.look, pal: o.pal, reduced: !!o.reduced, clock, layers: L,
    add(l) { L.push(l); L.sort((a, b) => a.z - b.z); return l; }, remove(l) { const i = L.indexOf(l); if (i >= 0) L.splice(i, 1); },
    tick(ms) { const t = clock.now(); L.slice().forEach(l => l.step(ms / 1000, t)); s.paint(); },
    paint() { if (!gl) return; gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight); gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); L.slice().forEach(l => l.draw(gl, s.view)); },
    start() { if (on) return; on = true; lt = clock.now(); const f = () => { if (!on) return; const n = clock.now(); s.tick(Math.min(50, n - lt)); lt = n; raf = clock.raf(f); }; raf = clock.raf(f); }, stop() { on = false; clock.caf(raf); },
    free() { s.stop(); L.slice().forEach(l => { s.remove(l); l.free(); }); } }; return s;
}
module.exports = { createScene, makeView };
