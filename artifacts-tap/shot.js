'use strict';
// 「收下纪念」那一屏，前后对照。WEB=放样例照片的目录 BEFORE=改之前的仓库 node shot.js [stardust,cyber,…]
const { execFileSync } = require('child_process'), fs = require('fs'), path = require('path');
const NAME = { stardust: '星尘', cyber: '城市', paper: '纸本', survival: '末世' };
async function one(look, pal) {
  const { start } = require('./kit.js'), k = await start({ look, pal, scene: '全', scale: 2, patch: (s) => s.replace('s.warm = true', 's.warm = false') }); // 拍这一屏用不着在底下备护照，软件渲染太慢
  await k.step(0); await k.adv(4000); await k.shot(process.env.OUT);
  if (process.env.DOWN) { const b = await k.page.locator('.se__take').boundingBox(); await k.act({ down: '.se__take' }); await k.adv(96); await k.page.screenshot({ path: process.env.DOWN, clip: { x: 0, y: b.y - 20, width: 390, height: b.height + 40 } }); }
  const bad = (await k.page.evaluate(() => window.SHOT.report().errors.map(String))).concat(k.errors).filter((t) => !/em 单位/.test(t)); if (bad.length) throw new Error(JSON.stringify(bad).slice(0, 300)); /* 纸本那处 em 底上就有 */ await k.close(); process.exit();
}
async function pair(looks) {
  const { launch } = require('../chengyinhub-xcx/scripts/dice-shot/browser.js'), tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'tap-'));
  for (const q of looks) {
    const [look, pal = 'default'] = q.split(':'), f = (n) => path.join(tmp, `${look}-${pal}-${n}.png`), run = (env) => execFileSync(process.execPath, [__filename], { stdio: 'inherit', env: { ...process.env, ONE: q, ...env } });
    run({ ROOT: process.env.BEFORE, OUT: f('a') }); run({ OUT: f('b'), DOWN: f('c') });
    const b = await launch(), page = await b.newPage({ viewport: { width: 800, height: 960 }, deviceScaleFactor: 2 }), im = (n) => `<img src="data:image/png;base64,${fs.readFileSync(f(n)).toString('base64')}" width=390>`;
    await page.setContent(`<body style="margin:0;background:#666;color:#fff;font:14px sans-serif"><div style="display:flex;gap:20px"><div>改前<br>${im('a')}</div><div>改后<br>${im('b')}<br>按下 0.1 秒<br>${im('c')}</div></div>`);
    await page.locator('body').screenshot({ path: path.join(__dirname, `收下纪念-${NAME[look]}${pal === 'default' ? '' : '-' + pal}.jpg`), type: 'jpeg', quality: 82 }); await b.close();
  }
  fs.rmSync(tmp, { recursive: true }); process.exit();
}
if (process.env.ONE) one(...process.env.ONE.split(':')).catch((e) => { console.error(process.env.ONE, e.message); process.exit(1); });
else pair((process.argv[2] || 'stardust,cyber,paper,survival,survival:white').split(',')).catch((e) => { console.error(e.message); process.exit(1); });
