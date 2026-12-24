// 小程序那本每一段：处理器一帧几毫秒（只算 JS 发指令，不等画完）、几次绘制、几万三角形、传几张图、占多少显存、每个像素画了几层。
//   WEB=<网页的 proto/run> node ms.js time|thick [省到第几档] [390x844] [每段几帧]   time 量毫秒，thick 数层数，两个分开跑
const { chromium } = require('playwright'), { serve, mini, ARGS, trip, photos } = require('./compare.js'), [, , mode = 'time', save = '0', size = '390x844', count = '60'] = process.argv, [W, H] = size.split('x').map(Number), dpr = 1.5;
const SEGS = [['飞进来', 'pass', 0, 1060], ['落地荡开', 'pass', 1060, 1560], ['掀开', 'pass', 1560, 2260], ['连翻六张', 'pass', 2260, 3870], ['照片落下', 'pass', 3870, 5600], ['等盖章', 'pass', 5600, 6600], ['盖章', 'press', 0, 1700], ['再翻三张', 'tally', 0, 1500], ['清点', 'tally', 1500, 3420], ['等回票夹', 'tally', 3420, 4420], ['合上', 'home', 0, 1860], ['书退走票升上来', 'home', 1860, 3760]];
(async () => {
  const [srv, base] = await serve(), b = await chromium.launch({ args: ARGS }), p = await (await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: dpr })).newPage(); p.on('pageerror', (e) => console.log(e.message));
  const px = 'data:image/png;base64,' + (await p.screenshot()).toString('base64'), info = await mini(p, base, { trip, photos, W, H, dpr, ticket: { card: px, cover: px } }, mode === 'thick' ? '?thick' : ''), L = {}; info.laps.forEach(([n, v]) => { const q = L[n] || (L[n] = [0, 0, 0]); q[0] += 1; q[1] += v; q[2] = Math.max(q[2], v); });
  if (mode === 'time') { console.log('准备一共', info.all, '毫秒；显存', info.memory.map((v) => (v / 1048576).toFixed(1)).join(' 最高 '), 'MB；uniform', info.most); console.log(Object.entries(L).map(([n, q]) => `${n} ${q[0]}次 共${q[1]} 最长${q[2]}`).join('；')); }
  const R = await p.evaluate(async ([segs, thick, lv, num]) => {
    book.save(lv); const out = [], FROM = { pass: 0, press: 5600, tally: 7300, home: 10720 };
    for (const [n, k, a, z] of segs) {
      const T = [], S = []; let calls = 0, tri = 0, up = 0, peak = 0, sum = 0, m = 0; const N = thick ? 6 : num;
      for (let i = 0; i < N; i += 1) { const t = a + (z - a) * (i + .5) / N; C.calls = C.tri = C.tex = 0;
        if (thick) { const f = gl.blendFunc.bind(gl); gl.blendFunc = () => f(gl.ONE, gl.ONE); const en = gl.disable.bind(gl); gl.disable = (v) => { if (v !== gl.BLEND) en(v); }; const cc = gl.canvas; gl.clearColor(0, 0, 0, 0); gl.clearColor = () => {}; gl.viewport(0, 0, cc.width, cc.height); gl.clear(gl.COLOR_BUFFER_BIT); book.scene(k, t, FROM[k] + t); delete gl.clearColor; gl.blendFunc = f; gl.disable = en; const d = new Uint8Array(cc.width * cc.height * 4); gl.readPixels(0, 0, cc.width, cc.height, gl.RGBA, gl.UNSIGNED_BYTE, d); let s = 0; for (let q = 0; q < d.length; q += 4) s += d[q]; s /= d.length / 4; sum += s; m = Math.max(m, s); } else { const t0 = performance.now(); book.scene(k, t, FROM[k] + t); const t1 = performance.now(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); T.push(t1 - t0); S.push(performance.now() - t0); }
        calls = Math.max(calls, C.calls); tri = Math.max(tri, C.tri); up = Math.max(up, C.tex); await new Promise((r) => setTimeout(r)); }
      T.sort((x, y) => x - y); S.sort((x, y) => x - y); out.push(thick ? [n, (sum / N).toFixed(2), m.toFixed(2)] : [n, T[N / 2].toFixed(2), T[Math.floor(N * .95)].toFixed(2), calls, (tri / 1e4).toFixed(2), up, S[N / 2].toFixed(0)]);
    } return out; }, [SEGS, mode === 'thick', +save, +count]);
  console.log(mode === 'thick' ? '段 | 平均层数 | 最多' : '段 | 处理器中位 | 最慢5% | 绘制 | 万三角形 | 传图 | 软件画完'); R.forEach((r) => console.log(r.join(' | '))); await b.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
