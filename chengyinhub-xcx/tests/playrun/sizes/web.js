'use strict';
// 网页那一道同一刻的样子。网页只有 390×844；手指用它自己的 QUIZ.play。时钟是假的。
const path = require('path');
const { serve } = require('../m5-0/walk.js'), { COMMON } = require('../cmp-sorting/lib.js'), { launch } = require('./run.js'), { make } = require('./kits.js');
const KIND = { spell: 'spell', sort: 'order', match: 'match', classify: 'sorting', branch: 'story' };
function mine(q, look, trip) {
  const h = q.h, k = q.k === 'choice' ? (['stardust', 'survival'].includes(look) ? 'choice-dot' : 'choice') : KIND[q.k];
  if (q.k === 'spell') { const m = make(q, look), t = Array.from(m.answer), miss = m.kit.slots.filter((s) => s.kind === 'BLANK').map((s) => s.i); return [k, { q: q.q, text: m.answer, n: m.answer, ans: miss.map((i) => t[i]).join(''), miss, pool: m.kit.pool, ok: q.ok, no: q.no, wr: [], h }]; }
  if (q.k === 'branch') { const { steps } = require('./kits.js'), L = steps(q, trip || 0), s = {}; L.forEach((x, i) => { const n = L[i + 1]; s[x.id] = { t: x.t, b: x.b, e: x.e, o: x.o.map((o) => [o[0], n ? n.id : '']) }; }); return [k, { q: '', ok: '', no: '', h, a: L[0].id, s }]; }
  if (q.k === 'sort') return [k, { q: q.q, o: q.o, w: '', ok: q.ok, no: q.no, h }];
  if (q.k === 'choice') return [k, { n: '', q: q.q + (k === 'choice-dot' && q.sub ? `\n${q.sub}` : ''), sub: q.sub, o: q.o, ok: q.ok, no: q.no, h }];
  return [k, Object.assign({}, q, { x: q.x || [] })];
}
async function web(list, proto, n = 3, each) {
  const srv = await serve(path.join(path.resolve(proto), 'proto/run/site')), todo = list.slice();
  await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => {
    const b = await launch();
    for (let j = todo.shift(); j; j = todo.shift()) {
      const p = await b.newPage({ viewport: { width: 1300, height: 900 }, deviceScaleFactor: 2 });
      try {
        p.setDefaultTimeout(30000); await p.clock.install({ time: 1.7e12 }); await p.goto(`http://127.0.0.1:${srv.address().port}/index.html`); await p.evaluate(COMMON); await p.evaluate(() => window.PAY(false));
        const go = async (ms) => { for (let t = 0; t < ms; t += 33) { await p.clock.runFor(33); await p.evaluate(() => window.PUMP(33)); } };
        const [k, d] = mine(j.q, j.look, j.trip);
        await p.evaluate(async () => { for (const [f, n] of [['PingFang SC', 'NotoSansCJKsc'], ['Songti SC', 'NotoSerifCJKsc']]) for (const [w, r] of [['Regular', '100 500'], ['Bold', '501 900']]) { const x = new FontFace(f, `local("${n}-${w}")`, { weight: r }); await x.load(); document.fonts.add(x); } });
        await p.clock.pauseAt(1.7e12 + 6e5); await p.clock.runFor(1000);
        await p.evaluate(([kk, l, x]) => { RP.set(0, l, ''); QUIZ.open(kk, l, GAMES.findIndex((g) => g.id === '9900001'), null, x); }, [k, j.look, d]);
        const until = async (f, ms) => { for (let t = 0; t < ms; t += 100) { if (await p.evaluate(f)) return; await go(100); } throw new Error(`网页等不到 ${f}`); };
        await until('!!JN.X() && JN.X().ph === "play"', 9000); await go(3200);
        const pic = async () => { await p.evaluate(() => window.PAY(true)); await go(33); const r = await p.evaluate(() => { const q = document.querySelector('#ph').getBoundingClientRect(); return { x: q.left, y: q.top, width: q.width, height: q.height }; }); j.web = await p.screenshot({ clip: r }); };
        if (j.at !== '开题') {
          if (j.at === '打开提示') { for (let i = 0; i <= (j.shot >= 2 ? 1 : 0); i += 1) { await p.evaluate(() => document.querySelector('.jn-h').click()); await go(1200); } } else {
            if (j.at === '答错') { await p.evaluate(() => { QUIZ.play(false); }); await until('JN.X() && !!JN.X().st._missed', 25000); await go(700 + 500 + 400 * (j.shot || 0)); } else { await p.evaluate(() => { QUIZ.play(true); }); await until('JN.X() && JN.X().ph === "read"', 60000); await go(j.at === '站定' ? 5000 : 500 + 400 * (j.shot || 0)); }
          }
        }
        await pic();
      } catch (e) { j.webErr = String(e.message).split('\n')[0]; }
      await p.close(); if (each) each(j);
    }
    await b.close();
  }));
  srv.close(); return list;
}
module.exports = { web, mine };
