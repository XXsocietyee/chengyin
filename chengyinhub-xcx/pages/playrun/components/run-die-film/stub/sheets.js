/* 真图没到以前的替身：照约定的格式现画色块骰子。只给 demo 和测试用，不进小程序包。 */
const {qm, qa, qn, nrm, ease} = require('../../run-die/engine/geom'), {drawDie, rest} = require('../engine/plain'), {dieLook} = require('../../../skins/index.js'), {mix} = require('../../../skins/color.js');
const CELL = 256, LOOP = 36, LAND = 24, COLS = 8, AX = nrm([.86, .32, .4]), FILL = .86;

const clip = (name, frames) => ({sheets: [name], frames, cols: COLS});
const VARS = ['', '-ok', '-no', '-crit', '-luck1', '-luck2', '-luck3', '-luck4', '-luck5'];
function manifest(look, pal) {
  const set = {loop: clip('loop-0.webp', LOOP), land: {}};
  for (let n = 1; n <= 20; n++) set.land[n] = clip(`land-${n}.webp`, LAND);
  VARS.forEach(v => { const f = set['face' + v] = {}; for (let n = 1; n <= 20; n++) f[n] = {sheet: `face${v}.webp`, index: n - 1}; });
  set['face-luck5'].cap = {sheet: 'face-luck5.webp', index: 20};
  return {cell: CELL, fps: 30, sets: {[`${look}-${pal}`]: set}};
}
const slerp = (a, b, u) => { const s = a.reduce((q, v, i) => q + v * b[i], 0) < 0 ? -1 : 1; return qn(a.map((v, i) => v + (b[i] * s - v) * u)); };
const Q0 = rest(20), turn = i => qm(qa(AX, i / LOOP * 2 * Math.PI), Q0);
/* 落定：先照 loop 的快慢接着转，越转越慢，最后正好是 n 朝人 */
const landing = (n, i) => { const u = i / (LAND - 1); return slerp(turn(LAND * (u - u * u * u / 3)), rest(n), ease(u)); };

/* 在 canvas 上画出某一张。make(w, h) 给一块画布 */
function draw(make, look, pal, name) {
  const T = dieLook(look, pal), m = /^(loop|land|face)(?:-(\w+))?/.exec(name), v = m[2] || '', count = m[1] === 'loop' ? LOOP : m[1] === 'land' ? LAND : 21, cols = COLS, cv = make(cols * CELL, Math.ceil(count / cols) * CELL), g = cv.getContext('2d');
  const tone = v === 'ok' ? T.ok : v === 'no' ? T.no : v === 'crit' ? T.crit : null, L = /^luck/.test(v) ? +v.slice(4) : 0, c = {base: tone ? mix(T.base, tone, .4) : T.base, ink: T.ink, edge: tone || T.edge, tone: L ? f => f <= L ? T.luck[L - 1] : null : null};
  for (let i = 0; i < count; i++) { g.save(); g.translate((i % cols + .5) * CELL, (Math.floor(i / cols) + .5) * CELL); g.scale(CELL / 2 * FILL, CELL / 2 * FILL); drawDie(g, m[1] === 'loop' ? turn(i) : m[1] === 'land' ? landing(+v, i) : rest(i === 20 ? 'cap' : i + 1), c); g.restore(); }
  return cv;
}
module.exports = {manifest, draw, CELL, LOOP, LAND, COLS, landing, turn};
