/* 替身：pet 组的 run-ground 到了就换掉。记下每一条指令，自己只是一个色块加动作名。
   place({x, d}) 是较量那边的 pet-port 给的世界坐标：x 向右，d 离原点多远。 */
function makePet(view, o) {
  const s = { x: 0, d: 30, h: 190, act: 'idle', frame: -1, flip: false, dark: 0, rim: 0, color: '', log: [] }; Object.assign(s, o || {}); const tall = s.h / view.f * s.d, put = (n, a) => { s.log.push([n].concat(a)); };
  return { s, act(n, ms) { put('act', [n, ms]); s.act = n; s.frame = -1; s.flip = false; }, pose(n, f, q) { put('pose', [n, f, q]); s.act = n; s.frame = f; s.flip = !!(q && q.flip); }, place(p) { s.x = p.x; s.d = p.d; }, shade(q) { s.dark = q.dark; s.rim = q.rim; s.color = q.color; },
    box() { const D = s.d - view.dz, p = view.proj(s.x, 0, -s.d), h = tall * view.f / D; return { x: p.x, top: p.y - h, bottom: p.y, w: h * .98, h }; }, squash(v) { s.sq = v; }, lean() {}, hop(n) { put('hop', [n]); }, to() { return Promise.resolve(true); }, say() {}, hush() {} };
}
/* 从屏幕上的矩形反过来摆 */
function petAt(view, b) { const d = view.dist(b.bottom) + view.dz; return makePet(view, { d, x: view.dx + (b.x - view.W / 2) * (d - view.dz) / view.f, h: b.bottom - b.top }); }
module.exports = { makePet, petAt };
