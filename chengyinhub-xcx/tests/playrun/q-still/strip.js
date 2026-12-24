#!/usr/bin/env node
'use strict';
// 拼条：一种题一张，四行是四套外观，一列一个时刻。node tests/playrun/q-still/strip.js <放哪个目录> [--name choice,multi] [--look paper]
const fs = require('fs'), path = require('path');
const { pages, NAMES, LOOKS } = require('./measure.js');
const FACE = { stardust: '星尘', paper: '纸本', survival: '末世', cyber: '城市' }, NAME = { choice: '单选', multi: '多选', image: '选图', pics: '多选图', spell: '选字', order: '排序', match: '连线', sorting: '分类', story: '剧情', table: '证据表' };
// 交了以后等 0.2、0.6、1.9、2.9 秒，回执到了 0.15、0.6、2.5 秒
const WAIT = [['等 0.2 秒', 200], ['等 0.6 秒', 400], ['等 1.9 秒（最暗）', 1300], ['等 2.9 秒', 1000]], AFTER = [['回来 0.15 秒', 150], ['回来 0.6 秒', 450], ['回来 2.5 秒', 1900]];
(async () => {
  const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf(k); return i < 0 ? d : A[i + 1].split(','); }, out = A[0], names = opt('--name', NAMES), looks = opt('--look', LOOKS), S = await pages(2), todo = names.slice(); fs.mkdirSync(out, { recursive: true });
  await Promise.all([0, 1].map(async (n) => {
    for (let name = todo.shift(); name; name = todo.shift()) {
      const rows = [];
      for (const look of looks) {
        const p = await S.open(n, 1), shots = []; await p.evaluate((o) => window.STILL(o), { name, look, how: name === 'story' ? 'right' : 'wrong', wait: 3000, film: true, dpr: 2 });
        for (const [t, ms] of WAIT) { await p.evaluate((x) => window.WALKON(x), ms); shots.push([t, await p.locator('#phone').screenshot()]); }
        let first = true; for (const [t, ms] of AFTER) { await p.evaluate(([x, j]) => window.WALKON(x, j), [ms, first]); first = false; shots.push([t, await p.locator('#phone').screenshot()]); }
        rows.push([look, shots]); await p.close();
      }
      const m = await S.open(n, 1), cell = 180; await m.setViewportSize({ width: 7 * (cell + 6) + 6, height: 600 });
      await m.setContent(`<style>body{margin:0;background:#888;font:12px/18px sans-serif;color:#fff}main{display:flex;gap:6px;padding:3px 6px}img{display:block;width:${cell}px}</style>${rows.map(([l, s]) => `<main>${s.map(([t, b]) => `<div>${NAME[name]} ${FACE[l]} · ${t}<img src="data:image/png;base64,${b.toString('base64')}"></div>`).join('')}</main>`).join('')}`);
      const f = path.join(out, `${NAME[name]}.jpg`); let q = 86; do { await m.screenshot({ path: f, type: 'jpeg', quality: q, fullPage: true }); q -= 6; } while (fs.statSync(f).size > 480 * 1024 && q > 30); await m.close(); console.log(f, Math.round(fs.statSync(f).size / 1024), 'KB');
    }
  }));
  await S.close();
})().catch((e) => { console.error(e); process.exit(1); });
