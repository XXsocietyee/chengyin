// 出图：node run-open/test/kit/shot.js <放哪儿> [只要哪几张，逗号隔开的开头]。要有 playwright。
// 时间是假的，每次结果一样；动作停稳了再按快门。顺便查：有没有出界、按钮够不够大、网页报没报错。
const process = require('process'), fs = require('fs'), os = require('os'), path = require('path'), { chromium } = require('playwright'), { build } = require('./page.js');
const open = require('../../demo.js'), ball = require('../../../run-ball/demo.js').RUN;
const [, , out, only] = process.argv, want = only ? only.split(',') : null, LOOKS = ['stardust', 'paper', 'survival', 'cyber'], O = open.STATES, J = [];
const add = (n, first, ms, o) => J.push({ n, first, ms, look: 'stardust', pal: 'default', W: 390, H: 844, scene: 'duel', ...o });
const pal = l => (l === 'paper' ? 'yellow' : 'default');      // 纸本照原型截图用旧纸
const P = (n, o) => ['run-points', { run: open.run({ n, ...o }) }], B = (run, data) => ['run-ball', { run, data }], F = (type, k, from, to, more) => ['run-feel', { data: { event: { id: 1, type, k, from, to }, ...more } }];
LOOKS.forEach(look => {
  const o = { look, pal: pal(look) }, b = { ...o, scene: 'ball' }, q = { ...o, scene: 'quiz' };
  add('open-' + look + '-1lead', ['run-open', O['请你掷']], 2200, o); add('open-' + look + '-2clue', ['run-open', O['赢了给线索']], 3000, o); add('open-' + look + '-3tuck', ['run-open', O['输了收回去']], 420, o); add('open-' + look + '-4share', ['run-open', O['掷出 1']], 560, o); add('open-' + look + '-5points', P(14), 2600, o);
  add('ball-' + look + '-1start', B(ball.hp, { from: { x: 120, y: 330 } }), 700, b); add('ball-' + look + '-2mid', B(ball.hp, { marks: { bad: 2, ok: 0.6 } }), 9000, b); add('ball-' + look + '-3all', B(ball.all), 12000, b);
  [300, 560, 760, 1000].forEach((ms, i) => add(`feel-${look}-${i}`, F('lose', 'hp', 2, 1), ms, q)); add(`feel-${look}-4gain`, F('gain', 'luck', 2, 3), 380, q); add(`feel-${look}-5light`, F('lose', 'hp', 3, 2, { bg: '#fff8ea', tint: '#2a2420' }), look === 'survival' ? 620 : 700, { ...q, bg: '#fff8ea' });
});
for (const [W, H] of [[320, 568], [360, 740], [430, 932]]) {
  const o = { W, H }; add(`size-${W}-1lead`, ['run-open', O['请你掷']], 2200, o); add(`size-${W}-2long`, ['run-open', O['最长的线索']], 3000, o); add(`size-${W}-3points`, P(20), 2600, o); add(`size-${W}-4ball`, B(ball.all, { from: { x: W - 80, y: H - 200 } }), 900, { ...o, scene: 'ball' }); add(`size-${W}-5feel`, F('lose', 'hp', 2, 1), 760, { ...o, scene: 'quiz' });
}
[0, 60, 140, 240, 420, 640, 900, 1300].forEach((ms, i) => add('hand-' + i, ['run-open', O['赢了给线索']], ms, { keep: 3000, pal: 'yellow', look: 'paper' }));
const still = { reduced: true }; add('still-1clue', ['run-open', O['赢了给线索']], 400, still); add('still-2points', P(14), 400, still); add('still-3twenty', P(20), 400, still); add('still-4ball', B(ball.hp), 700, { ...still, scene: 'ball' }); add('still-5feel', F('lose', 'hp', 2, 1), 400, { ...still, scene: 'quiz' });
for (const look of LOOKS) for (const p of ['default', 'red', 'yellow', 'blue', 'white']) add(`pal-${look}-${p}`, P(14), 2600, { look, pal: p });

(async () => {
  fs.mkdirSync(out, { recursive: true }); const html = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'run-shot-')), 'i.html'); fs.writeFileSync(html, build());
  const b = await chromium.launch(), q = J.filter(j => !want || want.some(k => j.n.startsWith(k))), n = q.length; let bad = 0;
  await Promise.all([0, 1, 2, 3].map(async () => { for (let j; (j = q.shift());) {
    const p = await b.newPage({ viewport: { width: j.W, height: j.H }, deviceScaleFactor: 2 }); p.on('pageerror', e => { bad++; console.log(j.n, e.message); });
    await p.clock.install({ time: 1e12 }); await p.goto('file://' + html); await p.clock.pauseAt(1e12 + 5000);
    await p.evaluate(o => window.go(o), j); if (j.keep) { await p.clock.runFor(j.keep); await p.evaluate(() => window.X.c['run-open'].onKeep()); }
    await p.clock.runFor(j.ms); await p.waitForTimeout(j.keep || j.ms < 1200 ? 260 : 1700); await p.screenshot({ path: path.join(out, j.n + '.png') });
    const o = await p.evaluate(() => [...document.querySelectorAll('.ro__btn,.rp__btn,.rp__col,.rp__bar,.ro__line,.ro__paper.is-mine')].filter(e => { const r = e.getBoundingClientRect(); return r.left < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight || r.top < 0 || (r.height < 44 && !/line/.test(e.className)); }).map(e => e.className)); if (o.length) { bad++; console.log(j.n, '出界或太小', o); } await p.close();
  } }));
  await b.close(); console.log(bad ? bad + ' 处不对' : n + ' 张，没有出界，没有报错'); process.exit(bad ? 1 : 0);
})();
