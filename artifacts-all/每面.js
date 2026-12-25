'use strict';
/* 每个跨页停稳了各截一张，拼成一张：node 每面.js 外观 样例名,样例名 输出.jpg [390x844]。平页写 flat */
const path = require('path'), fs = require('fs'), { launch } = require(path.join(__dirname, '../chengyinhub-xcx/tests/playrun/passport-full/all/kit.js')), [, , look, names, out, size = '390x844'] = process.argv, S = size.split('x').map(Number);
(async () => { const k = await launch(), rows = [];
  await Promise.all(names.split(',').map(async (name, r) => { const { p, info } = await k.open({ look, name, size: S }), cells = []; rows[r] = [name, cells];
    if (look === 'flat') { cells.push((await p.locator('canvas').screenshot({ type: 'jpeg', quality: 85 })).toString('base64')); return; }
    const end = await p.evaluate(() => book.sheets + 1 + (opened.tail || []).length), top = Math.round(S[1] * .16), clip = { x: 0, y: top, width: S[0], height: Math.min(S[1] - top, Math.round(S[0] * 1.42)) };
    for (let i = 0; i <= end; i += 1) { for (const j of [i - 1, i]) if (j >= 0 && j !== info.n && j < end) await p.evaluate((n) => fetchSheet(n), j); const e = await p.evaluate((n) => go(n), i); if (e) k.errs.push(`${name} ${i} ${e}`); cells.push((await p.screenshot({ clip, type: 'jpeg', quality: 88 })).toString('base64')); if (i > 1 && i - 2 !== info.n) await p.evaluate((n) => book.drop(n), i - 2); }
    await p.close(); }));
  const { p } = await k.open({ look: 'flat', name: '全无', size: S }), most = Math.max(...rows.map((r) => r[1].length)), w = 230; await p.setViewportSize({ width: Math.max(w * most, 400), height: 300 });
  await p.setContent(`<body style="margin:0;background:#222;color:#fff;font:12px sans-serif">${rows.map(([n, c]) => `<div>${n}</div><div style="display:flex;gap:3px">${c.map((b) => `<img style="width:${w - 3}px" src="data:image/jpeg;base64,${b}">`).join('')}</div>`).join('')}`); await p.waitForTimeout(200); await p.screenshot({ path: out, type: 'jpeg', quality: 86, fullPage: true });
  await k.close(); console.log(look, size, k.errs.length ? [...new Set(k.errs)].join('\n').slice(0, 800) : '没有报错'); })().catch((e) => { console.error(e); process.exit(1); });
