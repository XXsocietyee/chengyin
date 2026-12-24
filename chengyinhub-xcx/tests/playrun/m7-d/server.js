/* 截图和浏览器测试共用：开一个只在本机的小服务，样例图取自原型分支（proto/dice-run）的工作树 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { page } = require('./harness.js');

const PROTO = process.env.PROTO_DIR || path.resolve(__dirname, '../../../../../proto');
const SITE = path.join(PROTO, 'proto/run/site');
/* 真笔迹：组件目录里已经有就用它，没有就从 dice/m7-b 取，再没有就是替身 */
function ink() {
  try { return fs.readFileSync(path.resolve(__dirname, '../../../pages/playrun/components/story-echo/ink.js'), 'utf8'); } catch (e) { /* 还没合 */ }
  try { return execFileSync('git', ['show', 'origin/dice/m7-b:chengyinhub-xcx/pages/playrun/components/story-echo/ink.js'], { cwd: __dirname, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { return ''; }
}
function file(url) {
  if (url === '/fonts/mashan.woff2') return path.join(SITE, 'assets/fonts/mashan.woff2');
  /* 宠物图：先看 PETS_DIR（从图床下好的 <宠物>-<动作>.webp），没有的话阿蓬用原型里那张，别的就是没有，不拿别人顶 */
  const pet = /^\/pets\/(\w+)-(cheer|sad)\.webp$/.exec(url);
  if (pet) { const f = process.env.PETS_DIR ? path.join(process.env.PETS_DIR, pet[1] + '-' + pet[2] + '.webp') : ''; return f && fs.existsSync(f) ? f : pet[1] === 'peng' ? path.join(SITE, 'pet', pet[2] + '.webp') : ''; }
  const pic = /^\/sample\/(\w+)\.jpg$/.exec(url);
  return pic ? path.join(SITE, 'assets/sample', pic[1] + '.jpg') : '';
}
function serve() {
  const src = ink();
  const s = http.createServer((q, r) => {
    const u = new URL(q.url, 'http://x');
    if (u.pathname === '/') { r.setHeader('content-type', 'text/html'); r.end(page({ ink: src, safe: { bar: +u.searchParams.get('bar'), top: +u.searchParams.get('top'), bottom: +u.searchParams.get('bottom') } })); return; }
    const f = file(u.pathname);
    if (f && fs.existsSync(f)) { r.end(fs.readFileSync(f)); return; }
    r.statusCode = 404; r.end();
  });
  return new Promise((ok) => s.listen(0, '127.0.0.1', () => ok({ url: 'http://127.0.0.1:' + s.address().port + '/', real: !!src, close: () => s.close() })));
}
const SCREENS = [[320, 568, 20, 60, 0], [360, 640, 24, 68, 0], [375, 667, 20, 60, 0], [390, 844, 47, 90, 34], [430, 932, 59, 102, 34]];
async function open(browser, base, scr, dpr) {
  const pg = await browser.newPage({ viewport: { width: scr[0], height: scr[1] }, deviceScaleFactor: dpr || 1, hasTouch: true });
  pg.errors = [];
  pg.on('pageerror', (e) => pg.errors.push(e.message));
  await pg.goto(base + '?bar=' + scr[2] + '&top=' + scr[3] + '&bottom=' + scr[4]);
  await pg.evaluate(() => document.fonts.load('40px Rub', '把门'));
  await pg.evaluate(() => { window.WXS = LOAD('turn.wxs'); window.DEMO = LOAD('demo.js'); });
  return pg;
}
/* 挂上一个状态；over 盖属性，data 盖 data 里的字段 */
const mount = (pg, name, over, data) => pg.evaluate(([name, over, data]) => {
  const s = Object.assign({}, DEMO.states[name], over); s.data = Object.assign({}, s.data, { font: 'Rub' }, data);
  if (window.C) window.C.kill();
  document.getElementById('host').innerHTML = ''; LOG.events = []; LOG.sets = 0; LOG.saves = 0;
  const sk = LOAD('face.js').cardBase(s.look, s.pal); document.body.style.background = sk.bg;
  window.C = MOUNT(document.getElementById('host'), '', s, { turn: WXS });
}, [name, over || {}, data || {}]);

module.exports = { serve, open, mount, SCREENS, SITE };
