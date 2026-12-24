#!/usr/bin/env node
'use strict';
// 把 cmp.js 的原图按时刻拼成并排大图：每一对左网页右小程序，390×844 一比一。每张不超过 300 KB。
//   node tests/playrun/cmp-spell/sheet.js <原图目录> <名字> <出图目录> [时刻前缀…]
//   node tests/playrun/cmp-spell/sheet.js --pick 出.jpg 图.png 图.png…
const fs = require('node:fs'), path = require('node:path');
const { chromium } = require('playwright');
const G = { 1: '1开场', 2: '2按下', 3: '3拖动', 4: '4答错', 5: '5答对', 6: '6收场' }, A = process.argv.slice(2);
const b64 = (f) => (fs.existsSync(f) ? `<img src="data:image/png;base64,${fs.readFileSync(f).toString('base64')}">` : '<i>没有</i>');
async function put(b, file, pairs, cut) {
  const p = await b.newPage({ viewport: { width: pairs.length * 796 + 6, height: 878 } });
  await p.setContent(`<style>body{margin:0;background:#777;font:16px/28px sans-serif;color:#fff}main{display:flex;gap:10px;padding:0 6px 6px}img,i{display:inline-block;width:390px;height:844px;margin-right:3px}div{white-space:nowrap;font-size:16px}</style><main>${pairs.map((x) => `<div>${x.tag}　左网页　右小程序<br>${x.files.map(b64).join('')}</div>`).join('')}</main>`);
  let q = 90, n; do { await p.screenshot({ path: file, type: 'jpeg', quality: q, fullPage: true }); n = fs.statSync(file).size; q -= 7; } while (n > 300 * 1024 && q > 20);
  await p.close();
  // 压得太糊就拆成两张
  if (q + 7 < 70 && pairs.length > 2 && !cut) { fs.unlinkSync(file); const h = Math.ceil(pairs.length / 2); await put(b, file.replace('.jpg', '-1.jpg'), pairs.slice(0, h), 1); await put(b, file.replace('.jpg', '-2.jpg'), pairs.slice(h), 1); return; }
  console.log(file, `${Math.round(n / 1024)} KB Q${q + 7}`);
}
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  if (A[0] === '--pick') { const L = []; for (let i = 2; i < A.length; i += 2) L.push({ tag: path.basename(path.dirname(A[i])) + ' ' + path.basename(A[i]).replace(/-proto\.png|\.png/, ''), files: [A[i], A[i + 1]] }); await put(b, A[1], L); } else {
    const [dir, name, out, ...only] = A, tags = [...new Set(fs.readdirSync(dir).filter((f) => f.endsWith('.png')).map((f) => f.replace(/-(proto|xcx)\.png$/, '')))].sort();
    fs.mkdirSync(out, { recursive: true });
    for (const k of only.length ? only : Object.keys(G)) { const t = tags.filter((x) => x[0] === k); if (t.length) await put(b, path.join(out, `${name}-${G[k]}.jpg`), t.map((x) => ({ tag: x, files: [path.join(dir, `${x}-proto.png`), path.join(dir, `${x}-xcx.png`)] }))); }
  }
  await b.close();
})();
