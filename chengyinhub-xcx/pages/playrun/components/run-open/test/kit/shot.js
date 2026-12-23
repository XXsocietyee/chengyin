// 出图：node run-open/test/kit/shot.js <放哪儿> [只要哪几张]。要有 playwright；没有就不出图，逻辑测试不靠它。
const process = require('process'), fs = require('fs'), path = require('path'), { chromium } = require('playwright'), { build } = require('./page.js'), demo = require('../../demo.js');
const out = process.argv[2], only = process.argv[3] ? process.argv[3].split(',') : null; fs.mkdirSync(out, { recursive: true });
const html = path.join(fs.mkdtempSync(path.join(require('os').tmpdir(), 'run-open-')), 'i.html'); fs.writeFileSync(html, build());
const S = demo.STATES, sent = { do: async p => { await p.waitForFunction('X.P.data.ready'); await p.click('.rp__btn'); await p.waitForTimeout(200); } };
const until = f => ({ do: async p => { await p.waitForFunction(f, null, { polling: 'raf' }); await p.waitForTimeout(60); } }), at = ms => ({ do: p => p.waitForTimeout(ms) });
const J = [], add = (n, o) => J.push({ n, look: 'stardust', pal: 'default', W: 390, H: 844, ...o });
const read = until('X.O.data.btn'), ready = until('X.P.data.ready');
for (const look of ['stardust', 'paper', 'survival', 'cyber']) { add('lead-' + look, { look, ...S['请你掷'], ...at(2200) }); add('clue-' + look, { look, ...S['赢了给线索'], ...read }); add('points-' + look, { look, points: 1, run: demo.run({ n: 14 }), ...ready }); }
for (const [i, look] of ['stardust', 'paper', 'survival', 'cyber'].entries()) add('share-' + look, { look, ...S['掷出 1'], ...at(520 + i * 20) });
add('walk', { look: 'paper', ...S['赢了给线索'], ...at(560) }); add('push', { ...S['赢了给线索'], ...at(1130) }); add('tuck', { look: 'cyber', ...S['输了收回去'], ...at(300) });
add('pour', { points: 1, run: demo.run({ n: 14 }), ...at(430) }); add('sent', { points: 1, run: demo.run({ n: 14 }), ...sent }); add('p6', { points: 1, run: demo.run({ n: 6, ok: false }), ...ready }); add('p20', { points: 1, run: demo.run({ n: 20 }), ...ready });
add('still-clue', { reduced: 1, ...S['赢了给线索'], ...at(300) }); add('still-points', { reduced: 1, points: 1, run: demo.run({ n: 14 }), ...at(300) });
for (const [W, H] of [[320, 568], [360, 740], [430, 932]]) { add('lead-' + W, { W, H, ...S['请你掷'], ...at(2200) }); add('long-' + W, { W, H, ...S['最长的线索'], ...read }); add('points-' + W, { W, H, points: 1, run: demo.run({ n: 19 }), ...ready }); }
for (const pal of ['red', 'yellow', 'blue', 'white']) for (const look of ['stardust', 'paper', 'survival', 'cyber']) add(`pal-${look}-${pal}`, { look, pal, points: 1, run: demo.run({ n: 14 }), ...ready });
(async () => {
  const b = await chromium.launch(), q = J.filter(j => !only || only.some(k => j.n.startsWith(k))); let bad = 0;
  await Promise.all([0, 1, 2, 3].map(async () => { for (let j; (j = q.shift());) {
    const p = await b.newPage({ viewport: { width: j.W, height: j.H }, deviceScaleFactor: 2 }); p.on('pageerror', e => { bad++; console.log(j.n, e.message); }); await p.goto('file://' + html);
    await p.evaluate(`go(${JSON.stringify({ look: j.look, pal: j.pal, run: j.run, data: j.data, points: j.points, reduced: j.reduced })})`); await j.do(p); await p.screenshot({ path: path.join(out, j.n + '.png') });
    const o = await p.evaluate(`[...document.querySelectorAll('.ro__btn,.rp__btn,.rp__col,.rp__bar,.ro__line,.ro__paper.is-mine')].filter(e => { const r = e.getBoundingClientRect(); return r.left < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight || r.top < 0 || (r.height < 44 && !/line/.test(e.className)); }).map(e => e.className)`); if (o.length) { bad++; console.log(j.n, '出界或太小', o); } await p.close();
  } }));
  await b.close(); console.log(bad ? bad + ' 处不对' : '全部出好，没有出界'); process.exit(bad ? 1 : 0);
})();
