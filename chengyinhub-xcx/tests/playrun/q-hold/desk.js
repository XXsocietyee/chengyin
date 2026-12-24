'use strict';
// 照片题的台子：真外壳、真题组件，在无头浏览器里走假时钟。每张图几毫秒到、哪张取不到由测试定；取了几次、同时几张都记着。
//   DESK.go(ms) 往前走；window.NET = { ms: [每张多久], bad: { 第几张: true }, asked: [地址…], most: 同时最多几张 }
const fs = require('fs'), os = require('os'), path = require('path'), { chromium } = require('playwright');
const X = path.resolve(process.env.XCX || path.join(__dirname, '../../..')), { buildPage } = require(path.join(X, 'scripts/dice-shot/page.js')), PICS = require(path.join(X, 'tests/playrun/m5-4/pics.json'));
const NAMES = ['clock', 'radio', 'tape-a', 'postcard'];
const FAKE = ([pics, names]) => {
  const C = HTMLCanvasElement.prototype, get = C.getContext; C.getContext = function (k, a) { return get.call(this, k, /webgl/.test(k) ? Object.assign({}, a, { preserveDrawingBuffer: true }) : a); };
  window.NET = { ms: [0, 0, 0, 0], bad: {}, asked: [], now: 0, most: 0 };
  const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src');
  const make = function () {
    const im = new Image(); let last = '';
    Object.defineProperty(im, 'src', { get: () => last, set(v) {
      last = v; if (!v) return; const i = names.findIndex((n) => v.includes(`/${n}.`)); if (i < 0) { src.set.call(im, v); return; }
      const N = window.NET; N.asked.push(v); N.now += 1; N.most = Math.max(N.most, N.now); const on = im.onload, no = im.onerror, end = (f) => { N.now -= 1; if (last === v && f) f.call(im); };
      const come = () => { if (N.bad[i]) { end(im.onerror || no); return; } im.onload = im.onerror = null; src.set.call(im, pics[i]); im.decode().then(() => end(on), () => end(no)); };
      Promise.resolve().then(() => (N.ms[i] ? SHOT.clock.wait(N.ms[i]).then(come) : come()));
    } });
    return im;
  };
  Object.defineProperty(C, 'createImage', { get: () => make, set() {} });   // m5-0/stage.js 会换掉它
  // 快进的时候不真画：软件显卡一帧要几百毫秒
  const G = WebGLRenderingContext.prototype, d = G.drawArrays; window.FAST = false; G.drawArrays = function (...a) { if (!window.FAST || this.getParameter(this.FRAMEBUFFER_BINDING)) d.apply(this, a); };
};
let html = '';
async function desk(b, o) {
  if (!html) { const h = buildPage(path.join(X, 'pages/playrun/components/q-shell')); html = path.join(os.tmpdir(), `q-hold-${process.pid}.html`); fs.writeFileSync(html, h.html || h); process.on('exit', () => fs.unlinkSync(html)); }
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: o.dpr || 1 }); await p.route(/^https?:/, (r) => r.abort()); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
  await p.addInitScript(FAKE, [NAMES.map((n, i) => (Array.isArray(PICS) ? PICS[i] : PICS[n] || Object.values(PICS)[i])), NAMES]); await p.goto('file://' + html);
  await p.evaluate((o) => { Object.assign(NET, o.net); window.DESK = { go: async (ms, f) => { const d = f || 16; for (let t = 0; t < ms; t += d) { window.FAST = !window.SLOW && t + d * 2 < ms; await SHOT.to(SHOT.t + d); } window.FAST = false; await new Promise((r) => { setTimeout(r, 0); }); } }; return SHOT.open({ scene: o.scene || 'walk-image', look: o.look, pal: 'default', w: 390, h: 844, reduced: !!o.reduced }); }, o);
  p.go = (ms, f) => p.evaluate(([m, f]) => DESK.go(m, f), [ms, f]); p.snap = () => p.locator('#phone').screenshot({ type: 'png' }); return p;
}
const launch = () => chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
/** 一排图拼成一条：rows = [[标题, [[小字, png]…]]…] */
async function strip(b, rows, out, cell = 150) {
  const p = await b.newPage({ viewport: { width: Math.max(...rows.map((r) => r[1].length)) * (cell + 4) + 8, height: 400 } });
  await p.setContent(`<style>body{margin:0;background:#777;font:11px/15px sans-serif;color:#fff}main{display:flex;gap:4px;padding:2px 4px}img{display:block;width:${cell}px}</style>${rows.map(([h, L]) => `<div style="padding:2px 4px">${h}</div><main>${L.map(([t, x]) => `<div>${t}<img src="data:image/png;base64,${x.toString('base64')}"></div>`).join('')}</main>`).join('')}`);
  let q = 86; do { await p.screenshot({ path: out, type: 'jpeg', quality: q, fullPage: true }); q -= 6; } while (fs.statSync(out).size > 480 * 1024 && q > 30); await p.close(); return Math.round(fs.statSync(out).size / 1024);
}
module.exports = { desk, launch, strip, X, LOOKS: ['stardust', 'paper', 'survival', 'cyber'] };
