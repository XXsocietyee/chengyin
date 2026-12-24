// 边角：没照片、没站名、一站都没走、减弱动态、倒着拨、手翻、放掉两次、半路放掉、字的对比度、省几档
//   WEB=<网页的 proto/run> node edge.js <截图放哪>
const { chromium } = require('playwright'), fs = require('fs'), { serve, mini, ARGS, trip, photos } = require('./compare.js'), out = process.argv[2], [W, H, dpr] = [390, 844, 1.5]; fs.mkdirSync(out, { recursive: true });
(async () => {
  const [srv, base] = await serve(), b = await chromium.launch({ args: ARGS }), errs = [];
  const open = async (n, a, o = {}) => { const p = await (await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: dpr })).newPage(); p.on('pageerror', (e) => errs.push(`${n} ${e.message}`)); p.on('console', (m) => { if (/WebGL|GL_INVALID/.test(m.text()) && !/GPU stall/.test(m.text())) errs.push(`${n} ${m.text()}`); }); await mini(p, base, { trip: { ...trip, ...a }, photos, W, H, dpr, ...o }); return p; };
  const at = async (p, n, t) => { const e = await p.evaluate(([a, c]) => { book.scene(a, c); gl.finish(); return gl.getError(); }, [n, t]); if (e) errs.push(`${n} ${t} 错误码 ${e}`); return p.screenshot({ type: 'png' }); };
  const save = async (p, name, L) => { for (const [n, t] of L) fs.writeFileSync(`${out}/${name}-${n}-${t}.png`, await at(p, n, t)); };
  await Promise.all([
    (async () => { const p = await open('没照片没站名', { stops: undefined, photos: [] }, { photos: [] }); await save(p, 'bare', [['pass', 2700], ['pass', 5600], ['tally', 3420], ['home', 3760]]); })(),
    (async () => { const p = await open('没走', { done: 0, stops: [], dice: [], from: '', to: '', km: '' }); await save(p, 'none', [['pass', 2700], ['press', 1700]]); })(),
    (async () => { const p = await open('减弱', {}, { still: 1, ticket: { card: '/web/assets/sample/shelf.jpg', cover: '/web/assets/sample/shelf.jpg' } }); console.log('减弱动态每段', JSON.stringify(await p.evaluate(() => book.len))); await save(p, 'still', [['pass', 0], ['press', 0], ['tally', 0], ['home', 80], ['home', 320]]); })(),
    (async () => {
      const p = await open('倒拨', {}), S = [['pass', 700], ['pass', 1200], ['pass', 2800], ['pass', 5600], ['press', 620], ['tally', 700], ['tally', 3420], ['home', 900], ['home', 3760]], A = []; for (const q of S) A.push((await at(p, ...q)).toString('base64')); for (let i = S.length - 1; i >= 0; i -= 1) if ((await at(p, ...S[i])).toString('base64') !== A[i]) errs.push(`${S[i]} 倒着拨不一样`);
      for (const [n, q] of Object.entries({ 平放: { low: 0, leaves: [] }, 掀起: { low: 1, leaves: [{ i: 0, t: 80, k: .003, tw: -.4 }], cast: [90, 45, .46] }, 第二页: { low: 1, leaves: [{ i: 0, t: 172.4, k: 0, tw: 0, rest: true }] } })) { const e = await p.evaluate((v) => { book.shot({ a: 7, cast: [0, 1, 0], shade: [0, 1, 0], ...v }); return gl.getError(); }, q); if (e) errs.push(`手翻${n} ${e}`); fs.writeFileSync(`${out}/hand-${n}.png`, await p.screenshot()); }
      for (const v of [1, 2, 3]) { await p.evaluate((n) => book.save(n), v); await save(p, `save${v}`, [['pass', 1160], ['home', 1000]]); }
      const left = await p.evaluate(() => { book.off(); book.off(); return gl.getError(); }); if (left) errs.push(`放两次 ${left}`);
    })(),
    (async () => { const p = await open('背景外面给', {}, { backdrop: 1 }); await save(p, 'back', [['pass', 5600]]); })(),
  ]);
  await b.close(); srv.close(); console.log(errs.length ? '报错\n' + errs.join('\n').slice(0, 2000) : '没有报错');
})().catch((e) => { console.error(e); process.exit(1); });
