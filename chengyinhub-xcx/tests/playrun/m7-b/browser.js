/* 开一个装好组件的浏览器页面。字体、原型目录都可以不给：给了才像。 */
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../../..');
const C = 'pages/playrun/components/';
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

function files() {
  const o = {};
  ['story-echo', 'story-side'].forEach((n) => fs.readdirSync(path.join(root, C + n)).filter((f) => /\.(js|json|wxml|wxss)$/.test(f)).forEach((f) => { o[C + n + '/' + f] = read(C + n + '/' + f); }));
  [...fs.readdirSync(path.join(root, 'pages/playrun/skins')).filter((f) => f.endsWith('.js')).map((f) => 'skins/' + f), 'core/lifetime.js', 'core/look.js', 'core/base-behavior.js', 'core/pet.js', 'components/story-ending/model.js', 'components/story-ending/breaks.js'].forEach((f) => { o['pages/playrun/' + f] = read('pages/playrun/' + f); });
  o['utils/canvas-lifetime.js'] = read('utils/canvas-lifetime.js');
  return o;
}
async function open(opts) {
  const o = Object.assign({ w: 390, h: 844, dpr: 1 }, opts);
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: o.w, height: o.h }, deviceScaleFactor: o.dpr });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  const F = files(), css = (s) => s.replace(/(-?[\d.]+)rpx/g, (_, n) => (n * o.w) / 750 + 'px');
  const tokens = read('style/tokens.wxss').replace(/(^|[\s,}])page(?=[\s,{])/g, '$1:root');
  const font = o.font && fs.existsSync(o.font) ? '@font-face{font-family:Rub;src:url(data:font/woff2;base64,' + fs.readFileSync(o.font).toString('base64') + ')}' : '';
  const kai = o.kai && fs.existsSync(o.kai) ? '@font-face{font-family:CyWenKai;font-weight:400 700;src:url(data:font/woff2;base64,' + fs.readFileSync(o.kai).toString('base64') + ')}' : '';
  await page.setContent('<!doctype html><meta charset="utf-8"><style>' + font + kai + css(tokens) + css(read('pages/play/look-tokens.wxss')) + css(F[C + 'story-echo/index.wxss']) + css(F[C + 'story-side/index.wxss']) + 'html,body{margin:0}.play{min-height:100vh;background:var(--lk-bg);font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Helvetica Neue","Noto Sans SC",sans-serif}canvas{display:block}</style><div class="play" id="page"></div>');
  await page.addScriptTag({ content: 'window.W=' + o.w + ';window.FILES=' + JSON.stringify(F).replace(/<\//g, '<\\/') + ';' });
  await page.addScriptTag({ content: fs.readFileSync(path.join(__dirname, 'runtime.js'), 'utf8') });
  if (font) await page.evaluate(() => document.fonts.load('30px Rub', '把'));
  if (kai) await page.evaluate(() => document.fonts.load('30px CyWenKai', '把'));
  return { browser, page, errors, font: font ? 'Rub' : '' };
}
module.exports = { open, root, C };
