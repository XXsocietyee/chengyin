/* 二十套配色各走：等你扔 → 递纸条 → 分点，量字 */
const { openWeb, launch, ink } = require('./web.js');
const [, , site, out, set] = process.argv, ALL = []; for (const l of ['stardust', 'paper', 'survival', 'cyber']) for (const p of ['default', 'red', 'yellow', 'blue', 'white']) ALL.push([l, p]);
const list = set ? set.split(',').map(s => s.split('/')) : ALL;
(async () => { const b = await launch(); const job = async () => { for (let q = list.shift(); q; q = list.shift()) { const [look, pal] = q, n = `${out}/${look}-${pal}`; try { const w = await openWeb(b, site, { look, pal, W: +process.env.W || 390 }); await w.until('wait', 96); await w.go(900, 96); await ink(w, n + '-等你扔'); if (!process.env.ONE) { await w.cast(15); await w.until('read', 96); await w.go(500, 96); await ink(w, n + '-递纸条'); await w.page.evaluate(() => document.querySelector('#ph .dz__act .pri').click()); await w.go(2000, 96); await ink(w, n + '-分点'); } if (w.errors.length) console.log(n, w.errors[0]); await w.close(); } catch (e) { console.log(n, e.message); } } };
await Promise.all([1, 2, 3, 4].map(job)); await b.close(); })();
