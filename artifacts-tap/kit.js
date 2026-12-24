'use strict';
// 用仓库自己的 scripts/dice-shot 把真的 run-stage（里头是真的 run-passport）跑进浏览器。只换掉 demo.js 从哪读
const fs = require('fs'), path = require('path'), Module = require('module');
const XCX = path.resolve(process.env.ROOT || path.join(__dirname, '..'), 'chengyinhub-xcx'), SHOT = path.join(XCX, 'scripts/dice-shot'), DEMO = path.join(__dirname, '../artifacts-passport/only/demo.js');
const load = Module._extensions['.js'];
Module._extensions['.js'] = (m, f) => { if (![path.join(SHOT, 'compile.js'), path.join(SHOT, 'page.js')].includes(f)) return load(m, f); return m._compile(fs.readFileSync(f, 'utf8').replace(/path\.join\((?:path\.resolve\()?dir\)?, 'demo\.js'\)/g, JSON.stringify(DEMO)), f); };
// 票夹是页面不是组件：读它的 json 时补上那一行；停稳时看不见的（弹窗、骨架、二维码那些）换成空的。文件不动
const read = fs.readFileSync; fs.readFileSync = (f, ...a) => { const v = read.call(fs, f, ...a); return typeof v === 'string' && String(f).endsWith('subpackageMember/signup/index.json') ? page(JSON.parse(v)) : v; };
function page(j) { const o = {}; for (const [k, v] of Object.entries(j.usingComponents)) o[k] = ['cy-nav-bar', 'cy-icon'].includes(k) ? v : '../../../artifacts-passport/all/blank/index'; o.video = '../../../artifacts-passport/all/blank/index'; return JSON.stringify({ component: true, usingComponents: o }); }
const { buildPage } = require(path.join(SHOT, 'page.js')), { SITE, launch, openPage } = require(path.join(SHOT, 'browser.js'));
const SAMPLE = process.env.WEB || ''; // 网页的 proto/run/site 目录：样例照片和特黑字体
async function start({ size = [390, 844], look, pal = 'default', scene = '全', reduced = false, scale = 1, pace = false, patch = (s) => s, dir = 'pages/playrun/components/run-stage' }) {
  let { html } = buildPage(path.join(XCX, dir), true);
  if (!pace) html = html.replace('if (shown) book.pace(gap);', 'if (shown) ;'); // 软件渲染一格要上百毫秒，不让它自己降档
  html = patch(html.replace(/function fsUrl|const fsUrl = \(p\) => /, (m) => m + "p.includes('/@sample/') ? '/sample/' + p.split('/@sample/')[1] : "));
  html = html.replace('<style>', `<style>@font-face{font-family:CyHei;font-weight:900;src:url(/sample/book/heavy.woff2)}#phone{--cy-page-x:${32 * size[0] / 750}px;--cy-comp-nav-back-size:${64 * size[0] / 750}px}${process.env.SKY ? ':where(.rs,.rp,.rp__head,.rp__wallet,.rp__btn,:is(.rp,.rp__wallet,.rp__btn) :is(wx-view,wx-host)){position:relative;overflow:hidden}' : ''}`);
  const browser = await launch(), o = await openPage(browser, { w: size[0], h: size[1], scale, mounts: { '/page.html': html, '/fs': '/', '/sample': path.join(SAMPLE, 'assets') } }), { page } = o;
  await page.goto(`${SITE}/page.html`); if (o.errors.length) throw new Error(o.errors.slice(0, 3).join('\n')); await page.evaluate(() => document.fonts.load('900 20px CyHei', '甲').catch(() => {}));
  await page.evaluate((a) => window.SHOT.open(a), { scene, look, pal, w: size[0], h: size[1], reduced, force: reduced ? ['reduced'] : [] });
  const adv = (ms, step = 50) => page.evaluate(async ([m, s]) => { await window.SHOT.vt.adv(m, s); }, [ms, step]), act = (s) => page.evaluate((x) => window.SHOT.live.step(x), s);
  return { page, adv, act, step: (i) => page.evaluate((n) => window.SHOT.step(n), i), report: () => page.evaluate(() => window.SHOT.report()), errors: o.errors, lost: o.lost, shot: (f) => page.locator('#phone').screenshot(f ? { path: f } : {}), close: () => browser.close() };
}
module.exports = { start };
