'use strict';
/* 真组件、真样式、浏览器真的画出来的字：字的边在框里。四套外观 × 四种屏宽 × 字体标准和最大。字体是云端的文泉驿，不是真机。 */
const { PET } = globalThis;
const test = require('node:test'), A = require('node:assert/strict'), { chromium } = require('playwright'), { html, serve, SPOTS, mount, say } = require('./page.js'), { PETS, texts, AUTHOR, quiz } = require('./corpus.js');
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'], WIDE = [[360, 780], [390, 844], [407, 904], [430, 932]];
/* 每只挑最长的 12 句，加题目里的和作者写的；全部台词在 fit.test.js 里过 */
const some = [...new Set(PETS.flatMap(p => texts(p).filter(t => !AUTHOR.includes(t)).sort((a, b) => b.length - a.length).slice(0, 12)).concat(quiz.slice(0, 12), AUTHOR))];
let br, s; test.before(async () => { s = await serve(html()); br = await chromium.launch(); }); test.after(async () => { await br.close(); s.close(); });
const open = async () => { const p = await br.newPage({ viewport: { width: 450, height: 950 } }); await p.goto(`http://127.0.0.1:${s.address().port}/mini`); return p; };
test('四套外观、四种屏宽、两档字：字都在框里', { timeout: 110000 }, async () => {
  const bad = []; let n = 0; await Promise.all([0, 1].map(async half => { const p = await open(); for (const [i, look] of LOOKS.entries()) if (i % 2 === half) for (const [w, h] of WIDE) for (const big of [1, 1.3]) for (const k of Object.keys(SPOTS).filter(q => q !== '只剩一颗心')) { await mount(p, k, look, w, h, big); const quick = /做题|继续/.test(k); for (const [t, why] of await say(p, k, quick ? AUTHOR.concat(some.slice(i * 3, i * 3 + 3)) : some, w)) { n++; if (why) bad.push(`${k} ${look} ${w} ${big}「${t.slice(0, 14)}」${why}`); } } A.deepEqual(await p.evaluate(() => PET.errors), []); await p.close(); }));
  A.deepEqual(bad.slice(0, 20), [], `${n} 屏里 ${bad.length} 屏不对`); A.ok(n > 2000, String(n));
});
test('就算量少了一成半：是框变大，不是字被切', async () => {
  const p = await open(), bad = []; for (const k of ['故事角落', '宠物模式']) for (const big of [1, 1.3]) { await mount(p, k, 'stardust', 390, 844, big); await p.evaluate(() => { const c = document.createElement('canvas').getContext('2d'); PET.req('pages/playrun/core/measure.js').usePen({ set font(v) { c.font = v; }, measureText: t => ({ width: c.measureText(t).width * 0.85 }) }); }); for (const [t, why] of await say(p, k, some, 390)) if (/字出框|会切/.test(why)) bad.push(`${k} ${big}「${t}」${why}`); } await p.close(); A.deepEqual(bad.slice(0, 10), []);
});
