#!/usr/bin/env node
/* 把原型里宠物模式的东西一样样拍成透明底的 webp，放在本目录，并写一份 list.json。不进小程序包。
   用法：node export.js <原型的 proto/run/site 目录>      需要能 require('playwright')
   画法和原型 PLAY3.pic 完全一样，只是把画布从 180 放大，再裁掉四周的空白。
   list.json：id 代号，kind o 大件 / p 零件 / c 纸，name 中文名，w h bytes，
     scale 站在宠物旁边时有几个宠物身高那么高，直接当 run-ground things() 的 scale 用。 */
const fs = require('fs'), path = require('path'), http = require('http');
const { chromium } = require('playwright');
const SITE = path.resolve(process.argv[2] || '/tmp/proto/proto/run/site'), OUT = __dirname, LONG = { o: 480, p: 240, c: 240 }, MAX = 700 * 1024;
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };

(async () => {
  const srv = http.createServer((q, r) => {
    const f = path.join(SITE, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
    if (!f.startsWith(SITE + path.sep) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  });
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  try {
    const p = await b.newPage(); await p.goto(`http://127.0.0.1:${srv.address().port}/`); await p.waitForFunction(() => typeof PROPS !== 'undefined' && typeof LEGS !== 'undefined'); await p.evaluate(() => document.fonts.ready);
    const all = await p.evaluate(async LONG => {
      const R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }), size = R.setSize.bind(R), out = []; R.setClearColor(0, 0); let N = 0; R.setSize = () => size(N, N, false);
      const PU = 5.58, boxH = o => { const q = new THREE.Box3().setFromObject(o); return q.max.y - q.min.y; };
      const names = { o: LEGS.ON, p: LEGS.PN, c: LEGS.CN };
      for (const kind of ['o', 'p', 'c']) for (const id of Object.keys(names[kind])) {
        N = LONG[kind] * 3; const url = PROPS.pic(R, kind, id); if (!url) { out.push({ id, kind, miss: 1 }); continue; }
        const im = new Image(); im.src = url; await im.decode(); const c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0);
        const d = x.getImageData(0, 0, N, N).data; let l = N, t = N, r = 0, e = 0; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (d[(j * N + i) * 4 + 3] > 8) { if (i < l) l = i; if (i > r) r = i; if (j < t) t = j; if (j > e) e = j; }
        const w = r - l + 1, h = e - t + 1, k = LONG[kind] / Math.max(w, h), a = document.createElement('canvas'); a.width = Math.round(w * k); a.height = Math.round(h * k); const y = a.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(c, l, t, w, h, 0, 0, a.width, a.height);
        let scale; if (kind === 'o') { const o = PROPS.O[id](); scale = o.h * (o.k || 1) / PU; } else if (kind === 'p') scale = boxH(PROPS.part(id)) * 1.15 / PU; else scale = boxH(PROPS.paper(id)) * .2;
        out.push({ id, kind, name: names[kind][id], w: a.width, h: a.height, scale: +scale.toFixed(2), cut: l === 0 || t === 0 || r === N - 1 || e === N - 1, data: a.toDataURL('image/webp', .82).split(',')[1] });
      } return out;
    }, LONG);
    const bad = all.filter(q => q.miss || q.cut); if (bad.length) console.warn('没拍到或被切边：' + bad.map(q => q.kind + ':' + q.id).join(' '));
    let sum = 0; const list = all.filter(q => !q.miss).map(({ data, cut, miss, ...q }) => { const buf = Buffer.from(data, 'base64'), file = `${q.kind}-${q.id}.webp`; fs.writeFileSync(path.join(OUT, file), buf); sum += buf.length; return { ...q, file, bytes: buf.length }; });
    fs.writeFileSync(path.join(OUT, 'list.json'), JSON.stringify(list, null, 1) + '\n'); console.log(`${list.length} 张，共 ${(sum / 1024).toFixed(0)} KB`); if (sum > MAX) { console.error('超过 700 KB'); process.exitCode = 1; }
  } finally { await b.close(); srv.close(); }
})().catch(e => { console.error(e); process.exit(1); });
