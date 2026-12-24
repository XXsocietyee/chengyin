#!/usr/bin/env node
'use strict';
// 停住的那一格，同一处切 600×460 真实像素：左改前，中改后，右边是系统写的同一个字。一种题一张，四套外观四行。
//   node tests/playrun/sharp/shoot.js <改前的 chengyinhub-xcx> <放图的目录> [哪几种题]
const fs = require('fs'), path = require('path'), { LOOKS, KINDS, HERE, launch, open } = require('./open.js');
const [, , OLD, OUT, ONLY] = process.argv, W = 200, H = 460 / 3;
const PICK = () => {
  const k = SHOT.live.kid(), ph = document.querySelector('#phone').getBoundingClientRect(), top = (s) => document.querySelector(s).getBoundingClientRect().top - ph.top;
  if (k.scene) { const { g, S } = k.scene, q = g.live()[0], p = g.pos(q); return { t: q.f.L[0][0], z: q.f.z, f: S.ff, w: S.w, x: p[0] - 90, y: p[1] - q.f.h / 2 + q.f.lh / 2 }; }
  if (k.m && k.m.z) { const r = k.m.z.runs.find((x) => x.k === 'o'), l = r.lines[0]; return { t: l.cs.map((c) => c.c).join(''), z: r.fs, f: k.pen.C.face, w: r.wt, x: l.x - 4, y: l.y + r.lh / 2 }; }
  if (k.m) { const r = k.m.g.rows[0], l = r.lines[0], c = k.pen.colors; return { t: l.t, z: l.z, f: l.big ? 'CyMaShan,"STKaiti",' + c.face : c.face, w: l.big ? 400 : 600, x: 34, y: r.cy }; }
  if (k.game) { const G = k.game.layout, s = k.game.model.g.s.find((v) => v.slot === 1); return { t: G.L[s.i][0], z: G.fs, f: G.C.face, w: 400, x: 24, y: s.y + G.h / 2 }; }
  if (k._e) { const { L } = k._e.model.G; return { t: L.rows[1].L[0], z: L.s, f: L.face, w: 500, x: L.rows[1].cx - 100, y: (L.rows[1].y0 + L.rows[1].y1) / 2 }; }
  if (k.play) { const { B } = k.play.state(), v = k.play.model.vs[0], c = B.cw / 2; return { t: k.play.model.char(v), z: B.ch / 2 * 0.9, f: 'CyMaShan,STKaiti,serif', w: 400, x: B.x + v.x / 2 + c / 2 - 100, y: B.y + (v.y + B.ch / 2) / 2, mid: 1 }; }
  if (k.r && k.r.m.g.R && k.r.m.home) { const r = k.r.m.home()[2]; return { x: r.x - 100, y: r.y + k.top }; }
  const e = document.querySelectorAll('.qm__key')[2].getBoundingClientRect(); return { t: '信写好了，', z: 17, f: getComputedStyle(document.querySelector('.qs')).fontFamily, w: 500, x: 24, y: e.top - ph.top + e.height / 2, top: top('.qm__cv') };
};
async function still(b, xcx, kind, look) {
  const s = await open(b, { xcx, kind, look });
  if (kind === 'spell') { await s.ask(() => { window.HOLD = 1; }); await s.go(1500, true); await s.ask(() => { const p = SHOT.live.kid().play, m = p.model; ['山', '上'].forEach((c) => p.tiles.tap(m.tiles.findIndex((x) => x.t === c))); }); await s.go(300); const c = await s.ask(() => { const p = SHOT.live.kid().play, { B } = p.state(); return p.model.vs.map((v) => [B.x + v.x / 2, B.y + v.y / 2, B.cw / 2, B.ch / 2]); });
    // 只抹第一格，不会交上去
    await s.down([c[0][0] + 4, c[0][1] + 6]); for (let i = 1; i <= 12; i += 1) await s.move([c[0][0] + c[0][2] * (i % 2 ? 0.94 : 0.04), c[0][1] + c[0][3] * (0.04 + 0.92 * i / 12)], 100, i < 8); await s.up(); }
  else await s.rest(['sorting', 'image'].includes(kind) ? 9000 : kind === 'story' ? 4200 : undefined);
  const big = () => s.ask(() => { const c = document.querySelector('.qs__kid canvas'); return c.width / c.clientWidth; });
  if (kind === 'story') await s.go(24000, true); if (kind === 'spell') for (let i = 0; i < 40; i += 1) await s.go(100); if (xcx === HERE) for (let i = 0; i < 20 && (await big()) < 2.9 && !(kind === 'choice' && look === 'stardust' && i > 3); i += 1) await s.go(300, kind !== 'spell');
  if (kind !== 'spell') await s.kick(); await s.go(200);
  const at = await s.ask(PICK), mem = (await s.ask(() => MEM())).reduce((n, x) => n + x.mb, 0), clip = { x: Math.max(0, Math.min(390 - W, at.x)), y: Math.round(at.y - H / 2), width: W, height: H }, pic = await s.pic(clip), k = await big();
  let sys = null; if (xcx === HERE && at.t) { await s.page.evaluate(async ([p, a, c]) => {
    const i = new Image(); i.src = 'data:image/png;base64,' + p; await i.decode(); const n = document.createElement('canvas'); n.width = i.width; n.height = i.height; const x = n.getContext('2d'); x.drawImage(i, 0, 0); const h0 = Math.round((a.y - c.y - a.z * 0.45) * 3), d = x.getImageData(0, h0, n.width, Math.round(a.z * 2.7)).data, L = []; for (let j = 0; j < d.length; j += 4) L.push([d[j] + d[j + 1] + d[j + 2], d[j], d[j + 1], d[j + 2]]);
    L.sort((u, v) => u[0] - v[0]); const m = L[L.length >> 1], lo = L[Math.floor(L.length * 0.03)], hi = L[Math.floor(L.length * 0.97)], ink = m[0] - lo[0] > hi[0] - m[0] ? lo : hi, e = document.createElement('div'); e.style.cssText = `position:fixed;z-index:99999;left:${c.x}px;top:${c.y}px;width:${c.width}px;height:${c.height}px;background:rgb(${m.slice(1)})`; e.innerHTML = `<div style="position:absolute;left:${a.mid ? 0 : Math.max(8, 100 - a.t.length * a.z / 2)}px;${a.mid ? 'width:100%;text-align:center;' : ''}top:${a.y - c.y - a.z * 0.7}px;white-space:nowrap;font-family:${a.f.replace(/"/g, '')};font-weight:${a.w};font-size:${a.z}px;line-height:1.4;color:rgb(${ink.slice(1)})">${a.t}</div>`; document.body.appendChild(e);
  }, [pic.toString('base64'), at, clip]); sys = await s.pic(clip); }
  await s.page.close(); return { pic, sys, mem, k };
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const jobs = (ONLY ? ONLY.split(',') : KINDS).slice(), size = {};
  await Promise.all([0, 1, 2].map(async () => { const b = await launch(); for (let kind; (kind = jobs.shift());) {
    const rows = []; for (const look of LOOKS) { const a = await still(b, path.resolve(OLD), kind, look), c = await still(b, HERE, kind, look); size[`${kind} ${look}`] = `${a.k.toFixed(2)} 倍 ${a.mem.toFixed(1)} MB → ${c.k.toFixed(2)} 倍 ${c.mem.toFixed(1)} MB（${(c.mem / a.mem).toFixed(2)}）`; rows.push([a.pic, c.pic, c.sys]); }
    const p = await b.newPage({ viewport: { width: 1808, height: 1852 } }), im = (x) => (x ? `<img src="data:image/png;base64,${x.toString('base64')}">` : '<i></i>'); await p.setContent(`<style>body{margin:0;background:#777;display:grid;grid-template-columns:repeat(3,600px);gap:4px}img,i{display:block;width:600px;height:460px}</style>${rows.map((r) => r.map(im).join('')).join('')}`); await p.evaluate(() => Promise.all([...document.images].map((x) => x.decode())));
    let q = 92; const f = path.join(OUT, `${kind}.jpg`); do { await p.screenshot({ path: f, type: 'jpeg', quality: q }); q -= 4; } while (fs.statSync(f).size > 490000 && q > 40); await p.close(); console.log(`${kind}.jpg`, Math.round(fs.statSync(f).size / 1000), 'KB');
  } await b.close(); }));
  Object.keys(size).sort().forEach((k) => console.log(k, size[k]));
})();
