'use strict';
// node shot.js 场景 外观 [配色] [毫秒…]   → 图/场景-外观-毫秒.jpg。用仓库自己的 scripts/dice-shot 跑真的护照组件，云端浏览器画的，不是真机
const fs = require('fs'), path = require('path'), Module = require('module');
const ROOT = path.resolve(__dirname, '../..'), XCX = path.join(ROOT, 'chengyinhub-xcx'), SHOT = path.join(XCX, 'scripts/dice-shot'), DEMO = path.join(__dirname, 'demo.js');
const load = Module._extensions['.js'];
Module._extensions['.js'] = (m, f) => ([path.join(SHOT, 'compile.js'), path.join(SHOT, 'page.js')].includes(f) ? m._compile(fs.readFileSync(f, 'utf8').replace(/path\.join\((?:path\.resolve\()?dir\)?, 'demo\.js'\)/g, JSON.stringify(DEMO)), f) : load(m, f));
const { buildPage } = require(path.join(SHOT, 'page.js')), { SITE, launch, openPage } = require(path.join(SHOT, 'browser.js'));
const [, , scene, look, pal = 'default', ...at] = process.argv, W = 390, H = 844, OUT = process.env.OUT || path.join(__dirname, '图');
(async () => {
  let { html } = buildPage(path.join(XCX, 'subpackagePass/run-passport'), true);
  html = html.replace('if (shown) book.pace(gap);', 'if (shown) ;').replace(/function fsUrl|const fsUrl = \(p\) => /, (m) => m + "p.includes('/@sample/') ? '/sample/' + p.split('/@sample/')[1] : ").replace('<style>', `<style>#phone{--cy-page-x:${32 * W / 750}px;--cy-comp-nav-back-size:${64 * W / 750}px}`);
  const browser = await launch(), o = await openPage(browser, { w: W, h: H, scale: 1, mounts: { '/page.html': html, '/fs': '/', '/sample': path.join(ROOT, 'assets/covers/official-20-chapters') } }), { page } = o;
  await page.goto(`${SITE}/page.html`); if (o.errors.length) throw new Error(o.errors.slice(0, 3).join('\n'));
  await page.evaluate((a) => window.SHOT.open(a), { scene, look, pal, w: W, h: H });
  const adv = (ms) => page.evaluate((m) => window.SHOT.vt.adv(m, 50), ms), up = () => page.evaluate(() => [...document.querySelectorAll('#phone *')].some((e) => typeof e.className === 'string' && /rp__scene|rp__page/.test(e.className) && !/is-off/.test(e.className)));
  for (let t = 0; t < 9000 && !(await up()); t += 100) await adv(100);
  fs.mkdirSync(OUT, { recursive: true }); let now = 0;
  for (const ms of at.length ? at.map(Number) : [1200]) { await adv(ms - now); now = ms; await page.locator('#phone').screenshot({ path: path.join(OUT, `${scene}-${look}-${ms}.jpg`), type: 'jpeg', quality: 85 }); }
  const r = await page.evaluate(() => window.SHOT.report()); console.log(scene, look, '缺图', [...o.lost].slice(0, 4).join(' '), '报错', JSON.stringify(r.errors.concat(o.errors)).slice(0, 400), '提醒', JSON.stringify(r.warn).slice(0, 200)); await browser.close();
})().catch((e) => { console.error(scene, look, e.message.slice(0, 600)); process.exit(1); });
