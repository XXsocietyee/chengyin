// 每个跨页一张：node shots.js <输出目录> <样例名,样例名> [390x844] [倍数]
const fs = require('fs'), { launch } = require('./kit.js'), [, , out, names, size = '390x844', dpr = '1.5'] = process.argv, S = size.split('x').map(Number); fs.mkdirSync(out, { recursive: true });
(async () => {
  const k = await launch();
  await Promise.all(names.split(',').map(async (name) => {
    const { p, info } = await k.open({ name, size: S, dpr: +dpr }); const T = []; for (let i = 0; i < info.n + 2; i += 1) { for (const j of [i - 1, i]) if (j >= 0 && j < info.n) T.push(await p.evaluate((n) => fetchSheet(n), j)); const e = await p.evaluate((n) => go(n), i); if (e) k.errs.push(`${name} ${i} 错误码 ${e}`); await p.screenshot({ path: `${out}/${name}-${S[0]}-${i}.jpg`, type: 'jpeg', quality: 92 }); if (i > 1) await p.evaluate((n) => book.drop(n), i - 2); }
    const L = T.filter(([a]) => a > 3); console.log(name, JSON.stringify(info), '备一张', L.map(([a, w]) => `${Math.round(a)}/${Math.round(w)}`).join(' '), '显存最高', await p.evaluate(() => (M.peak / 1048576).toFixed(1)));
  }));
  await k.close(); console.log(k.errs.length ? '报错\n' + [...new Set(k.errs)].join('\n').slice(0, 2500) : '没有报错');
})().catch((e) => { console.error(e); process.exit(1); });
