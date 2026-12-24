// 骰子画布的对照。约一分钟。只盖下面一段的只剩老手机（一边最多 1365），新手机一直整屏。
// node tests/playrun/canvas-1224/shoot.js check           每一帧：只盖一段画出来的，和同样倍数、整屏都画的，逐点一样；整屏那份在这一段上面一个点都没有
// node tests/playrun/canvas-1224/shoot.js shots <改之前的 chengyinhub-xcx> <出图目录>   改前改后同一刻，3 倍屏，整张 png；拼图见 sheet.py
'use strict';
const fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const X = path.resolve(__dirname, '../../..'), [how, old, out] = process.argv.slice(2), W = 407, H = 888, DPR = 3, CUT = 1240;   // CUT：老手机那一段画到 2 倍是多少像素高
const { bundle } = require(path.join(X, 'scripts/dice-shot/bundle.js')), entry = (x) => path.join(x, 'pages/playrun/components/run-duel/test/entry.js'), css = fs.readFileSync(path.join(X, 'pages/playrun/components/run-duel/index.wxss'), 'utf8');
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'], RAND = 'window.seed=()=>{let s=7;Math.random=()=>(s=s*48271%2147483647)/2147483647};seed();';
const now = bundle(entry(X), 'NOW'), CASE = "name:'mid-20',case:{stat:{hp:3,sta:5,luck:3}}";
/* 哪种手机只看 wx 怎么说：内存小的只盖一段，2 倍屏的新手机整屏，两边都是 2 倍 */
const OLD = [3, 2800], NEW = [3, 8192], TWO = [2, 8192];
async function open(b, js, scale, [ratio, memory]) {
  const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: scale }); p.on('pageerror', (e) => { console.log(e.message); process.exitCode = 1; });
  await p.setContent(`<style>body{margin:0}#p{position:relative;width:${W}px;height:${H}px;overflow:hidden;background:#111}${css}</style><div id="p"></div>`); /* ds-ok 截图垫底 */
  await p.evaluate(`window.wx={getWindowInfo:()=>({pixelRatio:${ratio}}),getDeviceInfo:()=>({memorySize:'${memory}'}),getStorageSync:()=>'',setStorageSync(){}};` + RAND); for (const s of js) await p.addScriptTag({ content: s }); return p;
}
/* 一台戏：每八帧真画一次（软件渲染慢），记下整张的指纹；整屏那份另记这一段上面有没有东西 */
const RUN = async ([lib, look, more, cut]) => {
  window.seed(); const m = window[lib].mount(document.getElementById('p'), Object.assign({ look, pal: 'default', name: 'mid-20', W: 407, H: 888 }, more)), S = m.stage, s = S.scene, gl = s.gl, draw = s.draw, log = []; let n = 0;
  let last = 0; s.draw = () => { if (S.flow.st === 'in' || (n++ && s.t - last < 0.12)) return; last = s.t; draw(); const w = gl.drawingBufferWidth, h = Math.min(cut, gl.drawingBufferHeight), a = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a); let f = 0; const q = new Uint32Array(a.buffer); for (let i = 0; i < q.length; i++) f = (f * 31 + q[i]) | 0;
    let above = 0; const r = gl.drawingBufferHeight - h; if (r > 0) { const u = new Uint8Array(w * r * 4); gl.readPixels(0, h, w, r, gl.RGBA, gl.UNSIGNED_BYTE, u); for (let i = 3; i < u.length; i += 4) if (u[i]) above++; } log.push([S.flow.st, w, gl.drawingBufferHeight, f, above]); };
  await m.until('wait'); await m.go(900); S.flow.cast([0.15, -1.3]); for (let i = 0; i < 40; i++) { await m.go(64); if (S.flow.st === 'show') break; } await m.until('show'); const end = [m.cv.width, m.cv.height, m.cv.style.height]; m.stage.free(); return { log, end };
};
async function check(b, look) {
  const a = await open(b, [now], 1, OLD), r = await open(b, [now], 1, TWO);
  const [x, y] = await Promise.all([a.evaluate(RUN, ['NOW', look, { dpr: 3 }, CUT]), r.evaluate(RUN, ['NOW', look, { dpr: 2 }, CUT])]);
  let same = 0, bad = 0, whole = 0, above = 0; x.log.forEach((f, i) => { if (f[2] !== CUT) { whole++; return; } const g = y.log[i]; if (g && f[3] === g[3]) same++; else bad++; if (g && g[4]) above++; });
  console.log(look, `只盖一段的 ${same + bad} 帧：逐点一样 ${same}，不一样 ${bad}，上面漏画 ${above}；换回整屏的 ${whole} 帧；分出高下时画布 ${x.end.join(' × ')}`); if (bad || above || same < 20 || x.end[0] !== 625) process.exitCode = 1;
  await a.close(); await r.close();
}
async function shots(b, look) {
  fs.mkdirSync(out, { recursive: true }); const was = bundle(entry(path.resolve(old)), 'WAS');
  await Promise.all([['WAS', was, { dpr: 2, most: 3 }], ['NOW', now, { dpr: 3 }]].map(async ([lib, js, more]) => {
    const p = await open(b, [js], DPR, NEW), shot = async (k) => { const px = await p.evaluate(() => [M.cv.width, M.cv.height]); await p.screenshot({ path: path.join(out, `${look}-${k}-${lib}.png`) }); const d = await p.evaluate(() => { const q = M.stage.die.at(); return [q.x, q.y, q.r].map((v) => Math.round(v * 100) / 100); }); fs.writeFileSync(path.join(out, `${look}-${k}-${lib}.json`), JSON.stringify(d)); if (look === 'stardust') console.log(k, lib, px.join('×'), (px[0] * px[1] / 1e4).toFixed(0) + ' 万'); };
    await p.evaluate(`(async () => { seed(); window.M = window.${lib}.mount(document.getElementById('p'), Object.assign({ look: '${look}', pal: 'default', W: ${W}, H: ${H}, ${CASE} }, ${JSON.stringify(more)})); await M.until('wait'); await M.go(400); const s = M.stage.scene, d = s.draw; let on = false; s.draw = () => on && d(); window.still = () => { on = true; s.draw(); on = false; }; still(); })()`); await shot('手里');
    await p.evaluate('(async () => { M.stage.flow.cast([0.15, -1.3]); await M.go(480); still(); })()'); await shot('飞');
    await p.evaluate("(async () => { await M.until('sum'); await M.go(96); still(); })()"); await shot('停下');
    await p.evaluate("(async () => { await M.until('show'); await M.go(700); still(); })()"); await shot('赢'); await p.close();
  }));
}
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  await Promise.all(LOOKS.map((l) => (how === 'shots' ? shots : check)(b, l))); await b.close();
})();
