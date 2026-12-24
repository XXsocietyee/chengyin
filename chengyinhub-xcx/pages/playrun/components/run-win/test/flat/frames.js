/* 左网页、中立体、右放图，同一毫秒、同一站位的并排图。不是测试用例，手动跑，先后两步：
   node test/frames.js --only --proto … --pets … --out <目录>   网页那一列（run-win 自己的脚本，拍一次就存着）
   node test/flat/frames.js --pets … --film <出好的图> --out <同一目录> [--look a,b] [--case a,b] [--pal default] [--at 毫秒,毫秒] [--reduced] [--sheet 目录] [--side f] [--slow 6：处理器放慢几倍，量一帧多久] */
'use strict';
const fs = require('fs'), path = require('path'), { argv, env } = process, SHOT = path.join(__dirname, '../../../../../../scripts/dice-shot'), { bundle } = require(path.join(SHOT, 'bundle.js')), { SITE, launch, openPage } = require(path.join(SHOT, 'browser.js'));
const arg = (k, d) => { const i = argv.indexOf('--' + k); return i < 0 ? d : argv[i + 1]; }, OUT = arg('out'), PAL = arg('pal', 'default'), still = argv.includes('--reduced'), W = +arg('w', 390), at = arg('at', ''), list = (k, d) => arg(k, d).split(',').filter(Boolean);
if (!OUT || env.NODE_TEST_CONTEXT) process.exit(0);
const KEY = { win: [240, 640, 960, 1840], edge: [640, 1040, 1360, 1840], far: [240, 480, 1120, 1600], crit: [160, 560, 960, 2080], full: [400, 880, 1120, 2080] };
const LOOKS = list('look', 'stardust,paper,survival,cyber'), CASES = list('case', 'win,edge,far,crit,full'), stem = (l, c) => `${l}-${PAL}-${c}-${W}${still ? '-r' : ''}`, file = (l, c, t, s) => path.join(OUT, `${stem(l, c)}-${t}-${s}.png`), times = (l, c) => (at ? at.split(',').map(Number) : arg('sheet') && KEY[c] ? KEY[c] : fs.readdirSync(OUT).map(f => new RegExp(`^${stem(l, c)}-(\\d+)-w\\.png$`).exec(f)).filter(Boolean).map(m => +m[1]).sort((a, b) => a - b));
const NAME = { win: '赢', edge: '险胜', near: '差一点', far: '输', one: '掷出 1', crit: '掷出 20', lucky: '幸运三颗', full: '幸运五颗' };
(async () => {
  const b = await launch(), jobs = LOOKS.flatMap(l => CASES.flatMap(c => list('side', 'm,f').map(s => [l, c, s]))); let bad = 0;
  const html = `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:black}#p{position:relative;overflow:hidden}#w,canvas{position:absolute;inset:0;width:100%;height:100%}</style><div id="p"><div id="w"><canvas id="a"></canvas><canvas id="b"></canvas></div></div><script>${bundle(path.join(__dirname, 'entry.js'), 'FLATF')}</script>`;
  const one = async ([look, name, side]) => {
    const w = JSON.parse(fs.readFileSync(path.join(OUT, stem(look, name) + '.json'))), { page, errors, close } = await openPage(b, { w: w.W, h: w.H, scale: 1, mounts: { '/page.html': html, '/pets': path.resolve(arg('pets')), '/film': path.resolve(arg('film')), '/out': path.resolve(OUT) } });
    try {
      if (+arg('slow', 0)) await (await page.context().newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: +arg('slow') });
      await page.goto(SITE + '/page.html'); await page.evaluate(async ([o, w, bg]) => { const p = document.getElementById('p'); p.style.width = w.W + 'px'; p.style.height = w.H + 'px'; p.style.background = `url(${bg}) 0 0/100% 100%`; window.M = await FLATF.mount(o, w); }, [{ look, pal: PAL, pet: arg('pet', 'peng'), reduced: still, gl: side === 'm' }, w, `/out/${stem(look, name)}-bg-w.png`]);
      for (const t of times(look, name)) { const r = await page.evaluate(n => window.M.go(n), t); await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); await page.locator('#p').screenshot({ path: file(look, name, t, side) }); if (side === 'f') console.log(look, name, t, '笔数', r.pen, '一帧(九成)', r.cost.toFixed(1), '最慢', r.top.toFixed(1), '备图', r.prep.toFixed(0)); }
      if (errors.length) { bad++; console.log(look, name, side, '报错', errors.slice(0, 2)); }
    } finally { await close(); }
  };
  const lane = async () => { for (let j = jobs.shift(); j; j = jobs.shift()) try { await one(j); } catch (e) { bad++; console.log(...j, e.message.slice(0, 500)); } }; await Promise.all(Array.from({ length: +arg('lanes', 3) }, lane));
  /* 一套主题两张：一行一种结果，每个时刻左网页、中立体、右放图 */
  if (arg('sheet')) { fs.mkdirSync(arg('sheet'), { recursive: true }); for (const look of LOOKS) for (const [tag, set] of [['赢-险胜-输', ['win', 'edge', 'far']], ['掷出20-幸运', ['crit', 'full']]]) {
    const L = set.filter(c => CASES.includes(c)); if (!L.length) continue; const img = f => (fs.existsSync(f) ? `<img src="data:image/png;base64,${fs.readFileSync(f).toString('base64')}">` : '<i></i>'), p = await b.newPage({ viewport: { width: 1660, height: 100 } });
    await p.setContent('<style>body{margin:0;background:#222;color:#fff;font:13px sans-serif;padding:6px}section{display:flex;gap:10px;margin-bottom:6px}div{display:grid;grid-template-columns:repeat(3,132px);gap:2px}b{grid-column:1/4;font-weight:400}img,i{width:132px;display:block}</style>' + L.map(c => `<section>${times(look, c).map(t => `<div><b>${NAME[c]} ${t} 毫秒：网页｜立体｜放图</b>${['w', 'm', 'f'].map(s => img(file(look, c, t, s))).join('')}</div>`).join('')}</section>`).join('')); /* ds-ok 对照图的底 */
    await p.locator('body').screenshot({ path: path.join(arg('sheet'), `${look}-${tag}${still ? '-减弱动态' : ''}.jpg`), type: 'jpeg', quality: +arg('q', 70) }); await p.close(); } }
  await b.close(); process.exit(bad ? 1 : 0);
})();
