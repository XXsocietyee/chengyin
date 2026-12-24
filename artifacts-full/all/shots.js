// 每个跨页一张：node shots.js <输出目录> <外观,外观> <样例名,样例名> [390x844] [倍数]；外观写 flat 是平页，一张长图。AT=pass:700,tally:800 另截演到那几毫秒的
const fs = require('fs'), { launch } = require('./kit.js'), [, , out, looks, names, size = '390x844', dpr = '1.5'] = process.argv, S = size.split('x').map(Number); fs.mkdirSync(out, { recursive: true });
(async () => {
  const k = await launch(), jobs = looks.split(',').flatMap((look) => names.split(',').map((name) => [look, name]));
  const one = async ([look, name]) => {
    const { p, info } = await k.open({ look, name, size: S, dpr: +dpr }), f = `${out}/${look}-${name}-${S[0]}`;
    if (look === 'flat') { await p.locator('canvas').screenshot({ path: `${f}.png` }); await p.close(); return; }
    for (let i = 0; i < info.n + 2; i += 1) { for (const j of [i - 1, i]) if (j >= 0 && j < info.n) await p.evaluate((n) => fetchSheet(n), j); const e = await p.evaluate((n) => go(n), i); if (e) k.errs.push(`${look} ${name} ${i} 错误码 ${e}`); await p.screenshot({ path: `${f}-${i}.png` }); if (i > 1 && info.n) await p.evaluate((n) => book.drop(n), i - 2); }
    for (const at of (process.env.AT || '').split(',').filter(Boolean)) { await p.evaluate((q) => { const [n, t] = q.split(':'); book.scene(n, +t); gl.finish(); }, at); await p.screenshot({ path: `${f}-${at.replace(':', '_')}.png` }); }
    console.log(look, name, JSON.stringify({ n: info.n, all: info.all, MB: info.MB })); await p.close();
  };
  await Promise.all([0, 1, 2, 3].map(async () => { while (jobs.length) await one(jobs.shift()); }));
  await k.close(); console.log(k.errs.length ? '报错\n' + [...new Set(k.errs)].join('\n').slice(0, 2500) : '没有报错');
})().catch((e) => { console.error(e); process.exit(1); });
