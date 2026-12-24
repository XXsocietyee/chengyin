'use strict';
/* 只数显卡里的贴图，不看画面：备好一本，把每一段各画一格，再照真的 stock.js 从盖章翻到第一站、再翻到最后，记最高。
   node 显存.js 外观,外观 样例名,样例名；ROOT=另一份仓库 量改之前的 */
const path = require('path'), ROOT = path.resolve(process.env.ROOT || path.join(__dirname, '..')), { launch } = require(path.join(ROOT, 'artifacts-full/all/kit.js')), [, , looks, names] = process.argv;
(async () => { const k = await launch(), jobs = looks.split(',').flatMap((l) => names.split(',').map((n) => [l, n]));
  await Promise.all([0, 1].map(async () => { while (jobs.length) { const [look, name] = jobs.shift(), { p, info } = await k.open({ look, name });
    const r = await p.evaluate(async () => { const open = M.peak, tail = opened.tail || [], n = book.sheets, end = n + 1 + tail.length, { createStock } = load(DIR + 'stock.js'), s = createStock(book, () => {}, () => tail.length); let top = M.now, most = 0; const see = () => { top = Math.max(top, M.now); most = Math.max(most, s.held.length); };
      book.scene('press', 0); book.scene('press', 620); see(); if (tail.length || book.spent) for (let i = 0; i < 4; i += 1) { s.tick(n, 1, 2); while (s.busy) { see(); await wait(); } see(); } if (book.spent) book.spent(); const sit = async (at, d) => { for (let i = 0; i < 6; i += 1) { s.tick(at, d); while (s.busy) { see(); await wait(); } see(); await wait(); } }; book.shot({ a: 7, low: n, leaves: [], cast: [0, 1, 0], shade: [0, 1, 0], clock: 0 });
      await sit(n, tail.length ? 1 : -1); for (let i = n - 1; i >= 0; i -= 1) await sit(i, -1); for (let i = 0; i <= end; i += 1) await sit(i, 1); for (let i = end; i >= n; i -= 1) await sit(i, -1); const f = (v) => +(v / 1048576).toFixed(1); return { 各站: n, 后面: tail.length, 备书时最高: f(open), 翻的时候最高: f(top), 最多几张: Math.max(most, s.peak) }; });
    console.log(look, name, JSON.stringify(r)); await p.close(); } })); await k.close(); if (k.errs.length) console.log(k.errs.slice(0, 2)); })().catch((e) => { console.error(e); process.exit(1); });
