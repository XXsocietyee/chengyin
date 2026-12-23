'use strict';
// 开浏览器；网页和本地图片走一个假网址，画布才不会因为 file:// 被锁。
const fs = require('node:fs');
const path = require('node:path');

const SITE = 'http://dice.shot';
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.woff2': 'font/woff2' };

function loadChromium() {
  for (const name of ['playwright', 'playwright-core']) {
    try {
      return require(name).chromium;
    } catch (e) {
      if (e.code !== 'MODULE_NOT_FOUND') throw e;
    }
  }
  throw new Error('没有 playwright。云端先跑：npm i --no-save playwright && npx playwright install chromium');
}

const launch = () => loadChromium().launch({
  executablePath: process.env.DICE_SHOT_BROWSER || undefined,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--force-color-profile=srgb'],
});

// mounts：{ '/前缀': 目录 或 html 字符串 }
async function openPage(browser, { w, h, scale = 2, mounts = {} }) {
  const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale });
  const page = await context.newPage();
  const errors = [];
  const lost = new Set();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === 'data:' || url.protocol === 'blob:') return route.continue();
    if (url.origin !== SITE) { lost.add(url.href); return route.abort(); }
    const p = decodeURI(url.pathname);
    const hit = Object.keys(mounts).filter((k) => p.startsWith(k)).sort((a, b) => b.length - a.length)[0];
    if (hit === undefined) return route.fulfill({ status: 404 });
    if (mounts[hit].startsWith('<!')) return route.fulfill({ contentType: TYPE['.html'], body: mounts[hit] });
    const file = path.join(mounts[hit], p.slice(hit.length));
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { if (!/favicon/.test(file)) lost.add(file); return route.fulfill({ status: 404 }); }
    return route.fulfill({ contentType: TYPE[path.extname(file).toLowerCase()] || 'application/octet-stream', body: fs.readFileSync(file) });
  });
  return { page, errors, lost, close: () => context.close() };
}

const safeName = (s) => String(s).replace(/[\\/:*?"<>|\s]+/g, '_');

module.exports = { SITE, launch, openPage, safeName };
