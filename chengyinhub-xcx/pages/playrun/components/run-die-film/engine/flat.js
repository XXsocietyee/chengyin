/* 放图那颗骰子的场景：样子和 run-die 的 createScene 一样，只是画在二维画布上，gl 是 null。
   layer 多认一个 draw2d(ctx, view)，和可省的 far()（世界 z，同一层里远的先画）。另收 film: {manifest, base}；没给就只有代码画的那颗。 */
const {createScene} = require('../../run-die/engine/scene');
const {sizeCanvas, freeCanvas} = require('../../../core/canvas.js');
const {dieLook} = require('../../../skins/index.js');
const {rgb} = require('../../../skins/color.js');
const {createArt} = require('./art');

function createFlat(o) {
  const {canvas, film} = o, S = createScene({...o, canvas: null}), list = [], add = S.add, remove = S.remove, size = S.resize, tick = S.tick, free = S.free;
  let g = null, off = false; try { g = canvas && canvas.getContext('2d') || null; } catch (e) { g = null; }
  S.film = true; S.rgb = c => rgb(c).join(','); S.tint = dieLook(o.look, o.pal);
  S.art = createArt({canvas, canvas2d: o.canvas2d, manifest: film && film.manifest, base: film && film.base, key: o.look + '-' + o.pal});
  S.add = l => { if (!list.includes(l)) list.push(l); return add(l); };
  S.remove = l => { const i = list.indexOf(l); if (i >= 0) list.splice(i, 1); remove(l); };
  S.resize = (w, h, d) => { size(w, h, d); if (canvas) S.dpr = sizeCanvas(canvas, w, h, d || o.dpr || 1); };
  S.draw = () => { if (!g || off) return; g.setTransform(S.dpr, 0, 0, S.dpr, 0, 0); g.clearRect(0, 0, S.view.W, S.view.H); list.filter(l => l.draw2d).sort((a, b) => (a.z || 0) - (b.z || 0) || (a.far && b.far ? a.far() - b.far() : 0)).forEach(l => l.draw2d(g, S.view)); };
  let napping = false; S.nap = on => { if (off || !canvas || !!on === napping) return; napping = !!on; if (on) freeCanvas(canvas); else { S.resize(S.view.W, S.view.H); S.draw(); } };
  S.tick = ms => { S.art.tick(ms); tick(ms); };
  S.free = () => { if (off) return; free(); off = true; list.length = 0; S.art.free(); freeCanvas(canvas); };
  S.resize(o.W, o.H, o.dpr);
  return S;
}
module.exports = {createFlat};
