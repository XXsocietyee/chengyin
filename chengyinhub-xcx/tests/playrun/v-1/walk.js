#!/usr/bin/env node
'use strict';
// 多选、证据表的截图：故事页真背景 + 真外壳 + 真题组件，假时钟走到同一刻。没有网页可比，就看四套主题像不像一家的。
//   node chengyinhub-xcx/tests/playrun/v-1/walk.js multi out.jpg [--looks paper,cyber] [--pals default,blue] [--tags open,half,wrong@5300] [--w 390 --h 844] [--reduced] [--cell 195] [--wrap 5]
const fs = require('fs'), os = require('os'), path = require('path');
const { chromium } = require('playwright');
const { buildPage } = require('../../../scripts/dice-shot/page.js');
const { back } = require('../m5-0/back.js');
const XCX = path.resolve(__dirname, '../../..'), PROTO = path.resolve(process.env.PROTO || path.join(XCX, '../../proto')), SITE = path.join(PROTO, 'proto/run/site');
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf(k); return i < 0 ? d : A.splice(i, 2)[1]; }, flag = (k) => { const i = A.indexOf(k); if (i >= 0) A.splice(i, 1); return i >= 0; };
const looks = opt('--looks', 'stardust,survival,paper,cyber').split(','), pals = opt('--pals', 'default').split(','), W = +opt('--w', 390), H = +opt('--h', 844), cell = +opt('--cell', 195), reduced = flag('--reduced'), wrap = +opt('--wrap', 0);
const tags = opt('--tags', 'open@2800,half@5000,wrong@5300,wrong@7500,right@5900,right@10500').split(',');
const [names, out] = A;
const COMMON = () => {
  // 软件显卡画一帧要几百毫秒：不截的帧只记着不画，要截、要读像素时把最后一次画上
  const G = WebGLRenderingContext.prototype, draw = G.drawArrays, read = G.readPixels, all = new Set();
  G.drawArrays = function (...a) { if (this.getParameter(this.FRAMEBUFFER_BINDING)) { draw.apply(this, a); return; } this._last = a; all.add(this); };
  const now = (g) => { if (!g._last) return; draw.apply(g, g._last); }; G.readPixels = function (...a) { now(this); return read.apply(this, a); }; window.DRAW = () => all.forEach(now);
  window.PUMP = (ms) => document.getAnimations().forEach((a) => { try { if (a.playState === 'finished') return; if (a.playState !== 'paused') { a.pause(); a.currentTime = a.currentTime > 40 ? 0 : a.currentTime || 0; } const t = Number(a.currentTime) + ms, e = a.effect.getComputedTiming().endTime; if (Number.isFinite(e) && t >= e) a.finish(); else a.currentTime = t; } catch (_) { /* 已经没了 */ } }); };
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-web-security'] });
  const html = path.join(os.tmpdir(), `v1-${process.pid}.html`), built = buildPage(__dirname); fs.writeFileSync(html, built.html || built);
  const f64 = (n) => fs.readFileSync(path.join(SITE, 'assets/fonts', n)).toString('base64'), errs = [];
  const one = async (name, look, pal, L) => {
    const [act] = L[0].split('@'), p = await b.newPage({ viewport: { width: W, height: H } }), shots = {}; p.on('pageerror', (e) => errs.push(`${look} ${act}：${e.stack.slice(0, 400)}`)); p.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) errs.push(`${look} ${act}：${m.text().slice(0, 300)}`); });
    await p.route(/pets5-1\//, (r) => { const m = /pets5-1\/\w+\/(\w+)@/.exec(r.request().url()), f = path.join(SITE, 'pet', m[1] + '.webp'); return fs.existsSync(f) ? r.fulfill({ path: f, headers: { 'access-control-allow-origin': '*' } }) : r.abort(); });
    await p.route(/sample\.test\//, (r) => r.fulfill({ path: path.join(SITE, 'assets/sample', path.basename(r.request().url())), headers: { 'access-control-allow-origin': '*' } }));
    await p.goto('file://' + html); await p.evaluate(COMMON); await p.evaluate(back(look, pal));
    await p.addStyleTag({ content: [['CyMaShan', 'mashan.woff2'], ['CyWenKai', 'wenkai-sub.woff2']].map(([n, f]) => `@font-face{font-family:${n};src:url(data:font/woff2;base64,${f64(f)}) format('woff2')}`).join('') });
    await p.evaluate(() => Promise.all(['CyMaShan', 'CyWenKai'].map((n) => document.fonts.load('20px ' + n, '末班船她'))));
    await p.evaluate(async (o) => { await SHOT.open(o); BACK(document.getElementById('phone')); }, { scene: `${name}-${act}`, look, pal, reduced, w: W, h: H });
    for (const t of L.sort((x, y) => x.split('@')[1] - y.split('@')[1])) { await p.evaluate(async (ms) => { while (SHOT.t < ms) { const d = Math.min(33, ms - SHOT.t); await SHOT.to(SHOT.t + d); PUMP(d); } }, +t.split('@')[1]); await p.evaluate(() => DRAW()); shots[t] = await p.screenshot(); }
    await p.close(); return shots;
  };
  const rows = [];
  for (const name of names.split(',')) for (const look of looks) for (const pal of pals) {
    const by = {}; tags.forEach((t) => { (by[t.split('@')[0]] = by[t.split('@')[0]] || []).push(t); });
    const got = {}; for (const L of Object.values(by)) Object.assign(got, await one(name, look, pal, L.slice())); rows.push([`${names.includes(',') ? name + ' ' : ''}${look} ${pal}`, tags.map((t) => got[t])]);
  }
  const m = await b.newPage({ viewport: { width: (wrap || tags.length) * (cell + 6) + 6, height: 600 } });
  await m.setContent(`<style>body{margin:0;background:#8a8a8a;font:12px/18px sans-serif;color:#fff}main{display:flex;${wrap ? 'float:left;padding-right:0!important;' : ''}gap:6px;padding:3px 6px}img{display:block;width:${cell}px}</style>` + rows.map(([n, s]) => `<main>${s.map((x, i) => `<div>${n} · ${tags[i]}<img src="data:image/png;base64,${x.toString('base64')}"></div>`).join('')}</main>`).join(''));
  let Q = 88; do { await m.screenshot({ path: out, type: 'jpeg', quality: Q, fullPage: true }); Q -= 6; } while (fs.statSync(out).size > 300 * 1024 && Q > 30);
  await b.close(); fs.unlinkSync(html); console.log(out, Math.round(fs.statSync(out).size / 1024) + ' KB'); if (errs.length) { console.log('报错：\n' + [...new Set(errs)].join('\n')); process.exitCode = 1; }
})().catch((e) => { console.error(e); process.exit(1); });
