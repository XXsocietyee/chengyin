'use strict';
/* 护照清点页上的名字，改前改后。两棵树里的样例名字临时换成下面这几个（只在临时树里改，不进仓库）。
   FONT=<noto-sans-sc 目录> node 名字.js <改前树> <改后树> <输出目录> */
const fs = require('fs'), path = require('path');
const [OLD, NEW, OUT] = process.argv.slice(2).map((p) => path.resolve(p)); fs.mkdirSync(OUT, { recursive: true });
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'], CN = ['星尘', '纸本', '末世', '城市'];
for (const r of [OLD, NEW]) {
  const f = path.join(r, 'chengyinhub-xcx/tests/playrun/passport-samples.js');
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace("['拾光者', '雨夜归人', '守信的人']", "['守信的人们', '旧书店的老板', '雨夜里归来的旅人']").replace("name: '旧书店的老板', image", "name: '在旧书店门口等雨停的那人', image").replace("name: '守夜人', image", "name: '老邮局门口的长椅', image"));
}
(async () => {
  const shots = {}; let br;
  for (const [tag, root] of [['改前', OLD], ['改后', NEW]]) {
    process.env.ROOT = root; const file = ['chengyinhub-xcx/tests/playrun/passport-full/all/kit.js', 'artifacts-full/all/kit.js'].map((f) => path.join(root, f)).find(require('fs').existsSync); const { launch } = require(file), k = await launch();
    for (const W of [390, 320]) for (const look of LOOKS) {
      const { p } = await k.open({ look, name: '补齐', size: [W, W === 390 ? 844 : 568], dpr: 2, view: 1, cover: {} });
      const end = await p.evaluate(() => book.sheets + 1 + (opened.tail || []).length);
      for (let at = await p.evaluate(() => book.sheets + 1); at <= end; at += 1) { await p.evaluate(async (i) => { for (const j of [i - 1, i]) if (j >= 0 && j !== book.sheets && j < book.sheets + 1 + (opened.tail || []).length) await fetchSheet(j); go(i); }, at); shots[`${tag}-${W}-${look}-${at}`] = await p.screenshot(); }
      await p.context().close();
    }
    if (k.errs.length) console.log(tag, [...new Set(k.errs)].slice(0, 5));
    br = k;
    if (tag === '改前') await k.close();
  }
  const { chromium } = require('playwright'), b = await chromium.launch();
  for (const W of [390, 320]) {
    const p = await b.newPage({ viewport: { width: 600, height: 200 } });
    const pages = [...new Set(Object.keys(shots).filter((q) => q.startsWith(`改后-${W}-`)).map((q) => +q.split('-')[3]))].sort((a, c) => a - c);
    await p.setContent(`<style>body{margin:0;padding:8px;background:#777;color:#fff;font:14px sans-serif;width:max-content}td{vertical-align:top}img{display:block;width:300px}</style>` + pages.map((at) => `<table><tr>${CN.map((c) => `<th>${c} 改前</th><th>${c} 改后</th>`).join('')}</tr><tr>${LOOKS.map((l) => ['改前', '改后'].map((t) => { const s = shots[`${t}-${W}-${l}-${at}`]; return `<td>${s ? `<img src="data:image/png;base64,${s.toString('base64')}">` : ''}</td>`; }).join('')).join('')}</tr></table>`).join(''));
    await p.screenshot({ path: path.join(OUT, `名字-改前改后-${W}.jpg`), fullPage: true, type: 'jpeg', quality: 82 }); await p.close();
  }
  await b.close(); await br.close(); console.log('好了');
})().catch((e) => { console.error(e); process.exit(1); });
