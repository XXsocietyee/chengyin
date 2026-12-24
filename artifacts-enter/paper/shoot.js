'use strict';
/* 纸本进场逐格截图。在仓库根跑：
     PROTO=<finale/in-paper 检出来的目录>/proto/run/site node artifacts-enter/paper/shoot.js <目录> 配色 宽x高 0,240,… [only=wallet|frames|bench|fill|low]
   票夹那一屏用小程序自己的 signup/index.wxss 和 glass-deck.js 画，排版照 index.wxml 抄的结构；不是真机截图。
   封面、骰子图、阿蓬图从网页原型取，图片不进这个分支。 */
const fs = require('node:fs'), path = require('node:path');
const X = path.resolve(__dirname, '../../chengyinhub-xcx'), D = path.join(X, 'scripts/dice-shot'), PROTO = process.env.PROTO;
const { launch, openPage, SITE } = require(path.join(D, 'browser.js')), { bundle } = require(path.join(D, 'bundle.js'));
const read = (f) => fs.readFileSync(path.join(X, f), 'utf8');
const [,, out, pal = 'default', size = '390x844', list = '0', only = ''] = process.argv, [W, H] = size.split('x').map(Number), DPR = 1.5, want = (k) => !only || only === 'only=' + k;

function wallet() {
  const px = (s) => s.replace(/@import[^;]+;/g, '').replace(/(-?[\d.]+)rpx/g, (_, n) => +(n * W / 750).toFixed(4) + 'px').replace(/\bpage\b(?=\s*[,{])/g, 'body').replace(/env\(safe-area-inset-bottom\)/g, '0px');
  const css = px(read('style/tokens.wxss')) + px(read('subpackageMember/signup/index.wxss')) + px(read('components/cy/nav-bar/index.wxss')).replace(':host', '.navhost'), nav = 88, card = { y: Math.max(H / 2 - 414 * W / 750, 290 * W / 750) };
  return `<!doctype html><meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;background:#050505;font-family:-apple-system,"PingFang SC","WenQuanYi Zen Hei",sans-serif}${css}image,view{display:block}</style>
<div class="theme-dark"><div class="signup signup--glass"><img class="ztbg wbg gbg" style="object-fit:cover" src="/proto/assets/dream/cover.jpg"><div class="signup-scrim wmask"></div>
<canvas id="gdeck" class="gdeck" style="top:${card.y - 40}px;height:${865 * W / 750 + 88}px"></canvas>
<div class="navhost"><div class="nav" style="padding-top:44px"><div class="nav__bar" style="height:44px"><div class="nav__back" id="back"><div class="nav__back-inner nav__back-inner--pill nav__back-inner--pill-dark"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></div></div></div></div></div>
<div class="wl-nav" style="top:${nav}px"><div class="wl-nav__flt"><span class="wl-nav__b" id="title">票夹</span></div></div>
<div class="wl-start" id="go"><div class="wl-start__lbl"><img class="wl-start__play" src="/xcx/subpackageMember/signup/icon_play.svg"><span>开始游戏</span></div></div></div></div>
<script>${bundle(path.join(X, 'subpackageMember/signup/glass-deck.js'), 'DECK')}
window.go = () => new Promise((done) => { const c = document.getElementById('gdeck'), w = c.clientWidth, h = c.clientHeight, rpx = ${W} / 750, y = ${card.y}; c.width = Math.round(w * 2); c.height = Math.round(h * 2);
  let now = 0; const Q = []; const d = new DECK.GlassDeck({ gl: c.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: true }), width: w, height: h, dpr: 2, card: { x: 86.5 * rpx, y: 40, w: 577 * rpx, h: 865 * rpx, r: 54 * rpx }, gap: 24 * rpx, band: { top: y - 40, height: h, screen: ${H} },
    loadImage: (s, cb) => { const i = new Image(); i.onload = () => cb(i); i.onerror = () => cb(null); i.src = s; }, makeCanvas: (a, b) => Object.assign(document.createElement('canvas'), { width: a, height: b }), requestFrame: (f) => Q.push(f), now: () => now, onIndex() {}, onBg() {}, onTap() {} });
  d.setCards([0, 1, 2].map((i) => ({ wKey: 'k' + i, wTitle: '最后一件失物', wSub: '路线 · 可用', wImg: '/proto/assets/dream/cover.jpg' })), 1);
  setTimeout(() => { for (let i = 0; i < 200; i++) { now += 16; Q.splice(0).forEach((f) => f(now)); } const box = (id, e) => { const r = document.getElementById(e || id).getBoundingClientRect(); return { id, x: r.x, y: r.y, w: r.width, h: r.height }; }; const k = 577 * rpx, s = 601 * rpx;
    done([box('title'), box('back'), box('go'), { id: 'card0', x: 86.5 * rpx, y, w: k, h: 865 * rpx, r: 54 * rpx }, { id: 'card1', x: 86.5 * rpx - s, y, w: k, h: 865 * rpx }, { id: 'card2', x: 86.5 * rpx + s, y, w: k, h: 865 * rpx }]); }, 700); });</script>`;
}

/* 数绘制次数、三角形；算一遍处理器花的时间（只有 JS，不含显卡） */
const LAB = `window.lab = async (o) => {
  const pic = (s) => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => j(new Error(s)); i.src = s; }), make = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  const [page, die, idle, art] = await Promise.all([pic('/out/' + o.page), pic('/proto/assets/in/paper/dice-' + o.pal + '.webp'), pic('/proto/pet/idle.webp'), pic('/proto/assets/dream/cover.jpg')]);
  /* 小程序的阿蓬图是 360×381 一格，照这个大小缩 */ const pet = make(2880, 1524); pet.getContext('2d').drawImage(idle, 0, 0, idle.width, idle.width / 8 * 381 / 360 * 4, 0, 0, 2880, 1524);
  const pc = make(o.W * o.D, o.H * o.D); pc.width = Math.round(o.W * o.D); pc.height = Math.round(o.H * o.D); pc.getContext('2d').drawImage(page, 0, 0);
  const one = () => { const c = make(Math.round(o.W * o.D), Math.round(o.H * o.D)), gl = c.getContext('webgl', { alpha: false, antialias: true, depth: true, preserveDrawingBuffer: true }), n = { draw: 0, tri: 0, tex: 0 }, da = gl.drawArrays.bind(gl); gl.drawArrays = (m, a, k) => { n.draw++; n.tri += k / 3; if (!o.dry) da(m, a, k); }; return { c, gl, n }; };
  let gap = [], last = performance.now(); const rest = () => new Promise((r) => { gap.push(performance.now() - last); setTimeout(() => { last = performance.now(); r(); }, 0); });
  const base = (gl) => ({ gl, w: o.W, h: o.H, dpr: o.D, make, rest, page: { canvas: pc, boxes: o.boxes }, die: { img: die }, buddy: { img: pet, cols: 8, w: 360, h: 381 }, pal: o.pal, seed: 1029904066, art });
  const A = one(), B = one(); last = performance.now(); let t0 = last; const F = await PAPER.front(base(A.gl)), f0 = performance.now() - t0, g1 = gap.splice(0); last = t0 = performance.now(); const K = await PAPER.back(base(B.gl)), b0 = performance.now() - t0, g2 = gap.splice(0);
  return Object.assign(window.L = { A, B, F, K, base, one }, { info: { front: f0, back: b0, gapF: g1, gapB: g2 } }).info;
}; window.at = (t) => { const { A, B, F, K } = window.L; if (t < PAPER.HAND) { F.draw(t); return A.c.toDataURL().split(',')[1]; } K.draw(t); return B.c.toDataURL().split(',')[1]; };`;

async function main() {
  fs.mkdirSync(out, { recursive: true }); const abs = path.resolve(out), br = await launch(), html = '<!doctype html><script>' + bundle(path.join(X, 'subpackagePass/enter/paper.js'), 'PAPER').replace(/<\/script/g, '<\\/script') + LAB + '</script>', pg = `wallet-${W}.png`;
  try {
    if (want('wallet') || !fs.existsSync(path.join(abs, pg))) {
      const s = await openPage(br, { w: W, h: H, scale: DPR, mounts: { '/w.html': wallet(), '/proto': PROTO, '/xcx': X } }); await s.page.goto(SITE + '/w.html'); fs.writeFileSync(path.join(abs, `boxes-${W}.json`), JSON.stringify(await s.page.evaluate(() => window.go()))); await s.page.screenshot({ path: path.join(abs, pg) }); if (s.errors.length) throw new Error(s.errors.join('\n')); await s.close();
    }
    if (only === 'only=wallet') return;
    const s = await openPage(br, { w: 300, h: 300, scale: 1, mounts: { '/e.html': html, '/proto': PROTO, '/out': abs } }), p = s.page; await p.goto(SITE + '/e.html');
    const boxes = JSON.parse(fs.readFileSync(path.join(abs, `boxes-${W}.json`), 'utf8')), arg = { W, H, D: DPR, pal, boxes, page: pg };
    /* 数每个点画了几遍：贺卡记在红，门里那块地记在绿，都改成只加一 */
    if (only === 'only=fill') await p.evaluate(() => { const G = WebGLRenderingContext.prototype, ss = G.shaderSource, bf = G.blendFunc; G.shaderSource = function (a, b) { ss.call(this, a, /^#extension/.test(b) ? b.replace('void main(){', 'void main(){if(gl_FragCoord.x>-1.){gl_FragColor=' + (/折纸城/.test(b) ? 'vec4(0.,4./255.,0.,0.)' : 'vec4(4./255.,0.,0.,0.)') + ';return;}') : b); }; G.blendFunc = function () { bf.call(this, this.ONE, this.ONE); }; });
    const info = await p.evaluate((o) => window.lab(o), { ...arg, dry: only === 'only=bench' });
    if (want('frames') && only !== 'only=bench') for (const t of list.split(',').map(Number)) fs.writeFileSync(path.join(abs, `${pal}-${W}-${String(t).padStart(4, '0')}.png`), Buffer.from(await p.evaluate((k) => window.at(k), t), 'base64'));
    if (only === 'only=bench') {
      const r = await p.evaluate(() => { const { A, B, F, K } = window.L, seg = (n, g, a, b, f) => { const v = []; g.n.draw = g.n.tri = 0; let c = 0, md = 0, mt = 0; for (let r = 0; r < 6; r++) for (let t = a; t < b; t += 1000 / 60) { const d0 = g.n.draw, m0 = g.n.tri, s0 = performance.now(); f(t); v.push(performance.now() - s0); c++; md = Math.max(md, g.n.draw - d0); mt = Math.max(mt, g.n.tri - m0); } v.sort((x, y) => x - y); return { n, 中位: +v[v.length >> 1].toFixed(2), 最慢5: +v[Math.floor(v.length * .95)].toFixed(2), 最多绘制: md, 最多三角形: mt }; };
        return [seg('前半', A, 0, 3000, (t) => F.draw(t)), seg('后半', B, 3000, 4500, (t) => K.draw(t)), seg('等骰子', B, 0, 8000, (t) => K.wait(t))]; });
      console.log(JSON.stringify(r, null, 1)); fs.writeFileSync(path.join(abs, 'bench.json'), JSON.stringify({ r, info }, null, 1));
    }
    if (only === 'only=fill') console.log(JSON.stringify(await p.evaluate(() => [300, 700, 1000, 1200, 1400, 1700, 2000, 2400, 2800, 3000, 3700, 4500].map((t) => { const { A, B, F, K } = window.L, g = t < 3000 ? A.gl : B.gl; if (t < 3000) F.draw(t); else K.draw(t); const w = g.drawingBufferWidth, h = g.drawingBufferHeight, u = new Uint8Array(w * h * 4); g.readPixels(0, 0, w, h, g.RGBA, g.UNSIGNED_BYTE, u); let r = 0, e = 0; for (let i = 0; i < u.length; i += 4) { r += u[i]; e += u[i + 1]; } return [t, +(r / 4 / w / h - 5 / 4).toFixed(2), +(e / 4 / w / h - 5 / 4).toFixed(2)]; }))));
    if (only === 'only=low') for (const n of [0, 1, 2]) fs.writeFileSync(path.join(abs, `low-${n}.png`), Buffer.from(await p.evaluate((k) => { window.L.F.grade(k); return window.at(1500); }, n), 'base64'));
    if (!only) { /* 交接两格、第 0 格、盖布，逐点比 */
      const d = await p.evaluate(async () => { const { A, B, F, K, base, one } = window.L, px = (c) => { const x = document.createElement('canvas'); x.width = c.width; x.height = c.height; const g = x.getContext('2d'); g.drawImage(c, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; }, diff = (a, b) => { let s = 0, m = 0; for (let i = 0; i < a.length; i++) { const v = Math.abs(a[i] - b[i]); s += v; m = Math.max(m, v); } return { 平均: s / a.length, 最大: m }; };
        F.draw(PAPER.HAND); const f = px(A.c); K.draw(PAPER.HAND); const b = px(B.c), C = one(), cv = await PAPER.cover(base(C.gl)), c = px(cv); F.draw(0); const z = px(A.c), im = window.L.base(A.gl).page.canvas; F.draw(PAPER.HAND - .1); const near = px(A.c); return { 交接两格: diff(f, b), 盖布和后半: diff(c, b), 第0格和票夹: diff(z, px(im)), 交接前0点1毫秒: diff(near, b) }; });
      console.log(pal, size, JSON.stringify(d)); fs.writeFileSync(path.join(abs, `diff-${pal}-${W}.json`), JSON.stringify(d, null, 1));
    }
    if (s.errors.length) throw new Error(s.errors.join('\n')); const g = info.gapF.concat(info.gapB); if (process.env.GAPS) console.log(info.gapF.map(Math.round).join(' '), '|', info.gapB.map(Math.round).join(' ')); console.log('准备', Math.round(info.front), Math.round(info.back), '最长一口气', Math.round(Math.max(...g)));
  } finally { await br.close(); }
}
main().catch((e) => { console.error(e); process.exit(1); });
