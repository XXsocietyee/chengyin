'use strict';
// 停稳以后清不清楚：真的外壳加真的题，用几倍屏打开都行。给 shoot.js、drag.js、words.js 用。xcx 换成另一份代码的目录就能量改前的。
const fs = require('fs'), path = require('path');
const HERE = path.resolve(__dirname, '../../..'), PROTO = process.env.DICE_PROTO || '/tmp/proto', SITE = 'http://sharp.shot';
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'], id = (p, a) => a.map((label, i) => ({ id: p + (i + 1), label }));
const KINDS = ['choice', 'image', 'spell', 'order', 'match', 'sorting', 'story'];
const BINS = { bins: id('b', ['找得到', '找不到']) };
const KIT = {
  image: { options: ['clock', 'radio', 'tape-a', 'postcard'].map((n, i) => ({ id: 'o' + (i + 1), t: ['钟', '收音机', '录音机', '明信片'][i], alt: ['钟', '收音机', '录音机', '明信片'][i], img: `${SITE}/sample/${n}.jpg` })) },
  order: { hasWord: true }, sorting: BINS,
};
const ANSWER = { sorting: { cats: ['b1', 'b2'], placement: { i1: 'b1', i2: 'b2', i3: 'b1', i4: 'b2' } } };
/** 选择题：星尘、末世是圆形句号，纸本、城市是竹简 */
const real = (kind, look) => (kind === 'choice' && (look === 'stardust' || look === 'survival') ? 'choice-dot' : kind);
const launch = () => require('playwright').chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage', '--force-color-profile=srgb'] });

