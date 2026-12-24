// 连着的样子：开场连翻、再翻、手翻到一半。node film.js <输出目录> <样例名>
const { launch } = require('./kit.js'), [, , out, name = '全有'] = process.argv; require('fs').mkdirSync(out, { recursive: true });
(async () => { const k = await launch(), { p, info } = await k.open({ name }), n = info.n, S = [['pass', 2420], ['pass', 2700], ['pass', 3000], ['pass', 3300], ['pass', 3650], ['pass', 3869], ['pass', 3871], ['pass', 5600], ['press', 1700], ['tally', 500], ['tally', 1000], ['tally', 2300]]; let i = 0;
  const save = async () => { await p.screenshot({ path: `${out}/film-${name}-${String(i).padStart(2, '0')}.jpg`, type: 'jpeg', quality: 92 }); i += 1; };
  for (const [a, t] of S) { const e = await p.evaluate(([b, c]) => { book.scene(b, c); gl.finish(); return gl.getError(); }, [a, t]); if (e) k.errs.push(`${a} ${t} ${e}`); await save(); }
  // 手从清点往回翻到第一站：每一张翻到一半，和刚落平、落平以后
  for (let q = n; q >= 0; q -= 1) { if (q < n) await p.evaluate((v) => fetchSheet(v), q); if (q) await p.evaluate((v) => fetchSheet(v), q - 1); for (const t of [120, 60]) { const e = await p.evaluate(([q_, t_]) => go(q_ + 1, { leaves: [...(q_ ? [{ i: q_ - 1, t: 172.4, k: 0, tw: 0, rest: true }] : []), { i: q_, t: t_, k: .002, tw: .1 }], cast: [90, 45, .4], shade: [90, 45, .4] }), [q, t]); if (e) k.errs.push(`手翻 ${q} ${e}`); await save(); } }
  await k.close(); console.log(k.errs.join('\n') || '没有报错'); })();
