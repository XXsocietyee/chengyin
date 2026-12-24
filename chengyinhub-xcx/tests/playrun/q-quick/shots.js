#!/usr/bin/env node
'use strict';
// 一套外观一张：每行一种题，从左到右是没按、按下、在等、等着又点、8 秒没回、再交着。node tests/playrun/q-quick/shots.js [外观]
// 存到 docs/dice-audit/q-quick/<外观>.jpg。外面没有故事页，底色是主题的底色；图片题的图在云端拿不到，是占位的灰块。
const fs = require('fs'), path = require('path');
const { launch } = require('../../../scripts/dice-shot/browser.js'), { page } = require('./page.js'), { LOOKS, ALL } = require('./hands.js');
const OUT = path.resolve(__dirname, '../../../../docs/dice-audit/q-quick'), looks = process.argv[2] ? process.argv[2].split(',') : ALL, W = 390, H = 867;
const COLS = ['没按', '按下 0.1 秒', '交了 1.4 秒', '等着又点', '8 秒没回', '再交着 1 秒'], NAME = { choice: '竹简', 'choice-dot': '句号', image: '选图', spell: '选字', order: '排序', sorting: '分类', match: '连线', story: '剧情' };
(async () => {
  const b = await launch(); fs.mkdirSync(OUT, { recursive: true });
  for (const look of looks) {
    const kinds = Object.keys(LOOKS).filter((k) => LOOKS[k].includes(look)), rows = {}, left = kinds.slice();
    const one = async (name) => {
      const q = await page(b, { name, look, w: W, h: H, scale: 2, stage: name !== 'story', hp: 5 }), snap = async () => (await q.p.screenshot({ type: 'jpeg', quality: 80 })).toString('base64'), L = rows[name] = [];
      await q.p.evaluate((k) => { document.getElementById('phone').style.background = LIVE.bg(k); }, look); await q.p.waitForTimeout(3600); L.push(await snap());
      const at = await q.p.evaluate((n) => { const e = [...document.querySelectorAll('.qs__kid [aria-label]')].find((x) => x.getBoundingClientRect().height > 8 && (n !== 'spell' || /放进空里/.test(x.getAttribute('aria-label'))) && (n !== 'match' || !/^第/.test(x.getAttribute('aria-label')))), r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, name);
      await q.down(...at); await q.p.waitForTimeout(100); L.push(await snap()); await q.cancel(); await q.p.waitForTimeout(500);
      await q.p.evaluate((n) => LIVE.send(P, n), name); const t0 = Date.now(), to = (ms) => q.p.waitForTimeout(Math.max(0, ms - (Date.now() - t0)));
      await to(1400); L.push(await snap()); await q.p.evaluate(() => { P.s.setData({ nod: 'down' }); }); await q.p.waitForTimeout(70); L.push(await snap()); await q.p.evaluate(() => P.s.setData({ nod: '' }));
      await q.p.waitForSelector('.qs__retry', { timeout: 12000 }).catch(async () => { throw new Error(`${name} 没给「再交一次」：${await q.p.evaluate(() => JSON.stringify([P.s._m.view().ph, P.acts.length]))}`); }); await q.p.waitForTimeout(300); L.push(await snap()); await q.p.evaluate(() => P.s.onRetry()); await q.p.waitForTimeout(1000); L.push(await snap()); await q.close();
    };
    await Promise.all([0, 1, 2].map(async () => { while (left.length) await one(left.shift()); }));
    const p = await (await b.newContext({ viewport: { width: 60 + 6 * 180, height: 24 + kinds.length * 408 } })).newPage();
    await p.setContent(`<style>body{margin:0;font:12px sans-serif;background:#888;color:#fff}div{display:flex}i{width:60px;font-style:normal;padding:4px;box-sizing:border-box}b{width:180px;height:24px;line-height:24px;font-weight:400;text-align:center}img{width:176px;height:391px;margin:0 2px 17px}</style><div><i>${look}</i>${COLS.map((c) => `<b>${c}</b>`).join('')}</div>${kinds.map((k) => `<div><i>${NAME[k]}</i>${rows[k].map((x) => `<img src="data:image/jpeg;base64,${x}">`).join('')}</div>`).join('')}`);
    await p.waitForTimeout(300); await p.screenshot({ path: path.join(OUT, `${look}.jpg`), type: 'jpeg', quality: 74 }); await p.close(); console.log(look, kinds.length);
  }
  await b.close();
})();
