#!/usr/bin/env node
'use strict';
// 一种题一套主题一张：上排 390×844，下排 320×693，每排四格（按着、答错、答对、站定），每格左网页右小程序。
//   node tests/playrun/cmp-run/cmp.js <题> <主题> --proto <网页> --full --size 390x844 --raw 目录      再来一遍 --size 320x693
//   剧情没有对错，四格是按着、选定、下一段、站定：node tests/playrun/cmp-story/cmp.js <主题> --proto <网页> --size 390x844 --last 目录
//   node tests/playrun/cmp-last/sheet.js 目录 [--out 放图的目录]
const fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const A = process.argv.slice(2), i = A.indexOf('--out'), OUT = i < 0 ? __dirname : path.resolve(A.splice(i, 2)[1]), DIR = path.resolve(A[0]), ONLY = A[1];
const TAGS = ['按着', '答错', '答对', '站定'], STORY = ['按着', '选定', '下一段', '站定'], WHEN = { 选定: '写完后 500 ms', 下一段: '出来 400 ms', 按着: '手走到一半', 答错: '判错后 300 ms', 答对: '判对后 500 ms', 站定: '读回复后 3.5 秒' };
(async () => {
  const names = [...new Set(fs.readdirSync(DIR).filter((f) => /-(390|320)-.*\.png$/.test(f)).map((f) => f.replace(/-(390|320)-.*$/, '')))].filter((n) => !ONLY || n === ONLY), b = await chromium.launch({ args: ['--disable-dev-shm-usage'] });
  fs.mkdirSync(OUT, { recursive: true });
  for (const n of names) {
    const cell = (w, t) => { const im = (k) => { const f = path.join(DIR, `${n}-${w}-${t}-${k}.png`); return fs.existsSync(f) ? `<img src="data:image/png;base64,${fs.readFileSync(f).toString('base64')}">` : '<i></i>'; }; return `<section>${w} · ${t}（${WHEN[t]}）<div>${im('p')}${im('h')}</div></section>`; };
    const m = await b.newPage({ viewport: { width: 1960, height: 100 } });
    await m.setContent(`<style>body{margin:0;background:#777;font:15px/24px "Noto Sans CJK SC";color:#fff}main{display:flex;gap:10px;padding:4px}div{display:flex;gap:2px}img,i{display:block;width:238px;height:515px;background:#555}</style>${[390, 320].map((w) => `<main>${(/^story/.test(n) ? STORY : TAGS).map((t) => cell(w, t)).join('')}</main>`).join('')}`);
    await m.evaluate(() => Promise.all([...document.images].map((x) => x.decode())));
    const f = path.join(OUT, `${n}.jpg`); let Q = 90; do { await m.screenshot({ path: f, type: 'jpeg', quality: Q, fullPage: true }); Q -= 4; } while (fs.statSync(f).size > 495 * 1000 && Q > 30); await m.close(); console.log(path.basename(f), Math.round(fs.statSync(f).size / 1000), 'KB Q' + (Q + 4));
  }
  await b.close();
})();
