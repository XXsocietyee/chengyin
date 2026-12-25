// 两个仓库根各画一遍，每个跨页逐点比：node same.js <挪前的根> <挪后的根> <外观,外观> <样例名,样例名>。差 0 才算一样。老的检出里这套脚本还在 artifacts-full
const P = 'chengyinhub-xcx/tests/playrun/passport-full';
const { chromium } = require('playwright'), { execFileSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), [, , a, b, looks, names] = process.argv, T = fs.mkdtempSync(path.join(os.tmpdir(), 'same-'));
(async () => {
  [a, b].forEach((r, i) => { const o = execFileSync(process.execPath, [[P + '/all/shots.js', 'artifacts-full/all/shots.js'].map((f) => path.join(r, f)).find(fs.existsSync), path.join(T, `${i}`), looks, names], { env: { ...process.env, ROOT: r }, encoding: 'utf8' }); if (!o.includes('没有报错')) console.log(o); });
  const F = fs.readdirSync(path.join(T, '0')), G = fs.readdirSync(path.join(T, '1')), w = await chromium.launch(), p = await w.newPage(); let bad = F.length !== G.length ? 1 : 0;
  for (const f of F) { const u = [0, 1].map((i) => `data:image/png;base64,${fs.readFileSync(path.join(T, `${i}`, f)).toString('base64')}`), d = await p.evaluate(async (L) => { const [x, y] = await Promise.all(L.map(async (s) => { const i = new Image(); i.src = s; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; })); let n = 0; for (let i = 0; i < x.length; i += 1) if (x[i] !== y[i]) n += 1; return x.length === y.length ? n : -1; }, u); if (d) { bad += 1; console.log(f, '差', d); } }
  console.log(`${F.length} 张，不一样的 ${bad} 张`); await w.close(); fs.rmSync(T, { recursive: true }); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
