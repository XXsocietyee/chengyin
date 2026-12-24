#!/usr/bin/env node
'use strict';
// 改前改后，2 倍，画上离左边（选字也画右边）76 点、320 宽 64 点那条线。
// node tests/playrun/q-edge/shots.js --before 改以前那一份 chengyinhub-xcx --out ../docs/dice-audit/q-edge [--fonts 放着 mashan.woff2、wenkai-sub.woff2 的目录] [--only 剧情,选字,小骰子]
const fs = require('fs'), path = require('path'), { chromium } = require('playwright'), die = require('./die.js');
const A = process.argv, arg = (k, d) => { const i = A.indexOf(k); return i < 0 ? d : A[i + 1]; }, HERE = path.resolve(__dirname, '../../..'), WAS = path.resolve(arg('--before', '')), OUT = path.resolve(arg('--out', '.')), FONTS = arg('--fonts', ''), only = arg('--only', '剧情,选字,小骰子').split(',');
const LOOKS = { stardust: '星尘', paper: '纸本', survival: '末世', cyber: '城市' }, errs = []; let b; const files = {};
// 快进的时候不真画：开头一段（字的底图在这时候烤好）和最后 60 毫秒才画
const keep = () => { let r = 7; Math.random = () => { r = (r * 16807) % 2147483647; return r / 2147483647; }; const P = WebGLRenderingContext.prototype, draw = P.drawArrays, get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, a) { return get.call(this, k, /webgl/.test(k) ? Object.assign({}, a, { preserveDrawingBuffer: true }) : a); }; P.drawArrays = function (...a) { if (!window.FAST) draw.apply(this, a); }; };
const tokens = (w) => fs.readFileSync(path.join(HERE, 'style/tokens.wxss'), 'utf8').replace(/(^|[\s,}])page(?=[\s,{])/g, '$1:root').replace(/([\d.]+)rpx/g, (_, n) => `${n * w / 750}px`);
const css = (FONTS ? [['CyMaShan', 'mashan.woff2'], ['CyWenKai', 'wenkai-sub.woff2']].filter((x) => fs.existsSync(path.join(FONTS, x[1]))).map(([n, f]) => `@font-face{font-family:${n};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(FONTS, f)).toString('base64')})}`).join('') : '') + '@font-face{font-family:"PingFang SC";src:local("Noto Sans CJK SC"),local("NotoSansCJKsc-Regular")}';
function html(root) { if (!files[root]) { const d = path.join(root, 'tests/playrun/q-edge'); if (!fs.existsSync(path.join(d, 'demo.js'))) { fs.mkdirSync(d, { recursive: true }); fs.copyFileSync(path.join(__dirname, 'demo.js'), path.join(d, 'demo.js')); } const x = require(path.join(root, 'scripts/dice-shot/page.js')).buildPage(d); files[root] = path.join(OUT, `.${Object.keys(files).length}.html`); fs.writeFileSync(files[root], x.html || x); } return files[root]; }
async function one(root, scene, look, w, h, line, both) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 }); p.on('pageerror', (e) => errs.push(`${scene} ${look}：${e.message}`));
  await p.route(/^https?:/, (r) => r.abort()); await p.addInitScript(keep); await p.goto(`file://${html(root)}`); await p.addStyleTag({ content: tokens(w) + css });
  await p.evaluate(() => Promise.all(['CyMaShan', 'CyWenKai', '"PingFang SC"'].map((n) => document.fonts.load(`20px ${n}`, '失物招领处敲门').catch(() => 0))));
  await p.evaluate((o) => { window.CHROME_BOX = { bar: 24, top: 28, safe: 0 }; return window.SHOT.open(o); }, { scene, look, pal: 'default', pet: 'peng', w, h, reduced: false });
  await p.evaluate(async () => { const S = window.SHOT; for (let t = 100; t <= 900; t += 100) { window.FAST = t % 300 !== 0; await S.to(t); } window.FAST = true; await S.to(7540); window.FAST = false; await S.to(7600); const k = S.live.kid(), m = k.play && k.play.state().m; if (m) m.draw(k.play.state().G.t + 7.6); if (k.pen && k.m) { k.m.z.v += 1; k.pen.paint(k.m.z, k.clk.now()); } window.FAST = true; });
  await p.evaluate(([x, two, W]) => { [x, two ? W - x : null].forEach((l) => { if (l == null) return; const d = document.createElement('div'); d.style.cssText = `position:fixed;left:${l}px;top:0;bottom:0;width:1px;background:#ff2d55;z-index:99999`; document.body.append(d); }); }, [line, both, w]);
  const s = await p.screenshot(); await p.close(); return s;
}
async function sheet(name, rows, cell) {
  const n = rows[0].length, m = await b.newPage({ viewport: { width: n * (cell + 6) + 6, height: 400 }, deviceScaleFactor: 2 });
  await m.setContent(`<style>body{margin:0;background:#777;font:12px/18px "Noto Sans CJK SC";color:#fff}main{display:flex;gap:6px;padding:3px 6px}img{display:block;width:${cell}px}</style>${rows.map((r) => `<main>${r.map(([t, x]) => `<div>${t}<img src="data:image/png;base64,${x.toString('base64')}"></div>`).join('')}</main>`).join('')}`);
  const f = path.join(OUT, `${name}.jpg`); let q = 86; do { await m.screenshot({ path: f, type: 'jpeg', quality: q, fullPage: true }); q -= 7; } while (fs.statSync(f).size > 480 * 1024 && q > 25);
  await m.close(); console.log(path.basename(f), Math.round(fs.statSync(f).size / 1024), 'KB');
}
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--force-color-profile=srgb'] });
  const pair = async (name, scene, w, h, line, both) => { const L = Object.keys(LOOKS), rows = []; for (const [root, say] of [[WAS, '改前'], [HERE, '改后']]) { const r = []; for (const l of L) r.push([`${say} ${LOOKS[l]} ${w}×${h}`, await one(root, scene, l, w, h, line, both)]); rows.push(r); } await sheet(`${name}-${w}x${h}`, rows, 230); };
  for (const [w, h] of [[360, 800], [320, 693]]) {
    if (only.includes('剧情')) { await pair('剧情', 'story', w, h, 76); await pair('剧情-长选项', 'storylong', w, h, 76); }
    if (only.includes('选字')) { await pair('选字', 'spell', w, h, w < 350 ? 64 : 76, true); await pair('选字-五个字', 'spell5', w, h, w < 350 ? 64 : 76, true); }
  }
  if (only.includes('小骰子')) {
    const rows = []; for (const [root, say] of [[WAS, '改前'], [HERE, '改后']]) { const s = await die.open(root, 2); await s.p.setViewportSize({ width: 360, height: 230 }); for (const [n, k, t, sh] of [['mid-win', 'lone', '跟在做完的站后面', false], ['end-idle', 'end', '章末停住，宿主被收窄', true]]) { const r = []; for (const l of Object.keys(LOOKS)) { await s.p.evaluate((a) => window.put(...a), [n, l, k, sh]); if (k === 'end') { await s.p.evaluate(() => window.roll(1)); await s.p.evaluate(() => { const d = document.querySelector('.sd__die').getBoundingClientRect(); document.getElementById('rd').scrollTop += d.top - 90; }); } r.push([`${say} ${LOOKS[l]} ${t}`, await s.p.screenshot()]); } rows.push(r); } await s.close(); }
    await sheet('小骰子-360', rows, 300);
  }
  await b.close(); Object.values(files).forEach((f) => fs.unlinkSync(f)); console.log(errs.length ? `报错：\n${[...new Set(errs)].join('\n')}` : '没有报错'); process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
