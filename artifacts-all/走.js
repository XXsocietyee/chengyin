'use strict';
/* 真的 film.js、hand.js、stock.js、书，跑进浏览器走一遍：盖章 → 自己往上划到底 → 划回两页 → 合上，每一步截一张。钟是假的，一格 16 毫秒。
   node 走.js 外观 样例名 输出目录 [390x844] [倍数] [seen]；FILM=1 另外每 FILM 格截一张给成片用。最后报：合上多少毫秒、显存峰值、每一段最多几张。ROOT=另一份仓库 只量改之前的显存（走老的那条） */
const fs = require('fs'), path = require('path'), { launch } = require(path.join(__dirname, '../chengyinhub-xcx/tests/playrun/passport-full/all/kit.js')), [, , look = 'cyber', name = '全有', out = '/tmp/walk', size = '390x844', dpr = '1.5', mode = ''] = process.argv, S = size.split('x').map(Number); fs.mkdirSync(out, { recursive: true });
const inside = () => {
  window.ride = ({ seen, still, old, slow }) => {
    const T = load(DIR + 'times.js'), { createFilm, warm } = load(DIR + 'film.js'), q = window.ridden = { say: [], pages: [], peak: 0, stock: 0, now: 0 }, tail = window.opened.tail || []; let raf = null, now = 0, id = 0; const texs = () => { q.peak = Math.max(q.peak, M.now); };
    const film = window.film = createFilm({ book: { ...book, pace() {}, calm: slow ? undefined : book.calm }, tail: () => tail.length, clock: { now: () => now, raf: (f) => { raf = f; id += 1; return id; }, caf() { raf = null; } }, seen, still, stiff: window.look_ === 'cyber', on: { frame() {}, button: (b) => q.say.push([Math.round(now), b]), title: (v) => { q.title = v; }, wallet() { q.wallet = now; }, feel() {}, page: (i, set) => q.pages.push([i, set]), shut() { q.shut = now; }, done() { q.done = now; }, time() {} } });
    window.warm_ = () => warm(book, async () => true, seen); window.begin_ = () => film.run();
    window.beat = async (n = 1) => { for (let i = 0; i < n; i += 1) { now += 16; q.now = now; const f = raf; raf = null; if (f) f(); texs(); if (window.film_) { q.tick = (q.tick || 0) + 1; if (q.tick % window.film_ === 0) await window.keep_(document.querySelector('canvas').toDataURL('image/jpeg', .9)); } await wait(); } gl.finish(); q.stock = film.stock.peak; return [now, film.hand.at, film.hand.busy, !!q.done, gl.getError()]; };
    window.until = async (js, max = 800) => { const ok = new Function('film', 'q', `return ${js}`); for (let i = 0; i < max; i += 1) { await beat(); if (ok(film, q)) return now; } throw new Error(`等不到 ${js}，停在 ${film.hand.at} ${JSON.stringify(q.say)}`); };
    // 手指从 a 划到 b（离屏上中缝多远），走 n 格
    window.swipe = async (a, b, n = 14) => { const x = opened.sw * .55, y = (v) => opened.sh / 2 + book.F.open[1] + v; film.down(x, y(a), now); for (let i = 1; i <= n; i += 1) { film.move(x, y(a + (b - a) * i / n), now + 16); await beat(); } film.up(y(b), now); };
  };
};
(async () => {
  const t0 = Date.now(), k = await launch(), { p, info } = await k.open({ look, name, size: S, dpr: +dpr, still: mode === 'still', edit: "const im = [...got.values()].pop(); q.ticket = { image: im, title: '最后一件失物', sub: '城市定向', tag: '已通关' };" }), seen = mode === 'seen', H = S[0] * .92 / 1.63 * .8; let n = 0;
  const shot = async (t) => { await p.screenshot({ path: `${out}/${String(n).padStart(2, '0')}-${t}.png` }); n += 1; }, run = (f, ...a) => p.evaluate(([g, v]) => window[g](...v), [f, a]);
  await p.evaluate((l) => { window.look_ = l; }, look); await p.evaluate(inside); await p.evaluate((a) => ride(a), { seen, still: mode === 'still' }); const K = info.n, end = await p.evaluate(() => film.hand.end);
  if (process.env.FILM) { let i = 0; await p.exposeFunction('keep_', (d) => { fs.writeFileSync(`${out}/f${String(i += 1).padStart(4, '0')}.jpg`, Buffer.from(d.split(',')[1], 'base64')); }); await p.evaluate((v) => { window.film_ = v; }, +process.env.FILM); }
  await run('begin_'); await run('beat', 2);
  if (!seen && mode !== 'still') { await p.evaluate(() => { film.tap(); }); await run('until', "q.say.some((s) => s[1] === '盖章')"); await run('until', '!film.stock.busy && film.stock.ready(film.hand.at + 1)'); await run('beat', 12); await shot('等盖章'); await p.evaluate(() => film.press()); await run('beat', 40); await shot('盖下去'); await run('until', "q.say.some((s) => s[1] === '回到票夹')"); }
  await run('beat', 20); await shot('盖好');
  if (mode !== 'still') { await run('until', 'film.hand.busy'); await run('beat', 14); await shot('纸角'); await run('beat', 14); await shot('纸角-光'); await run('until', '!film.hand.busy'); }
  for (let i = K + 1; i <= end; i += 1) { await run('swipe', H * .8, -H * .7); if (i === K + 1) await shot('往上划'); await run('until', `film.hand.at === ${i} && !film.hand.busy`); if (i === end) { await run('beat', 30); await shot('东西在落'); await run('beat', 110); } else await run('beat', 8); await shot(`第${i}跨页`); }
  for (let i = end - 1; i >= Math.max(0, end - 2); i -= 1) { await run('until', `film.stock.ready(${i})`); await run('swipe', -H * .8, H * .7); await run('until', `film.hand.at === ${i} && !film.hand.busy`); } await run('beat', 8); await shot('划回两页');
  await p.evaluate(() => film.press()); await run('until', 'q.shut !== undefined'); for (const t of [140, 280, 440, 700, 1150, 1300]) { await run('until', `q.now - q.shut >= ${t}`); await shot(`合上${t}`); } await run('until', 'q.done !== undefined'); await shot('票夹');
  const r = await p.evaluate(() => ({ 合上: Math.round(ridden.done - ridden.shut), 票夹出来: Math.round(ridden.wallet - ridden.shut), 显存峰值: +(ridden.peak / 1048576).toFixed(1), 开着的峰值: +(M.peak / 1048576).toFixed(1), 最多几张: ridden.stock, 错误码: gl.getError() }));
  console.log(look, name, size, JSON.stringify({ 各站: K, 共: end + 1, ...r, 用时: Math.round((Date.now() - t0) / 1000) }), k.errs.slice(0, 3).join('\n')); await k.close();
})().catch((e) => { console.error(e); process.exit(1); });
