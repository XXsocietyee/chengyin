/* 没有真图时的替身：清单就用出图那边的那一份，图按清单一格一格现画色块骰子。只给 demo 和测试用，不进小程序包。 */
const {qm, qa, qn, nrm, ease} = require('../../../run-die/engine/geom'), {drawDie, rest} = require('../../engine/plain'), {waitNum} = require('../../engine/art'), {dieLook} = require('../../../../skins/index.js'), {mix} = require('../../../../skins/color.js');
const book = require('../../../../../../../tools/run-die-film/manifest.json'), CELL = book.cell, AX = nrm([.86, .32, .4]);

const manifest = (look, pal) => { const key = `${look}-${pal}`; return JSON.parse(JSON.stringify({...book, sets: {[key]: book.sets[key]}})); };
const slerp = (a, b, u) => { const s = a.reduce((q, v, i) => q + v * b[i], 0) < 0 ? -1 : 1; return qn(a.map((v, i) => v + (b[i] * s - v) * u)); };
const Q0 = rest(20), LOOP = 30, LAND = 15, turn = i => qm(qa(AX, i / LOOP * 2 * Math.PI), Q0);
/* 落定：先照 loop 的快慢接着转，越转越慢，最后正好是 n 朝人 */
const landing = (n, i) => { const u = i / (LAND - 1); return slerp(turn(LAND * (u - u * u * u / 3)), rest(n), ease(u)); };

/* 在 canvas 上画出某一张。make(w, h) 给一块画布 */
function draw(make, look, pal, name) {
  const T = dieLook(look, pal), set = book.sets[`${look}-${pal}`], G = set.ground, cells = [], hop = a => (Math.pow(a, -.5) - 1) * 2, tint = c => ({base: mix(T.base, c, .4), ink: T.ink, edge: c}), base = {base: T.base, ink: T.ink, edge: T.edge};
  const lucky = (k, c) => ({...(c ? tint(c) : base), tone: k ? f => f <= k ? T.luck[k - 1] : null : null});
  if (name === 'loop.webp') for (let i = 0; i < LOOP; i++) cells[i] = [turn(i), base, hop(G.loop[i])];
  else if (/^land/.test(name)) for (let i = 0; i < LAND; i++) cells[i] = [landing(+/\d+/.exec(name)[0], i), base, hop(G.land[i])];
  else if (name !== 'ground.webp') Object.keys(set).filter(k => /^face/.test(k)).forEach(k => Object.keys(set[k]).forEach(n => { const s = set[k][n], L = /luck(\d)/.exec(k); if (s.sheet === name) cells[s.index] = [rest(k === 'face-wait' ? waitNum(n) : n), k === 'face-wait' ? lucky(+n) : L ? lucky(+L[1], T.lglow) : k === 'face-ok' ? tint(+n === 20 ? T.crit : T.ok) : k === 'face-no' ? tint(T.no) : base, 0]; }));
  const count = name === 'ground.webp' ? 7 : cells.length, cv = make(8 * CELL, Math.ceil(count / 8) * CELL), g = cv.getContext('2d'), r = CELL / 2 * book.fill, at = i => { g.save(); g.translate((i % 8 + .5) * CELL, (Math.floor(i / 8) + book.cy) * CELL); g.scale(r, r); };
  cells.forEach(([q, c, y], i) => { at(i); g.translate(0, -y * .92); drawDie(g, q, c); g.restore(); });
  if (name === 'ground.webp') Object.keys(G.index).forEach(k => { const c = {'face-ok': T.ok, 'face-no': T.no, crit: T.crit, luck: T.lglow, face: T.glow}[k]; at(G.index[k]); g.translate(0, .75); g.scale(1, .32); [[c, 1.4, .35], ['#000000', 1, .5]].forEach(([col, w, a]) => { if (!col) return; g.globalAlpha = a; g.fillStyle = col; g.beginPath(); g.arc(0, 0, w, 0, 7); g.fill(); }); g.restore(); });
  return cv;
}
module.exports = {manifest, draw, CELL, LOOP, LAND, landing, turn};