/* 页面里：记下每块画布、每张贴图多大；LAZY 时不往屏幕上画（软件显卡慢） */
const SPY = () => {
  let seed = 7; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;   // 每次打开都一样
  const G = WebGLRenderingContext.prototype, wrap = (n, f) => { const old = G[n]; G[n] = function go(...a) { return f.call(this, old, a); }; }, live = new Map(), cvs = new Set(), mk = document.createElement.bind(document), size = (f) => ({ 6408: 4, 6410: 2, 6409: 1, 6407: 3 }[f] || 4);
  document.createElement = (t, ...a) => { const e = mk(t, ...a); if (String(t).toLowerCase() === 'canvas') cvs.add(new WeakRef(e)); return e; };
  wrap('bindTexture', function b(old, a) { this._tx = a[1]; return old.apply(this, a); });
  wrap('texImage2D', function t(old, a) { const s = a.length > 6 ? [a[3], a[4], a[2]] : [a[5].width, a[5].height, a[2]]; live.set(this._tx, { w: s[0], h: s[1], b: size(s[2]), cv: this.canvas }); return old.apply(this, a); });
  wrap('copyTexImage2D', function t(old, a) { live.set(this._tx, { w: a[5], h: a[6], b: 4, cv: this.canvas }); return old.apply(this, a); });
  wrap('deleteTexture', function t(old, a) { live.delete(a[0]); return old.apply(this, a); });
  wrap('drawArrays', function t(old, a) { window.DRAWN = (window.DRAWN || 0) + 1; if (!window.LAZY || this.getParameter(this.FRAMEBUFFER_BINDING)) old.apply(this, a); });
  // 着色器收到的数：名字 → 最后一次给的
  const at = new Map(); wrap('getUniformLocation', function u(old, a) { const l = old.apply(this, a); if (l) at.set(l, a[1].replace('[0]', '')); return l; }); window.UNI = {};
  ['1f', '1i', '1fv', '2fv', '3fv', '4fv'].forEach((n) => wrap('uniform' + n, function u(old, a) { const k = at.get(a[0]); if (k) (window.UNI[k] = window.UNI[k] || new Set()).add(JSON.stringify(typeof a[1] === 'number' ? a[1] : Array.from(a[1], (v) => Math.round(v * 1e3) / 1e3))); return old.apply(this, a); }));
  window.MEM = () => { const c = [...cvs].map((r) => r.deref()).filter((e) => e && e.width * e.height > 64).map((e) => ({ at: e.isConnected ? e.className || 'page' : 'off', w: e.width, h: e.height, mb: e.width * e.height * 4 / 1048576 })), t = [...live.values()].filter((x) => x.w * x.h > 64).map((x) => ({ at: 'tex', w: x.w, h: x.h, mb: x.w * x.h * x.b / 1048576 })); return c.concat(t); };
};
const pages = {};
/** 开一道题。→ { page, go(毫秒), kid(式子), down move up, pic(框) } */
async function open(b, { xcx = HERE, kind, look, dpr = 3, w = 390, h = 844, kit, pal = 'default', old = false }) {
  const name = real(kind, look), { buildPage } = require(path.join(xcx, 'scripts/dice-shot/page.js'));
  const html = pages[xcx] = pages[xcx] || (() => { const t = buildPage(path.join(xcx, 'pages/playrun/components/q-shell')), s = (t.html || t).replace('scenes: Object.assign({', 'scenes: Object.assign({ mine: scene([0], (env) => ask(env, window.MINE.name, window.MINE.o)),').replace('window.wx = { getWindowInfo:', 'window.wx = { getDeviceInfo: () => ({ memorySize: window.OLD ? 2800 : 8192 }), getWindowInfo:').replace(/W, H, dpr: 2,/, 'W, H, dpr: window.MINE.dpr,'); if (!s.includes('window.MINE.name') || !s.includes('window.MINE.dpr')) throw new Error('demo.js 或 page.js 换了写法，接不上'); return s; })();
  const page = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr }), errs = [], site = path.join(PROTO, 'proto/run/site'); page.on('pageerror', (e) => errs.push(e.message));
  await page.route('**/*', (r) => { const u = new URL(r.request().url()); if (/^(data|blob):/.test(u.protocol)) return r.continue(); if (u.href === SITE + '/') return r.fulfill({ contentType: 'text/html', body: html }); const f = u.pathname.startsWith('/font/') ? path.join(site, 'assets/fonts', path.basename(u.pathname)) : u.pathname.startsWith('/sample/') ? path.join(site, 'assets/sample', path.basename(u.pathname)) : ''; return f && fs.existsSync(f) ? r.fulfill({ path: f, headers: { 'access-control-allow-origin': '*' } }) : r.abort(); });
  await page.addInitScript(SPY); await page.goto(SITE + '/');
  await page.evaluate(async ([m, l, p, W, H, S]) => {
    document.documentElement.lang = 'zh-CN'; window.MINE = m; await Promise.all([['CyMaShan', 'mashan'], ['CyWenKai', 'wenkai-sub']].map(([n, f]) => new FontFace(n, `url(${S}/font/${f}.woff2)`, f === 'mashan' ? {} : { weight: '400 700' }).load().then((x) => document.fonts.add(x), () => null)));   // 没有网页那份字体就用系统的
    let el = null; const say = (t, q) => { const x = new Touch({ identifier: 1, target: el, clientX: q[0], clientY: q[1] }); el.dispatchEvent(new TouchEvent(t, { bubbles: true, cancelable: true, touches: t === 'touchend' ? [] : [x], changedTouches: [x] })); };
    window.FN = { down(q) { el = document.elementFromPoint(q[0], q[1]); say('touchstart', q); }, move(q) { if (el) say('touchmove', q); }, up(q) { if (el) say('touchend', q); el = null; } };
    window.OLD = m.old; await SHOT.open({ scene: 'mine', look: l, pal: p, pet: 'peng', reduced: false, w: W, h: H });
    const L = SHOT.live; let n = 0; const tick = () => { const k = L.kid(); if (k && k.demo && !window.DEMO) k.demo = () => {}; if (L.acts.length > n && !window.HOLD) { n = L.acts.length; L.judge(); } SHOT.clock.raf(tick); }; tick();
  }, [{ name, dpr, old, o: Object.assign({ kit: Object.assign({}, KIT[name], kit), answer: ANSWER[name] || undefined }) }, look, pal, w, h, SITE]);
  const S = { page, errs, name, kind, look, dpr, at: [0, 0] };
  S.go = (ms, lazy) => page.evaluate(async ([m, z]) => { window.LAZY = z; await SHOT.to(SHOT.t + m); window.LAZY = false; }, [ms, !!lazy]);
  S.ask = (f, a) => page.evaluate(f, a);
  S.slow = async (rate) => (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate });
  S.kick = () => page.evaluate(() => { const k = SHOT.live.kid(); if (k.kick) k.kick(); else if (k.r) k.r.kick(); else if (k._e) k._e.kick(); else if (k.game) k.game.kick(); });
  S.down = (q) => { S.at = q; return page.evaluate((p) => FN.down(p), q); }; S.up = () => page.evaluate((p) => FN.up(p), S.at);
  S.move = async (q, ms, lazy) => { const a = S.at, n = Math.max(1, Math.round(ms / 16)); for (let i = 1; i <= n; i += 1) { S.at = [a[0] + (q[0] - a[0]) * i / n, a[1] + (q[1] - a[1]) * i / n]; await page.evaluate((p) => FN.move(p), S.at); await S.go(16, lazy); } };
  S.pic = (clip) => page.screenshot(clip ? { clip } : {});
  /** 走到停稳：进场那几秒不真画，停下来再真画一遍 */
  S.rest = async (ms = name === 'sorting' ? 9000 : 4200) => { await S.go(['spell', 'choice-dot', 'order'].includes(name) ? 1500 : ms - 900, true); await S.go(['spell', 'choice-dot', 'order'].includes(name) ? ms - 1500 : 900, name !== "spell"); await S.kick(); await S.go(80); };
  return S;
}
module.exports = { HERE, LOOKS, KINDS, real, launch, open };
