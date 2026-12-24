'use strict';
// 照片题的台子：真外壳、真题组件，在无头浏览器里走假时钟。每张图几毫秒到、哪张取不到由测试定；取了几次、同时几张都记着。
//   DESK.go(ms) 往前走；window.NET = { ms: [每张多久], bad: { 第几张: true }, asked: [地址…], most: 同时最多几张 }
const fs = require('fs'), os = require('os'), path = require('path'), { chromium } = require('playwright');
const X = path.resolve(process.env.XCX || path.join(__dirname, '../../..')), { buildPage } = require(path.join(X, 'scripts/dice-shot/page.js')), PICS = require(path.join(X, 'tests/playrun/m5-4/pics.json'));
const { still } = require('../m5-0/pump.js');
const NAMES = ['clock', 'radio', 'tape-a', 'postcard'];
const FAKE = ([pics, names]) => {
  const C = HTMLCanvasElement.prototype, get = C.getContext; C.getContext = function (k, a) { return get.call(this, k, /webgl/.test(k) ? Object.assign({}, a, { preserveDrawingBuffer: true }) : a); };
  const G = WebGLRenderingContext.prototype;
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
  [[C, 'toDataURL'], [G, 'readPixels'], [CanvasRenderingContext2D.prototype, 'drawImage']].forEach(([o, k]) => { const was = o[k]; o[k] = function (...a) { if (window.TOOK && (k !== 'drawImage' || a[0].getContext && a[0].isConnected)) window.TOOK(); return was.apply(this, a); }; });   // 从画布取画面的那几步要真画
  // 成品图那个 <image>：过 NET.pic 毫秒才装好，NET.broke 装不出来
  const E = HTMLImageElement.prototype, set = E.setAttribute; E.setAttribute = function (k, v) {
    if (k !== 'src' || !this.classList.contains('qs__pic') || !(NET.pic || NET.broke)) { set.call(this, k, v); return; }
    SHOT.clock.wait(NET.pic || 16).then(() => set.call(this, k, NET.broke ? 'data:image/png;base64,xx' : v));
  };
  Object.defineProperty(C, 'createImage', { get: () => make, set() {} });   // m5-0/stage.js 会换掉它
  // 快进的时候不真画：软件显卡一帧要几百毫秒
  const d = G.drawArrays; window.FAST = false; G.drawArrays = function (...a) { if (!window.FAST || this.getParameter(this.FRAMEBUFFER_BINDING)) d.apply(this, a); };
};
let html = '';
async function desk(b, o) {
  if (!html) { const h = buildPage(path.join(X, 'pages/playrun/components/q-shell')); html = path.join(os.tmpdir(), `q-hold-${process.pid}.html`); fs.writeFileSync(html, h.html || h); process.on('exit', () => fs.unlinkSync(html)); }
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: o.dpr || 1 }); await p.route(/^https?:/, (r) => r.abort()); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
  await p.addInitScript(FAKE, [NAMES.map((n, i) => (Array.isArray(PICS) ? PICS[i] : PICS[n] || Object.values(PICS)[i])), NAMES]); await p.goto('file://' + html);
  await p.evaluate((o) => { Object.assign(NET, o.net); window.DESK = { go: async (ms, f) => { const d = f || 16; for (let t = 0; t < ms; t += d) { window.FAST = !window.SLOW && t + d * 2 < ms; await SHOT.to(SHOT.t + d); } window.FAST = false; await new Promise((r) => { setTimeout(r, 0); }); } }; window.AGAIN = () => { SHOT.t = 0; return SHOT.open({ scene: o.scene || 'walk-image', look: o.look, pal: 'default', w: 390, h: 844, reduced: !!o.reduced }); }; return AGAIN(); }, o);
  await p.addStyleTag({ content: `:root{${(fs.readFileSync(path.join(X, 'style/tokens.wxss'), 'utf8').match(/--cy-ease-[\w-]+:[^;]+;/g) || []).join('')}}` }); await still(p); p.go = (ms, f) => p.evaluate(([m, f]) => DESK.go(m, f), [ms, f]); p.snap = () => p.locator('#phone').screenshot({ type: 'png' }); return p;
}
const launch = () => chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] });
/* ---------- 答对，走到开始读回复 ---------- */
// 让题组件自己动手（读屏那几颗按钮走的路），它才演收尾、才有成品图。go(k, i, wait) 做第 i 步
const HANDS = `({
  choice: [async (k) => { if (k.scene) k.onTap({ currentTarget: { dataset: { i: 2 } } }); else { k.m.choose(2); k.kick(); } }],
  image: [async (k) => { k.r.m.choose(2); }],
  spell: [async (k, wait) => { const y = k.play; y.tiles.tap(0); await wait(1300); y.tiles.tap(1); await wait(1300); y.tapGap(0); }],
  order: [async (k) => { const G = k.game; G.model.g.s.forEach((s) => { s.slot = ['a1', 'a2', 'a3', 'a4'].indexOf(s.id); s.y = G.layout.top + s.slot * G.layout.h; }); k.onRun(); }],
  match: [0, 1, 2, 3].map((i) => async (k, wait) => { const { m } = k.r, R = k.data.data.right, L = k.data.data.left, at = L.findIndex((l) => l.id === R[i].id.replace('r', 'l')); m.tap(i); await wait(350); m.tapLeft(at); }),
  sorting: [async (k, wait) => { const e = k._e.model; e.G.L.rows.forEach((r, i) => { e.tap(i); if ((r.side > 0) !== ['i1', 'i3'].includes(r.id)) e.tap(i); }); await wait(900); e.tap(-1); }],
  story: [async (k) => { k.onTap({ currentTarget: { dataset: { i: 0 } } }); }],
})`;
/** 软件显卡画一帧要几百毫秒：先不真画走一遍，记下第几步开始读回复、哪几步从画布取画面；再从头来，只真画那几步。假时钟，两遍一样 */
async function win(p, kind) {
  await p.evaluate(async ([hands, kind]) => {
    const again = window.AGAIN, wait0 = NET.pic, go = (0, eval)(hands)[kind]; let last = 1e9; const took = [];
    for (const real of [false, true]) {
      if (real) { await again(); NET.asked = []; } NET.pic = real ? wait0 : 0;
      let n = 0; const S = SHOT.live, ph = () => S.s._m.view().ph, step = async (ms, k, f) => { for (let i = 0; i < k && !(f && f()); i += 1) { n += 1; window.FAST = !real || (n < last - 3 && !took.some((x) => Math.abs(x - n) < 3)); window.TOOK = () => { if (!real) took.push(n); }; await SHOT.to(SHOT.t + ms); PUMP(ms); } }, wait = (ms) => step(48, Math.ceil(ms / 48));
      if (kind === 'story') S.judge = () => S.set(Object.assign({}, S.kit, { ended: true, title: '', body: '车开走了，灯还亮着。', options: [], version: 2 }));
      await step(48, 200, () => S.kid() && ph() === 'play'); await wait(3000);
      for (const act of go) { const k = S.acts.length; await act(S.kid(), wait); await step(48, 120, () => S.acts.length > k); if (S.acts.length === k) throw new Error('没交出去'); await wait(300); S.judge(); await wait(go.length > 1 ? 2000 : 100); }
      for (let i = 0; i < 6 && S.acts[S.acts.length - 1].type === 'kitaction' && !S.kit.passed && kind !== 'story'; i += 1) { S.judge(); await wait(100); }
      await step(32, 400, () => ph() === 'read'); if (ph() !== 'read') throw new Error('没走到读回复：' + ph()); if (!S.s.data.img) throw new Error('没有成品图');
      last = n;
    }
    window.FAST = false;
  }, [HANDS, kind]);
}
/** 往前走一帧，样式的过渡跟着同一只钟 */
const frame = (p, ms = 16) => p.evaluate(async (d) => { await SHOT.to(SHOT.t + d); PUMP(d); await new Promise((r) => { requestAnimationFrame(() => setTimeout(r, 0)); }); }, ms);
const zlib = require('zlib');
/** PNG（8 位，不隔行）→ 像素 */
function png(b) {
  let p = 8, w, h, n, z = []; while (p < b.length) { const l = b.readUInt32BE(p), t = b.toString('latin1', p + 4, p + 8), d = b.subarray(p + 8, p + 8 + l); if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); n = d[9] === 6 ? 4 : 3; } else if (t === 'IDAT') z.push(d); p += 12 + l; }
  const s = zlib.inflateSync(Buffer.concat(z)), L = w * n, o = Buffer.alloc(L * h);
  for (let y = 0, i = 0; y < h; y += 1) { const f = s[i++]; for (let x = 0; x < L; x += 1, i += 1) { const a = x >= n ? o[y * L + x - n] : 0, u = y ? o[(y - 1) * L + x] : 0, c = x >= n && y ? o[(y - 1) * L + x - n] : 0, q = a + u - c, P = Math.abs(q - a), Q = Math.abs(q - u), R = Math.abs(q - c); o[y * L + x] = s[i] + (f === 1 ? a : f === 2 ? u : f === 3 ? (a + u) >> 1 : f === 4 ? (P <= Q && P <= R ? a : Q <= R ? u : c) : 0); } }
  return { w, h, n, o };
}
/** 一排图拼成一条：rows = [[标题, [[小字, png]…]]…] */
async function strip(b, rows, out, cell = 150) {
  const p = await b.newPage({ viewport: { width: Math.max(...rows.map((r) => r[1].length)) * (cell + 4) + 8, height: 400 } });
  await p.setContent(`<style>body{margin:0;background:#777;font:11px/15px sans-serif;color:#fff}main{display:flex;gap:4px;padding:2px 4px}img{display:block;width:${cell}px}</style>${rows.map(([h, L]) => `<div style="padding:2px 4px">${h}</div><main>${L.map(([t, x]) => `<div>${t}<img src="data:image/png;base64,${x.toString('base64')}"></div>`).join('')}</main>`).join('')}`);
  let q = 86; do { await p.screenshot({ path: out, type: 'jpeg', quality: q, fullPage: true }); q -= 6; } while (fs.statSync(out).size > 480 * 1024 && q > 30); await p.close(); return Math.round(fs.statSync(out).size / 1024);
}
module.exports = { win, frame, png, desk, launch, strip, X, LOOKS: ['stardust', 'paper', 'survival', 'cyber'] };
