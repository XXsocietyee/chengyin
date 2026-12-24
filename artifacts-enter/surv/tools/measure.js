/* node measure.js 量每帧：处理器毫秒（显卡调用换成空的，只算自己的脚本）、绘制次数、三角形、贴图字节、准备时最长的一口气；再比交接三张 */
const {chromium} = require(process.env.PW || 'playwright'), {html, online} = require('./page.js');
(async () => {
  const b = await chromium.launch({args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']}), p = await b.newPage({viewport: {width: 390, height: 844}, deviceScaleFactor: 1.5});
  await p.route('**/__enter', r => r.fulfill({contentType: 'text/html;charset=utf-8', headers: {'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp'}, body: html()})); await p.goto((process.argv[2] || 'http://127.0.0.1:8811') + '/__enter');
  const r = await p.evaluate(async set => {
    const out = {}; out.prep = await open2({W: 390, H: 844, D: 1.5, covers: ['assets/dream/cover.jpg', 'assets/dream/any/poster.jpg', 'assets/dream/any/shop.jpg'], idle: 'pet/idle.webp', set});
    /* 交接三张：前半最后一格、盖布、后半第一格 */ const px = gl => { const a = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4); gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; };
    fr.draw(E.HAND); const a = px(pic.ga); bk.draw(E.HAND); const c = px(pic.gb), w = pic.ga.drawingBufferWidth, h = pic.ga.drawingBufferHeight, v = cov.getContext('2d').getImageData(0, 0, w, h).data; let d1 = 0, d2 = 0, open = 0, lo = 255, hi = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 4; k++) { const i = (y * w + x) * 4 + k, j = ((h - 1 - y) * w + x) * 4 + k; d1 = Math.max(d1, Math.abs(a[i] - c[i])); d2 = Math.max(d2, Math.abs(a[i] - v[j])); if (k === 3 && a[i] < 255) open++; if (k === 1) { lo = Math.min(lo, a[i]); hi = Math.max(hi, a[i]); } } out.hand = {前后最大差: d1, 前和盖布最大差: d2, 没盖住的点: open, 绿最暗最亮: [lo, hi]};
    const count = (gl, f) => { let n = 0, tri = 0; const A = gl.drawArrays, B = gl.drawElements; gl.drawArrays = (m, i, c) => { n++; tri += m === gl.TRIANGLES ? c / 3 : c - 2; }; gl.drawElements = (m, c) => { n++; tri += c / 3; }; f(); gl.drawArrays = A; gl.drawElements = B; return [n, Math.round(tri)]; };
    const mute = gl => { const ks = []; for (const k in gl) if (typeof gl[k] === 'function') { ks.push(k); gl[k] = () => 0; } return () => ks.forEach(k => delete gl[k]); };
    const seg = (name, gl, ts, f) => { const cs = ts.map(t => count(gl, () => f(t))), un = mute(gl), ms = []; for (let r = 0; r < 12; r++) for (const t of ts) { const s = performance.now(); f(t); if (r > 2) ms.push(performance.now() - s); } un(); ms.sort((x, y) => x - y); const med = k => cs.map(x => x[k]).sort((x, y) => x - y); out[name] = {处理器中位: +ms[ms.length >> 1].toFixed(3), 最慢百分之五: +ms[ms.length * .95 | 0].toFixed(3), 绘制次数: [med(0)[0], med(0)[cs.length - 1]], 三角形: [med(1)[0], med(1)[cs.length - 1]]}; };
    const run = (a, b) => { const q = []; for (let t = a; t < b; t += 1000 / 60) q.push(t); return q; };
    seg('前半 0-2640', pic.ga, run(0, 2640), t => fr.draw(t)); seg('后半 2640-4910', pic.gb, run(2640, 4910), t => bk.draw(t)); seg('等骰子 8 秒', pic.gb, run(0, 8000), t => bk.wait(t));
    out.贴图 = {前半MB: +(fr.G.bytes / 1048576).toFixed(1), 后半MB: +(bk.G.bytes / 1048576).toFixed(1)};
    /* 准备：两次让一帧之间最长多久 */ const gaps = []; let s = performance.now(); const o = oo(pic.gb); o.rest = () => { gaps.push(performance.now() - s); return new Promise(r => setTimeout(() => { s = performance.now(); r(); }, 0)); }; const again = await E.back(o); again.off(); out.后半准备一口气 = {段数: gaps.length, 最长: gaps.map((x, i) => [+x.toFixed(1), i]).sort((x, y) => y[0] - x[0]).slice(0, 6), 合计: +gaps.reduce((x, y) => x + y, 0).toFixed(0)};
    fr.off(); bk.off(); out.收掉以后报错 = [pic.ga.getError(), pic.gb.getError()]; return out;
  }, online());
  console.log(JSON.stringify(r, null, 1)); await b.close();
})().catch(e => { console.error(e.message.slice(0, 2000)); process.exit(1); });
