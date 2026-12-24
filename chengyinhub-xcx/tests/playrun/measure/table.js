/* 把真的字体放进无头浏览器，量每个字多宽，存成 table.json（单位：字号的几倍）。检查用它当「真的」，不用 core/measure.js 自己验自己。
   node table.js <放字体的目录>   目录里是 npm pack 解开的 @fontsource-variable 的 inter、roboto、noto-sans-sc（各自一个子目录，package/ 在里面）。
   ios 用 Inter 代苹方里的西文（SF 不让拿出来用），安卓是 Roboto + 思源黑体，noto 是全用思源，wqy 是云端自带的文泉驿。不是真机。 */
'use strict';
const { document } = globalThis;
const fs = require('fs'), path = require('path'), http = require('http'), { chromium } = require('playwright'), DIR = path.resolve(process.argv[2] || '.');
const PK = { inter: 'inter', roboto: 'roboto', noto: 'noto-sans-sc' }, STACK = { ios: '"Inter Variable","Noto Sans SC Variable"', android: '"Roboto Variable","Noto Sans SC Variable"', noto: '"Noto Sans SC Variable"', wqy: '"WenQuanYi Zen Hei"' };
const ASC = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join(''), MARK = '，。！？、；：…—～·「」『』“”‘’（）《》【】％°', HAN = '国我就赢掷你点一的了';
(async () => {
  const s = http.createServer((q, r) => { const f = path.join(DIR, path.normalize(decodeURIComponent(q.url)).replace(/^(\.\.[/\\])+/, '')); if (q.url === '/') { r.writeHead(200, { 'content-type': 'text/html;charset=utf-8' }); return r.end(Object.values(PK).map(k => `<link rel="stylesheet" href="/${k}/package/index.css">`).join('') + '<canvas></canvas>'); } fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': f.endsWith('.css') ? 'text/css' : 'font/woff2' }); r.end(b); }); });
  await new Promise(ok => s.listen(0, '127.0.0.1', ok)); const b = await chromium.launch(), p = await b.newPage(); await p.goto(`http://127.0.0.1:${s.address().port}/`);
  const out = await p.evaluate(async ([STACK, chars]) => {
    const c = document.querySelector('canvas').getContext('2d'), o = {};
    for (const [k, f] of Object.entries(STACK)) for (const w of [500, 600, 800]) { const font = `${w} 100px ${f}`; await document.fonts.load(font, chars); c.font = font; const t = o[`${k}|${w}`] = {}; for (const z of chars) t[z] = Math.round(c.measureText(z).width * 10) / 1000; }
    const n = [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family); return { o, n: [...new Set(n)] };
  }, [STACK, ASC + MARK + HAN]);
  await b.close(); s.close(); console.log('装上的字体', out.n); fs.writeFileSync(path.join(__dirname, 'table.json'), JSON.stringify(out.o)); for (const k of Object.keys(out.o)) console.log(k, ['国', '1', '8', 'M', '…', '“', '，'].map(c => c + out.o[k][c]).join(' '));
})();
