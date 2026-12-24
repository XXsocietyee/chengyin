#!/usr/bin/env node
'use strict';
// 字体晚到：题先出来，那几个字空着，到了再写。画布上的字全走 pen.js 描轮廓，浏览器里没装同名字体，出来就是它描的。
//   字体：tools/run-assets 里 python fonts.py 切出来的 out/fonts-1/（ma-shan-zheng 1,597,628 字节、lxgw-wenkai 815,452 字节，和线上同一份）
//   node tests/playrun/q-face/late.js choice cyber --font ../../tools/run-assets/out/fonts-1 --ms 1200 --proto ../../web --out 目录      --ms -1 一直不到
const fs = require('fs'), path = require('path'), zlib = require('zlib'), { chromium } = require('playwright');
const { both, args } = require('../cmp-sorting/lib.js'), W = require('../../../pages/playrun/core/woff2.js');
const V = process.argv, cut = (k, d) => { const i = V.indexOf(k); return i < 0 ? d : V.splice(i, 2)[1]; }, file = cut('--font'), ms = Number(cut('--ms', 1200)), kind = V.splice(2, 1)[0], A = args('/tmp/late');
const one = (n) => { const F = fs.readFileSync(path.join(file, n)), h = W.head(F.buffer.slice(F.byteOffset, F.byteOffset + F.length)); return [F.toString('base64'), zlib.brotliDecompressSync(F.subarray(h.from, h.from + h.size)).toString('base64')]; };
const SET = { 'ma-shan-zheng': one('ma-shan-zheng.woff2'), 'lxgw-wenkai': one('lxgw-wenkai.woff2') };
const PHONE = ([SET, late]) => {   // 微信那几个接口
  const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer, disk = new Map(), F2 = {
    readFile: (o) => (disk.has(o.filePath) ? o.success({ data: disk.get(o.filePath) }) : o.fail()), mkdir: (o) => o.success(), copyFile: (o) => { disk.set(o.destPath, disk.get(o.srcPath)); o.success(); }, unlink: (o) => o.success(), writeFile: (o) => o.success(), readCompressedFile: (o) => o.success({ data: bytes(SET[/WenKai/.test(o.filePath) ? 'lxgw-wenkai' : 'ma-shan-zheng'][1]) }) };
  [...document.fonts].filter((x) => /CyMaShan|CyWenKai/.test(x.family)).forEach((x) => document.fonts.delete(x));
  const mine = { env: { USER_DATA_PATH: 'u' }, getFileSystemManager: () => F2, base64ToArrayBuffer: bytes, loadFontFace: (o) => { window.INSTALL = window.INSTALL || []; if (/^url\("data/.test(o.source)) new FontFace(o.family, o.source).load().then((x) => document.fonts.add(x)); o.success(); },
    downloadFile: (o) => { if (!/woff2$/.test(o.url)) { o.fail({}); return; } if (late >= 0) setTimeout(() => { const n = o.url.split('/').pop().replace('.woff2', ''); disk.set(n, SET[n][0]); o.success({ statusCode: 200, tempFilePath: n }); }, late); } };
  let now; Object.defineProperty(window, 'wx', { get: () => now, set: (v) => { now = Object.assign(v, mine); } });
};
const AT = ms < 0 ? [100, 1000, 2000, 2400, 2700, 3600] : [100, 600, ms - 150, ms + 150, ms + 400, ms + 1200];
(async () => {
  const state = { proto: '({})', shell: "(() => { const k = SHOT.live.kid(); return { ph: SHOT.live.s._m.view().ph, kid: !!k }; })()" };
  const r = await both(Object.assign({ kind, state, alone: {}, size: { W: 390, H: 867, bar: 34, top: 40, safe: 0 }, phone: [PHONE, [SET, ms]], async walk(S) { await S.until((s) => s.kid, '题出来'); for (const t of AT) await S.at(t, `${t}`); } }, A));
  await r.close(); if (r.bad.length) throw r.bad[0]; const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 6 * 266 + 6, height: 620 } });
  await p.setContent(`<style>body{margin:0;background:#777;color:#fff;font:15px/26px "Noto Sans CJK SC"}main{display:flex;gap:6px;padding:3px}img{width:260px;display:block}</style><main>${AT.map((t) => `<div>题出来 ${t} ms<img src="data:image/png;base64,${r.H.pics[t].toString('base64')}"></div>`).join('')}</main>`);
  fs.mkdirSync(A.out, { recursive: true }); const f = path.join(A.out, `字晚到-${kind}-${A.look}${ms < 0 ? '-不到' : ''}.jpg`); await p.screenshot({ path: f, type: 'jpeg', quality: 82, fullPage: true }); await b.close(); console.log(f, Math.round(fs.statSync(f).size / 1024) + ' KB', r.errs.join('\n'));
})().catch((e) => { console.error(e); process.exit(1); });
