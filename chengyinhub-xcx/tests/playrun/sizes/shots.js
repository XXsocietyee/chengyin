'use strict';
// 某一刻的截图：再走一遍，走到那一刻真的画出来、停下来拍。
const { launch, openPage, setup, SIZE } = require('./run.js');
/** list：[{q, look, w, trip, at, shot 第几下}] → 每个加上 png */
async function shots(list, proto, { back = true, n = 3, each } = {}) {
  const { back: bg } = require('../m5-0/back.js'), srv = await setup(proto), todo = list.slice();
  await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => {
    const b = await launch();
    for (let j = todo.shift(); j; j = todo.shift()) {
      const p = await openPage(b, srv.url, 2); await p.setViewportSize({ width: j.w, height: SIZE[j.w] });
      if (back) await p.evaluate(bg(j.look, 'default'));
      const hit = new Promise((ok) => { p.exposeFunction('STOP', async () => { j.png = await p.screenshot({ clip: { x: 0, y: 0, width: j.w, height: SIZE[j.w] } }); ok(); }).then(() => p.evaluate(([q, l, w, h, t, at, k]) => { { const G = WebGLRenderingContext.prototype, d = G.drawArrays, f = G.bindFramebuffer; G.bindFramebuffer = function (a, b2) { this.off = b2; f.call(this, a, b2); }; G.drawArrays = function (...a) { const was = window.FAST; if (this.off) window.FAST = false; d.apply(this, a); window.FAST = was; }; } const o = { shoot: { at, n: k }, edit() {} }, wait = setInterval(() => { const ph = document.getElementById('phone'); if (window.BACK && ph.firstChild) { clearInterval(wait); window.BACK(ph); } }, 0); return window.WALK(q, l, w, h, t, o); }, [j.q, j.look, j.w, SIZE[j.w], j.trip || 0, j.at, j.shot || 0])).then(ok, (e) => { if (!j.png) j.err = e.message; ok(); }); });
      await hit; await p.close().catch(() => null); if (each) each(j);
    }
    await b.close();
  }));
  srv.close(); return list;
}
module.exports = { shots };
if (require.main === module) {   // node shots.js 目录 原型 "1 paper 320 答错 2 [趟]" …
  const fs = require('fs'), path = require('path'), { load } = require('./run.js'), [dir, proto, ...L] = process.argv.slice(2), Q = load(); fs.mkdirSync(dir, { recursive: true });
  shots(L.map((s) => { const [id, look, w, at, shot, trip] = s.split(' '); return { q: Q.find((q) => q.id === Number(id)), look, w: Number(w), at, shot: Number(shot || 0), trip: Number(trip || 0) }; }), proto).then((r) => r.forEach((j) => { if (j.err) console.log('✗', j.q.id, j.err); if (j.png) fs.writeFileSync(path.join(dir, `${j.q.id}-${j.look}-${j.w}-${j.at}-${j.shot}.png`), j.png); }));
}
