/* 假画布：图是假的，但记得每一笔从哪张图的哪一格来，测试才能自己反算画的是几 */
const assert = require('node:assert/strict'), {createFlat} = require('../engine/flat'), {makeFilm, restFilm} = require('../engine/film'), sheets = require('./sheets'), {createScene} = require('../../run-die/engine/scene'), D = require('../../run-die/engine/die'), G = require('../../run-die/test/fake');
const DT = 1000 / 60, flush = async (k = 8) => { for (let i = 0; i < k; i++) await null; };
function ctx(cv, tap) {
  let path = null;
  return new Proxy({}, {set: (o, k, v) => { o[k] = v; return true; }, get(o, k) {
    if (k in o) return o[k]; if (k === 'createRadialGradient') return () => ({addColorStop() {}});
    if (k === 'drawImage') return (im, ...a) => { cv.from = {name: im.name, x: a[0], y: a[1], src: im.from}; tap && tap({im, a, alpha: o.globalAlpha}); };
    if (k === 'getImageData') return (x, y, w, h) => ({data: new Uint8ClampedArray(w * h * 4).fill(255)}); if (k === 'measureText') return () => ({width: 60});
    if (k === 'fillText') return t => { cv.texts = (cv.texts || []).concat(t); }; void path; return () => {};
  }});
}
/* net(name) → {late 毫秒, fail, never}；live 是手上还留着的图 */
function paper(o, jobs, now, asked = [], draws = []) {
  const canvas = {width: 0, height: 0, getContext: k => k && k !== '2d' ? null : canvas.g || (canvas.g = ctx(canvas, d => draws.push(d)))};
  canvas.createImage = () => ({set src(name) { if (!name) { this.width = this.height = 0; return; } /* 还掉了 */ asked.push(name); const r = o.net ? o.net(name) || {} : {}, m = /^(loop|land|face|ground)/.exec(name)[1]; this.name = name; this.width = 2048; this.height = m === 'loop' ? 1024 : 768; if (r.never) return; const end = () => r.fail ? this.onerror() : this.onload(); r.late ? jobs.push([now() + r.late, end]) : Promise.resolve().then(end); }});
  return canvas;
}
const small = (w, h) => { const c = {width: w, height: h}; c.getContext = () => ctx(c); return c; };
/* 最后一帧画的是几：看这一格从哪张图的第几格抠来，按出图脚本里排格子的顺序反算，不看播放自己报的；没有图就看代码画的那颗朝人的面 */
function face(B) {
  const d = B.drawn; if (!d.cv) return d.num; const f = d.cv.from.src || d.cv.from, i = f.y / 256 * 8 + f.x / 256;
  if (/luck/.test(f.name)) return [1, 1, 2, 1, 2, 3, 1, 2, 3, 4, 1, 2, 3, 4, 5][i]; if (/wait/.test(f.name)) return [20, 1, 2, 3, 4, 'cap'][i]; return i + 1;
}
function world(o = {}) {
  const clock = G.clock(), jobs = [], asked = [], draws = []; let t = 0; const canvas = paper(o, jobs, () => t, asked, draws);
  const S = createFlat({canvas, W: 390, H: 844, dpr: 2, look: 'stardust', pal: 'default', clock, canvas2d: small, film: o.none ? null : {manifest: o.manifest || sheets.manifest('stardust', 'default'), base: ''}, reduced: o.reduced});
  const W = {S, clock, asked, draws, canvas, async tick(ms, each) { for (let q = 0; q < ms - 1e-6; q += DT) { t += DT; for (let i = 0; i < jobs.length; i++) if (jobs[i][0] <= t) jobs.splice(i--, 1)[0][1](); draws.length = 0; S.tick(DT); await flush(); assert.ok(S.art.inUse <= 3, '同时在用 ' + S.art.inUse); each && each(q); } },
    async until(p, max = 12000) { let r, ok = false, q = 0; p.then(v => { r = v; ok = true; }); await flush(); while (!ok && q < max) { await W.tick(DT); q += DT; } assert.ok(ok, '没等到'); return {r, t: q}; },
    face};
  return W;
}
const seeded = s => () => { s = s * 16807 % 2147483647; return s / 2147483647; };
module.exports = {paper, small, face, assert, world, flush, DT, makeFilm, restFilm, sheets, seeded, createScene, D, G};
