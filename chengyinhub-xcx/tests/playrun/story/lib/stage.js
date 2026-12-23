'use strict';
/* 把组件文件送进无头浏览器，开几页同时跑 */
const fs = require('fs'), path = require('path'), zlib = require('zlib'), http = require('http');
const HERE = path.join(__dirname, '..'), OWN = path.resolve(HERE, '../../..');
const isText = (f) => /\.(js|json|wxml|wxss|wxs)$/.test(f);
const walk = (d, o = []) => { if (!fs.existsSync(d)) return o; fs.readdirSync(d, { withFileTypes: true }).forEach((e) => { const f = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== 'node_modules') walk(f, o); } else o.push(f); }); return o; };

/* playrun 全部，加上它 require / 引用到的外面的文件 */
function collect(root) {
  const F = {}, todo = walk(path.join(root, 'pages/playrun')).filter(isText).map((f) => path.relative(root, f).split(path.sep).join('/'));
  if (fs.existsSync(path.join(root, 'app.wxss'))) todo.push('app.wxss');
  const add = (rel) => { if (rel && !(rel in F) && fs.existsSync(path.join(root, rel)) && fs.statSync(path.join(root, rel)).isFile()) todo.push(rel); };
  while (todo.length) {
    const f = todo.pop(); if (f in F) continue; const s = F[f] = fs.readFileSync(path.join(root, f), 'utf8'), at = (p) => (p[0] === '/' ? p.slice(1) : path.posix.join(path.posix.dirname(f), p));
    if (/\.(js|wxs)$/.test(f)) for (const m of s.matchAll(/require(?:\.async)?\(\s*['"]([^'"]+)['"]/g)) [at(m[1]), at(m[1]) + '.js', at(m[1]) + '/index.js'].forEach(add);
    if (/\.wxss$/.test(f)) for (const m of s.matchAll(/@import\s+["']([^"']+)/g)) add(at(m[1]));
    if (/\.wxml$/.test(f)) for (const m of s.matchAll(/<(?:wxs|import|include)[^>]*src="([^"]+)"/g)) add(at(m[1]));
    if (/\.json$/.test(f)) { let j = {}; try { j = JSON.parse(s); } catch (_) { /* 坏 JSON 由接口那条报 */ } Object.values(j.usingComponents || {}).forEach((p) => ['.js', '.json', '.wxml', '.wxss', '/index.js', '/index.json', '/index.wxml', '/index.wxss'].forEach((x) => add(at(p) + x))); }
  }
  const lt = 'pages/play/look-tokens.wxss'; if (!(lt in F)) F[lt] = fs.readFileSync(path.join(fs.existsSync(path.join(root, lt)) ? root : OWN, lt), 'utf8');
  return F;
}
const hash = (s) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
function picture(u) { const h = hash(u), a = h % 360, pet = /pet/.test(u); return `<svg xmlns="http://www.w3.org/2000/svg" width="${pet ? 240 : 640}" height="${pet ? 288 : 480}" viewBox="0 0 64 48"${pet ? ' preserveAspectRatio="none"' : ''}>${pet ? `<circle cx="32" cy="24" r="20" fill="hsl(${a},80%,55%)"/>` : `<rect width="64" height="48" fill="hsl(${a},45%,38%)"/><circle cx="${10 + h % 40}" cy="20" r="11" fill="hsl(${(a + 120) % 360},60%,60%)"/>`}</svg>`; }

function png(buf) {
  let p = 8, w, h, ct, id = [];
  while (p < buf.length) { const n = buf.readUInt32BE(p), t = buf.toString('latin1', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + n); if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; } else if (t === 'IDAT') id.push(d); p += n + 12; }
  const c = ct === 6 ? 4 : 3, r = zlib.inflateSync(Buffer.concat(id)), sl = w * c, o = Buffer.alloc(sl * h);
  for (let y = 0; y < h; y++) { const f = r[y * (sl + 1)], q = y * (sl + 1) + 1; for (let x = 0; x < sl; x++) { const a = x >= c ? o[y * sl + x - c] : 0, b = y ? o[(y - 1) * sl + x] : 0, e = x >= c && y ? o[(y - 1) * sl + x - c] : 0; let v = 0; if (f === 1) v = a; else if (f === 2) v = b; else if (f === 3) v = (a + b) >> 1; else if (f === 4) { const k = a + b - e, A = Math.abs(k - a), B = Math.abs(k - b), C = Math.abs(k - e); v = A <= B && A <= C ? a : B <= C ? b : e; } o[y * sl + x] = (r[q + x] + v) & 255; } }
  return { w, h, at: (x, y) => { x = Math.max(0, Math.min(w - 1, Math.round(x))); y = Math.max(0, Math.min(h - 1, Math.round(y))); const i = y * sl + x * c; return [o[i], o[i + 1], o[i + 2]]; } };
}

async function stage(root, workers, shared) {
  const F = collect(root);
  const html = '<!doctype html><meta charset="utf-8"><style id="app-css"></style><body><script>' + ['lib/wxml.js', 'lib/mini.js'].map((f) => fs.readFileSync(path.join(HERE, f), 'utf8')).join('\n').replace(/<\/script/g, '<\\/script') + '</script>';
  const srv = http.createServer((q, s) => {
    const u = new URL(q.url, 'http://x');
    if (u.pathname === '/') { s.setHeader('content-type', 'text/html; charset=utf-8'); return s.end(html); }
    if (u.pathname === '/__files') { s.setHeader('content-type', 'application/json'); return s.end(JSON.stringify(F)); }
    if (u.pathname === '/__img') { const w = u.searchParams.get('u') || ''; if (/missing|fail/.test(w)) { s.statusCode = 404; return s.end(); } s.setHeader('content-type', 'image/svg+xml'); return s.end(picture(w)); }
    if (u.pathname.startsWith('/__file/')) { const f = path.resolve(root, decodeURIComponent(u.pathname.slice(8))); if (f.startsWith(root + path.sep) && fs.existsSync(f) && fs.statSync(f).isFile()) { s.setHeader('content-type', { '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' }[path.extname(f)] || 'application/octet-stream'); return s.end(fs.readFileSync(f)); } }
    s.statusCode = 404; s.end();
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const url = 'http://127.0.0.1:' + srv.address().port + '/';
  const b = shared || await launch(), all = [];
  const fresh = async () => { const c = await b.newContext({ viewport: { width: 390, height: 844 } }); all.push(c); const p = await c.newPage(); p.setDefaultTimeout(30000); await p.goto(url); await p.evaluate(async () => { Object.assign(MINI.F, await (await fetch('/__files')).json()); }); return p; };
  const idle = [], wait = []; for (let i = 0; i < workers; i++) { const p = await fresh(); idle.push(p); }
  async function run(size, fn) {
    const p = idle.pop() || await new Promise((r) => wait.push(r));
    try { const v = p.viewportSize(); if (v.width !== size[0] || v.height !== size[1]) await p.setViewportSize({ width: size[0], height: size[1] }); return await fn(p); } finally { const w = wait.shift(); if (w) w(p); else idle.push(p); }
  }
  const shot = async (p, o) => png(await p.screenshot(Object.assign({ type: 'png' }, o)));
  return { run, shot, browser: b, url, F, close: async () => { if (shared) await Promise.all(all.map((c) => c.close())); else await b.close(); srv.close(); } };
}
const launch = () => require('playwright').chromium.launch();
module.exports = { stage, launch, collect, walk, png, OWN };
