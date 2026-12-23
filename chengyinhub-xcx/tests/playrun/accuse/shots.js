#!/usr/bin/env node
'use strict';
// 指认的截图和量字框：真外壳、真题组件、真的字。人像是这里画的假人，不上网。
//   git worktree add ../proto origin/proto/dice-run        # 字体和宠物图从这里取
//   node chengyinhub-xcx/tests/playrun/accuse/shots.js [出图目录] [只跑哪几样，逗号隔开]
const fs = require('fs'), os = require('os'), path = require('path');
const { launch } = require('../../../scripts/dice-shot/browser.js'), { buildPage } = require('../../../scripts/dice-shot/page.js');
const { back } = require('../m5-0/back.js'), { make, INTRO, PEOPLE } = require('./kit.js');
const OUT = path.resolve(process.argv[2] || path.join(__dirname, 'shots')), ONLY = (process.argv[3] || '').split(',').filter(Boolean), PROTO = path.resolve(process.env.PROTO || path.join(__dirname, '../../../../../proto')), SITE = path.join(PROTO, 'proto/run/site');

/* 假人像、平面图 */
const HUE = { p1: [30, 60], p2: [350, 20], p3: [210, 200], p4: [150, 330] };
function svg(id) {
  const box = (s, w = 480, h = 600) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${s}</svg>`;
  if (id === 'board') return box('<rect width="600" height="420" fill="#e9e1cf"/><g fill="none" stroke="#5b5247" stroke-width="6"><rect x="60" y="60" width="480" height="300"/><path d="M260 60v180M260 300v60M260 200h280"/></g><circle cx="420" cy="130" r="16" fill="#b4412f"/><path d="M420 130L150 280" stroke="#b4412f" stroke-width="4"/>', 600, 420);
  if (id === 'mud') return box('<rect width="600" height="420" fill="#c9bda6"/><ellipse cx="300" cy="230" rx="150" ry="80" fill="#8c4630"/><ellipse cx="240" cy="200" rx="60" ry="34" fill="#a5583d"/>', 600, 420);
  const [a, b] = HUE[id] || [0, 0], hat = id === 'p3' ? `<path d="M130 190h220l-20-70H150z" fill="hsl(${b},30%,25%)"/>` : id === 'p1' ? '<g fill="none" stroke="#222" stroke-width="7"><circle cx="200" cy="260" r="30"/><circle cx="280" cy="260" r="30"/></g>' : '';
  return box(`<rect width="480" height="600" fill="hsl(${a},28%,72%)"/><path d="M60 600c0-150 80-190 180-190s180 40 180 190z" fill="hsl(${b},38%,34%)"/><ellipse cx="240" cy="260" rx="${id === 'p4' ? 100 : 92}" ry="118" fill="#e3b995"/><path d="M140 250c-10-130 210-130 200 0-30-60-150-70-200 0z" fill="hsl(${b},25%,18%)"/>${id === 'p2' ? '<path d="M140 240c-30 120-10 170 10 190M340 240c30 120 10 170-10 190" stroke="#3a1a18" stroke-width="34" fill="none"/>' : ''}<circle cx="205" cy="262" r="8"/><circle cx="275" cy="262" r="8"/><path d="M210 325q30 18 60 0" stroke="#7a3b2c" stroke-width="7" fill="none"/>${hat}`);
}

/** 量：每一块字都在屏里，互不相叠；身份说明、开场整段看得到 */
const MEASURE = ([identity, intro]) => {
  const ph = document.getElementById('phone').getBoundingClientRect(), bad = [], all = (c) => [...document.querySelectorAll('.' + c)].filter((e) => e.isConnected && getComputedStyle(e).opacity !== '0');
  const ink = (e) => { const g = document.createRange(); g.selectNodeContents(e); const L = [...g.getClientRects()].filter((r) => r.width > 0); return L.length ? { x: Math.min(...L.map((r) => r.left)) - ph.left, y: Math.min(...L.map((r) => r.top)) - ph.top, r: Math.max(...L.map((r) => r.right)) - ph.left, b: Math.max(...L.map((r) => r.bottom)) - ph.top } : null; };
  const box = (e) => { const r = e.getBoundingClientRect(); return { x: r.left - ph.left, y: r.top - ph.top, r: r.right - ph.left, b: r.bottom - ph.top }; }, B = {}, add = (k, r) => { if (r) B[k] = r; };
  const q = all('qs__q')[0]; add('标题', ink(all('qs__title')[0])); const body = all('qs__body')[0]; if (intro) { if (!body || body.textContent !== intro) bad.push('开场没有'); else { add('开场', ink(body)); if (q.scrollHeight > q.clientHeight + 1) bad.push(`题面要滚：${q.scrollHeight} > ${q.clientHeight}`); } }
  all('qs__file').forEach((e) => add('线索', box(e))); all('qi__name').forEach((e, i) => { add('名字' + i, ink(e)); if (e.scrollWidth > e.clientWidth + 1) bad.push('名字' + i + '被截了'); });
  const kid = SHOT.live.kid(), R = kid && kid.r && kid.r.m.home(); if (R) R.forEach((r, i) => add('图' + i, { x: r.x - r.w, y: r.y - r.h + kid.top, r: r.x + r.w, b: r.y + r.h + kid.top }));
  const who = all('qi__who')[0]; if (identity) { const l = who && all('qi__line')[0], w = who && box(who), t = l && ink(l); if (!t || l.textContent !== identity) bad.push('身份说明没有'); else { if (t.b > w.b + 1 || t.y < w.y - 1) bad.push('身份说明没露全'); add('说明', { x: Math.min(w.x, t.x), y: w.y, r: t.r, b: w.b }); } }
  const K = Object.keys(B); K.forEach((k, i) => { const a = B[k]; if (a.x < -0.5 || a.r > ph.width + 0.5 || a.y < 0 || a.b > ph.height + 0.5) bad.push(k + '出了屏'); K.slice(i + 1).forEach((j) => { const c = B[j]; if (Math.min(a.r, c.r) - Math.max(a.x, c.x) > 1 && Math.min(a.b, c.b) - Math.max(a.y, c.y) > 1) bad.push(`${k}压着${j}`); }); });
  return { bad, B: Object.fromEntries(K.map((k) => [k, [B[k].x, B[k].y, B[k].r, B[k].b].map(Math.round)])) };
};

async function main() {
  const b = await launch(), file = path.join(os.tmpdir(), `accuse-${process.pid}.html`); fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(file, buildPage(__dirname).html); let wrong = 0;
  const F64 = (n) => fs.readFileSync(path.join(SITE, 'assets/fonts', n)).toString('base64'), FONT = [['CyMaShan', 'mashan.woff2'], ['CyWenKai', 'wenkai-sub.woff2']].map(([n, f]) => `@font-face{font-family:${n};src:url(data:font/woff2;base64,${F64(f)}) format('woff2')}`).join('');
  async function one({ name, look, W = 390, H = 844, n = 4, bad, lose, steps }) {
    const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1.5 }), p = await ctx.newPage(), pics = [], errs = []; p.on('pageerror', (e) => errs.push(e.message));
    await p.route(/sample\.test\//, (r) => { const id = path.basename(r.request().url(), '.svg'); return id === lose ? r.abort() : r.fulfill({ contentType: 'image/svg+xml', body: svg(id), headers: { 'access-control-allow-origin': '*' } }); });
    await p.route(/pets5-1\//, (r) => { const f = path.join(SITE, 'pet', /pets5-1\/\w+\/(\w+)@/.exec(r.request().url())[1] + '.webp'); return fs.existsSync(f) ? r.fulfill({ path: f, headers: { 'access-control-allow-origin': '*' } }) : r.abort(); });
    await p.goto('file://' + file); await p.evaluate(back(look, 'default')); await p.addStyleTag({ content: FONT }); await p.evaluate(() => Promise.all(['CyMaShan', 'CyWenKai'].map((x) => document.fonts.load('20px ' + x, '末班船她'))));
    // 没有显卡，一帧要画很久：不截的帧只走时间不画
    await p.evaluate(() => { window.DRAW = 1; const P = WebGLRenderingContext.prototype, d = P.drawArrays; P.drawArrays = function (...a) { if (window.DRAW || !this.canvas.isConnected || this.getParameter(this.FRAMEBUFFER_BINDING)) d.apply(this, a); }; const mk = document.createElement.bind(document); window.Image = function () { return Object.assign(mk('img'), { crossOrigin: 'anonymous' }); }; });
    await p.evaluate(async ([k, l, w, h]) => { window.CASE = k; Math.random = () => 0.3; await SHOT.open({ scene: 'case', look: l, pal: 'default', pet: 'peng', w, h }); BACK(document.getElementById('phone')); }, [make(n, '', { bad }), look, W, H]);
    const S = { p, go: async (ms) => { await p.evaluate(async (m) => { window.DRAW = 0; await SHOT.to(SHOT.t + m); }, ms); await p.waitForTimeout(30); }, set: (st, o) => p.evaluate((k) => SHOT.live.set(Object.assign(k, { attempts: undefined })), make(n, st, { bad, ...o })),
      still: () => p.evaluate(() => document.getAnimations().forEach((a) => { try { a.finish(); } catch (_) { /* 循环的 */ } })), touch: (t, i) => p.evaluate(([k, x]) => { const q = SHOT.live.kid(), r = q.r.m.home()[x]; q[k]({ changedTouches: [{ identifier: 1, clientX: r.x, clientY: r.y + q.top + r.h * 0.2 }] }); }, [t, i]),
      async shot(tag, want) { await p.evaluate(async () => { window.DRAW = 1; const k = SHOT.live.kid(); if (k && k.r && k.r.kick) k.r.kick(); else if (k && k.m && k.kick) k.kick(); await SHOT.to(SHOT.t + 34); }); await S.still(); await p.waitForTimeout(60); if (want) { const m = await p.evaluate(MEASURE, want); console.log(m.bad.length ? '✗' : '✓', name, tag, m.bad.join('；'), JSON.stringify(m.B)); wrong += m.bad.length; } pics.push([tag, await p.screenshot()]); } };
    try { for (let i = 0; i < 40 && !(await p.evaluate(() => { const k = SHOT.live.kid(); return SHOT.live.s.data.area && k && (k.r ? k.r.m.g.ph === 'play' : k.scene || k.m); })); i++) await S.go(100); await S.go(500); await steps(S); } catch (e) { errs.push(e.message); await S.shot('停在这里').catch(() => {}); }
    await ctx.close(); if (errs.length) { console.log('✗', name, [...new Set(errs)].join('\n').slice(0, 600)); wrong += 1; }
    const m = await b.newPage({ viewport: { width: pics.length * (W + 8) + 8, height: H + 34 }, deviceScaleFactor: 1 }); await m.setContent(`<style>body{margin:0;background:#8a8a8a;font:13px/20px sans-serif;color:#fff}main{display:flex;gap:8px;padding:4px 8px}img{display:block;width:${W}px}</style><main>${pics.map(([t, x]) => `<div>${t}<img src="data:image/png;base64,${x.toString('base64')}"></div>`).join('')}</main>`);
    let Q = 86; const f = path.join(OUT, name + '.jpg'); do { await m.screenshot({ path: f, type: 'jpeg', quality: Q }); Q -= 8; } while (fs.statSync(f).size > 200 * 1024 && Q > 30); await m.close(); console.log(path.basename(f), Math.round(fs.statSync(f).size / 1024) + ' KB');
  }
  const flow = async (S) => {
    await S.shot('打开', [null, INTRO]); await S.touch('onDown', 1); await S.go(500); await S.shot('拿起小满', [PEOPLE[1][2], INTRO]); await S.touch('onUp', 1); await S.go(600); await S.shot('松手', [PEOPLE[1][2], INTRO]);
    await S.p.evaluate(() => SHOT.live.kid().onPick({ currentTarget: { dataset: { i: 1 } } })); await S.go(300); await S.set('wrong', { version: 2 }); await S.go(3600); await S.shot('错', [PEOPLE[1][2], INTRO]);
    await S.p.evaluate(() => SHOT.live.kid().onPick({ currentTarget: { dataset: { i: 0 } } })); await S.go(300); await S.set('solved', { version: 3, pick: 'p1' }); await S.go(2300); await S.p.evaluate(async () => { for (let i = 0; i < 60 && !SHOT.live.s.data.view.show; i++) { window.DRAW = SHOT.live.s.data.phase === 'right' && !SHOT.live.s.data.st.read; await SHOT.to(SHOT.t + 100); } }); await S.go(2500); await S.shot('对');
  };
  const pick = async (S) => { await S.go(2500); await S.shot('打开'); await S.p.evaluate(() => SHOT.live.s.onSheet()); await S.go(400); await S.shot('档案'); { const o = await S.p.evaluate(() => { const e = document.querySelector('.qk__page'); return [e.scrollHeight, e.clientHeight, e.querySelector('.qk__text').textContent]; }), ok = o[0] <= o[1] + 1 && o[2].startsWith(PEOPLE[0][2]); console.log(ok ? '✓' : '✗', '档案第一页整段看得到', JSON.stringify(o.slice(0, 2))); if (!ok) wrong += 1; } await S.p.evaluate(() => { SHOT.live.s.onSheet(); SHOT.live.answer({ index: 1 }); }); await S.go(300); await S.set('failed', { version: 2 }); await S.go(9000); await S.shot('机会用完'); };
  const clue = async (S) => { await S.p.evaluate(() => SHOT.live.s.onSheet()); await S.go(400); await S.shot('线索板'); for (const t of ['线索一', '线索二']) { await S.p.evaluate(() => SHOT.live.s.selectComponent('.qs__sheet').onNext()); await S.go(300); await S.shot(t); } };
  const looks = ['stardust', 'paper', 'survival', 'cyber'], L = looks.map((look) => ({ name: look, look, steps: flow })).concat({ name: 'paper-320', look: 'paper', W: 320, H: 568, steps: flow }, looks.map((look) => ({ name: 'size-320-' + look, look, W: 320, H: 568, n: look === 'survival' ? 3 : look === 'cyber' ? 2 : 4, steps: async (S) => { await S.shot('打开', [null, INTRO]); await S.touch('onDown', 0); await S.go(500); await S.shot('拿起', [PEOPLE[0][2], INTRO]); } })), [{ name: 'fall-paper', look: 'paper', lose: 'p3', steps: pick }, { name: 'fall-stardust', look: 'stardust', lose: 'p3', steps: pick }, { name: 'fall-stardust-320', look: 'stardust', W: 320, H: 568, bad: [0], steps: pick }, { name: 'fall-paper-320', look: 'paper', W: 320, H: 568, n: 6, steps: pick }, { name: 'clue-paper', look: 'paper', steps: clue }, { name: 'clue-cyber-320', look: 'cyber', W: 320, H: 568, steps: clue }]).filter((x) => !ONLY.length || ONLY.includes(x.name));
  await Promise.all([0, 1, 2].map(async () => { while (L.length) await one(L.shift()); })); await b.close(); fs.unlinkSync(file); if (wrong) { console.error(wrong + ' 处不对'); process.exit(1); } console.log('全过');
}
main().catch((e) => { console.error(e); process.exit(1); });
