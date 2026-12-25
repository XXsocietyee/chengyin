'use strict';
/* 真的四套书，跑进浏览器（软件渲染），盖章那一页和清点那一页各截一张，四套并成一张：node 每样.js 样例名 输出.jpg 390x844 [宠物图]。
   宠物图是网页那张 480×508 一格的 cheer.webp（公开仓库 proto/dice-run 的 proto/run/site/pet/），没给就不贴。FONT 同 chengyinhub-xcx/tests/playrun/passport-full/all/kit.js */
const path = require('path'), fs = require('fs'), { launch } = require(path.join(__dirname, '../chengyinhub-xcx/tests/playrun/passport-full/all/kit.js')), [, , name, out, size = '390x844', pet] = process.argv, S = size.split('x').map(Number), art = pet ? `data:image/webp;base64,${fs.readFileSync(pet).toString('base64')}` : '';
// 网页一格 480×508，小程序那张一格 420×420：排成小程序那样，再交给真的 sticker.js 去切
const SITE = '/images/home-route-free-placeholder.jpg'; // 样例里这张没有哪一页用到，借它的位置把宠物图读进来
const EDIT = `const im = got.get('${SITE}'); if (${!!pet}) { const make = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }), c = make(3360, 840), x = c.getContext('2d'); for (let i = 0; i < 14; i += 1) x.drawImage(im, i % 8 * 480, (i / 8 | 0) * 508, 480, 508, i % 8 * 420 + 12, (i / 8 | 0) * 420, 396, 420); q.sticker = load(DIR + 'sticker.js').cut(c, 'peng', make); }`;
(async () => { const k = await launch(), rows = await Promise.all(['cyber', 'stardust', 'paper', 'survival'].map(async (look) => {
  const { p, info } = await k.open({ look, name, size: S, edit: EDIT, cover: pet ? { [SITE]: art } : {} }), cells = [], end = await p.evaluate(() => book.sheets + 1 + (opened.tail || []).length);
  for (const i of [info.n, end]) { for (const j of [i - 1, i]) if (j >= 0 && j !== info.n && j < end) await p.evaluate((n) => fetchSheet(n), j); const e = await p.evaluate((n) => go(n), i); if (e) k.errs.push(`${look} ${i} ${e}`); cells.push((await p.screenshot({ type: 'jpeg', quality: 90 })).toString('base64')); }
  await p.close(); return cells; }));
  const { p } = await k.open({ look: 'flat', name: '全无', size: S }), w = S[0]; await p.setViewportSize({ width: w * 4, height: 300 });
  await p.setContent(`<body style="margin:0;background:#222">${[0, 1].map((r) => `<div style="display:flex">${rows.map((c) => `<img style="width:${w}px" src="data:image/jpeg;base64,${c[r]}">`).join('')}</div>`).join('')}`); await p.waitForTimeout(200); await p.screenshot({ path: out, type: 'jpeg', quality: 84, fullPage: true });
  await k.close(); console.log(name, size, k.errs.length ? [...new Set(k.errs)].join('\n').slice(0, 800) : '没有报错'); })().catch((e) => { console.error(e); process.exit(1); });
