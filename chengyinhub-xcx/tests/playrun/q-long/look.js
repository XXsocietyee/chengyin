#!/usr/bin/env node
'use strict';
// 量「答完那屏」有没有字出屏、多空格，再拍改前改后。微信的 Skyline 不认 white-space: pre-wrap，这里照它的样子当成 nowrap 画（按文档推的，真机没验）。
// node tests/playrun/q-long/look.js --before 改以前那一份 chengyinhub-xcx --out ../docs/dice-audit/q-long [--only 回复,长选项,短选项,选字,没宠物]
const fs = require('fs'), os = require('os'), path = require('path'), { launch } = require('../../../scripts/dice-shot/browser.js'), { buildPage } = require('../../../scripts/dice-shot/page.js');
const A = process.argv, arg = (k, d) => { const i = A.indexOf(k); return i < 0 ? d : A[i + 1]; }, HERE = path.resolve(__dirname, '../../..'), WAS = path.resolve(arg('--before', HERE)), OUT = path.resolve(arg('--out', '.')), only = arg('--only', '回复,长选项,短选项,选字,没宠物').split(',');
const LOOKS = { stardust: '星尘', paper: '纸本', survival: '末世', cyber: '城市' }, NAMES = Object.keys(LOOKS), errs = [], made = {};
const SAY = ['灯亮了，他在登记簿的最后一页上盖了章。', '他说：“第 17 封信，寄到 1998 年 12 月 24 日。”她没有回答——只是笑了一下……', '「等一等。」他把 3 枚硬币排成一行，又一枚一枚收了回去；窗外的雨停了，对岸那盏灯也灭了。'];
const GL = () => { const P = WebGLRenderingContext.prototype, get = HTMLCanvasElement.prototype.getContext, draw = P.drawArrays; HTMLCanvasElement.prototype.getContext = function (k, a) { return get.call(this, k, /webgl/.test(k) ? Object.assign({}, a, { preserveDrawingBuffer: true }) : a); }; P.drawArrays = function (...a) { if (!window.FAST) draw.apply(this, a); }; };
const FACE = '@font-face{font-family:"PingFang SC";src:local("Noto Sans CJK SC")}';
const html = (root) => { if (!made[root]) { made[root] = path.join(os.tmpdir(), `q-long-${process.pid}-${Object.keys(made).length}.html`); fs.writeFileSync(made[root], buildPage(path.join(root, 'tests/playrun/q-long')).html); } return made[root]; };
async function page(b, root, scene, look, w, h, extra) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 }); p.on('pageerror', (e) => errs.push(`${scene} ${look}：${e.message}`)); await p.route(/^https?:/, (r) => r.abort()); await p.addInitScript(GL);
  await p.goto('file://' + html(root)); await p.addStyleTag({ content: FACE + (extra || '') });
  await p.evaluate((o) => { const s = o.h > 700 ? 34 : 0; window.CHROME_BOX = { bar: s ? 47 : 20, top: s ? 51 : 24, safe: s }; return window.SHOT.open(o); }, { scene, look, pal: 'default', pet: 'peng', w, h, reduced: false });
  p.go = (ms, draw) => p.evaluate(async ([n, d]) => { const S = window.SHOT; window.FAST = true; if (n > 60) await S.to(S.t + n - 60); window.FAST = !d; await S.to(S.t + Math.min(n, 60)); window.FAST = true; }, [ms, draw !== false]);
  await p.evaluate(async () => { const S = window.SHOT; for (let t = 100; t <= 900; t += 100) { window.FAST = t % 300 !== 0; await S.to(t); } window.FAST = true; });
  return p;
}
/** 停在读回复那一屏：回复是 text，量每一块字 */
async function reply(b, root, look, w, big, text) {
  const h = Math.round(w * 2.164), p = await page(b, root, 'choice', look, w, h, `.qs__p,.qs__row{white-space:${root === HERE ? 'normal' : 'nowrap'}!important}.qs__p{opacity:1!important;transition:none!important;font-size:${16.5 * big}px!important;line-height:${28 * big}px!important}`);
  await p.go(2000); await p.evaluate((t) => { const P = window.SHOT.live; P.s._m.view(); P.answer({ index: 0 }); P.set(Object.assign({}, P.kit, { attempts: 1, version: 9, passed: true, finished: true, feedback: t })); }, text); await p.go(300); await p.evaluate(() => window.SHOT.live.settle({ image: '', at: null })); await p.go(1600);
  const r = await p.evaluate((W) => { const out = []; document.querySelectorAll('.qs__p').forEach((e) => { const g = document.createRange(); g.selectNodeContents(e); [...g.getClientRects()].forEach((c) => out.push([c.left, c.right])); }); const ph = document.getElementById('phone').getBoundingClientRect(); return { n: out.length, right: Math.max(...out.map((x) => x[1] - ph.left)), text: [...document.querySelectorAll('.qs__p .qs__row')].map((e) => e.textContent), raw: [...document.querySelectorAll('.qs__p')].map((e) => e.textContent).join('|'), W }; }, w);
  const shot = await p.screenshot(); await p.close(); return { r, shot, h };
}
async function sheet(b, name, rows, cell) {
  const n = Math.max(...rows.map((r) => r.length)), m = await b.newPage({ viewport: { width: n * (cell + 6) + 6, height: 400 }, deviceScaleFactor: 2 });
  await m.setContent(`<style>body{margin:0;background:#777;font:12px/18px "Noto Sans CJK SC";color:#fff}main{display:flex;gap:6px;padding:3px 6px}img{display:block;width:${cell}px}</style>${rows.map((r) => `<main>${r.map(([t, x]) => `<div>${t}<img src="data:image/png;base64,${x.toString('base64')}"></div>`).join('')}</main>`).join('')}`);
  const f = path.join(OUT, `${name}.jpg`); let q = 86; do { await m.screenshot({ path: f, type: 'jpeg', quality: q, fullPage: true }); q -= 7; } while (fs.statSync(f).size > 480 * 1024 && q > 20); await m.close(); console.log(path.basename(f), Math.round(fs.statSync(f).size / 1024), 'KB');
}
const BOTH = [[WAS, '改前'], [HERE, '改后']];
/** 手：顺着第 i 句描到 part 成松手 */
const HAND = async ([i, part]) => { const S = window.SHOT, k = S.live.kid(), m = k.m, r = m.z.m.o[i], spot = (a) => { const l = r.lines.find((q) => a <= q.a0 + q.w) || r.lines[r.lines.length - 1]; return [l.x + a - l.a0, l.y + r.lh / 2]; }; window.FAST = true; m.down(spot(r.s)); for (let a = r.s; a <= r.L * part; a += 6) { m.move(spot(a)); await S.to(S.t + 16); } await S.to(S.t + 200); m.up(); };
const DO = {
  async 回复(b) {
    let bad = 0; const rows = [];
    for (const [root, say] of BOTH) { const row = []; for (const [w, big, i] of [[320, 1, 0], [390, 1, 0], [390, 1.3, 1], [430, 1.15, 2]]) { const o = await reply(b, root, 'stardust', w, big, SAY[i]); row.push([`${say} ${w} 宽 ${big} 倍`, o.shot]); } rows.push(row); }
    const jobs = []; for (const w of [320, 390, 430]) for (const big of [1, 1.15, 1.3]) for (const t of SAY) for (const [root, say] of BOTH) jobs.push([w, big, t, root, say]);
    const got = []; await Promise.all([0, 1, 2].map(async (k) => { for (let j = k; j < jobs.length; j += 3) { const [w, big, t, root, say] = jobs[j], { r } = await reply(b, root, 'stardust', w, big, t), gap = root === HERE ? r.text.join('') !== t : /\n/.test(r.raw), over = r.right > w - 18; if (root === HERE && (gap || over)) bad += 1; got[j] = `${say} ${w} ${big} 倍 第${SAY.indexOf(t) + 1}句：最右 ${Math.round(r.right)}${over ? ' 出去了' : ''}${gap ? ' 多一个空格' : ''}`; } }));
    fs.writeFileSync(path.join(OUT, '回复-量.txt'), got.join('\n') + '\n'); console.log(`改后不对的 ${bad} 处；改前不对的 ${got.filter((x) => /^改前.*(出去了|空格)/.test(x)).length} / ${got.length / 2}`); if (bad) errs.push('改后还有出屏或空格'); await sheet(b, '答完那屏', rows, 260);
  },
  async 长选项(b) {
    const rows = []; for (const [root, say] of BOTH) { const row = []; for (const look of NAMES) { const p = await page(b, root, 'long', look, 390, 844); await p.go(2600, false); await p.evaluate(HAND, [0, 0.6]); await p.go(2400); await p.evaluate(() => { const k = window.SHOT.live.kid(); window.FAST = false; k.m.z.v += 1; k.pen.paint(k.m.z, k.clk.now()); }); row.push([`${say} ${LOOKS[look]} 描六成停手 2.4 秒`, await p.screenshot()]); await p.close(); } rows.push(row); } await sheet(b, '长选项-停手', rows, 240);
  },
  async 短选项(b) {
    for (const [w, h] of [[390, 844], [320, 568]]) { const rows = []; for (const [root, say] of BOTH) { const row = []; for (const look of NAMES) { const p = await page(b, root, 'short', look, w, h); await p.go(3600); await p.evaluate(() => { const k = window.SHOT.live.kid(); window.FAST = false; k.m.z.v += 1; k.pen.paint(k.m.z, k.clk.now()); const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:76px;top:0;bottom:0;width:1px;background:#ff2d55;z-index:99999'; document.body.append(d); }); row.push([`${say} ${LOOKS[look]}`, await p.screenshot()]); await p.close(); } rows.push(row); } await sheet(b, `短选项-${w}x${h}`, rows, 240); }
  },
  async 选字(b) {
    for (const [w, h] of [[390, 844], [320, 568]]) { const rows = []; for (const [root, say] of BOTH) { const row = []; for (const look of NAMES) { const p = await page(b, root, 'spell8', look, w, h); await p.go(3000); await p.evaluate(([H, s]) => { const d = document.createElement('div'); d.style.cssText = `position:fixed;left:0;right:0;top:${H - s - 34}px;height:1px;background:#ff2d55;z-index:99999`; document.body.append(d); const k = window.SHOT.live.kid(), m = k.play && k.play.state().m; window.FAST = false; if (m) m.draw(k.play.state().G.t + 3); }, [h, h > 700 ? 34 : 0]); row.push([`${say} ${LOOKS[look]} 红线离安全区 34`, await p.screenshot()]); await p.close(); } rows.push(row); } await sheet(b, `选字-${w}x${h}`, rows, 240); }
  },
};
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const b = await launch(); try { for (const k of only) if (DO[k]) await DO[k](b); } finally { await b.close(); Object.values(made).forEach((f) => fs.unlinkSync(f)); }
  console.log(errs.length ? `报错：\n${[...new Set(errs)].join('\n')}` : '没有报错'); process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
