#!/usr/bin/env node
/* eslint-disable no-console */
/**
 * 圣诞寻树 · 城市路线图烘图(dev-only,不进包)。
 *
 * 小程序的城市页不铺腾讯 <map>:底图是原型自己的深蓝矢量地图(web/src/world/xmasgame.js xmStyle)按原型的镜头烘成的图,
 * 树 / 起点字母 / 路线由 subpackageJourney/components/xmas-map 按同一个镜头投影画上去。本脚本用无头 Chromium 打开原型
 * (design/prototype-web 分支的 prototype/web/mp.html),每座未隐藏的城:
 *   - xmasCity(id) → 「全城」镜头 → xmas-<city>-all.jpg
 *   - 依次点每条路线卡(原型 pick(i) → api.focus)→ 「这条路线」镜头 → xmas-<city>-r<i>.jpg
 *   - 每个镜头的 center / zoom / bearing / padding / 画布尺寸 → xmas-<city>.json(组件按它做 Web Mercator 投影)
 * 图里只有底图:路线层隐藏、标记不在画布上。按「减少动态效果」打开原型,镜头不漂移(bearing = 0,正上方俯视)。
 *
 * 产物:assets/xfer-20261208/xmas/map/ ,并写 docs/handoff/xfer-20261208-oss-manifest-xmas.json
 *      (本地路径 → upload/xfer-20261208/xmas/map/<文件>;上传 OSS 由负责人做)。
 *
 * 用法:
 *   git worktree add /tmp/proto origin/design/prototype-web
 *   node scripts/xmas/bake-xmas-maps.js --web /tmp/proto/prototype/web            # 全部未隐藏的城
 *   node scripts/xmas/bake-xmas-maps.js --web /tmp/proto/prototype/web --city xa  # 只烘一座(新增 / 改了路线的城)
 * 需要 playwright(云端环境已装;本机 `npm i -D playwright` 后 `npx playwright install chromium`)。
 */
'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT_DIR = path.join(ROOT, 'assets', 'xfer-20261208', 'xmas', 'map');
const OUT_MANIFEST = path.join(ROOT, 'docs', 'handoff', 'xfer-20261208-oss-manifest-xmas.json');
const OSS_BASE = 'https://chengyin-oss.oss-cn-shanghai.aliyuncs.com/';
const OSS_PREFIX = 'upload/xfer-20261213/xmas/map/';   // 12-13 逛街找树改版再换目录：线上 1.02 仍读 xfer-20261212 那套
const REL_DIR = 'assets/xfer-20261208/xmas/map/';
const PIXEL_RATIO = 2;      // 390×844 的屏烘成 780×1688
const JPEG_QUALITY = 0.8;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.pbf': 'application/x-protobuf' };

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };

function serve(dir) {
  const server = http.createServer((req, res) => {
    const rel = decodeURIComponent(req.url.split('?')[0]);
    const file = path.join(dir, path.normalize(rel).replace(/^([/\\]|\.\.)+/, ''));
    if (file.indexOf(dir) !== 0 || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

/* ---- in-page helpers (run inside the prototype) ---- */
const inPage = {
  open: (cid) => new Promise((resolve, reject) => {
    xmasCity(cid);   // eslint-disable-line no-undef
    const t0 = Date.now();
    const wait = () => {
      const a = typeof XMAP !== 'undefined' ? XMAP : null;   // eslint-disable-line no-undef
      if (a && a.host && a.host.isConnected) { a.ready.then(() => { if (a.map.setPixelRatio) a.map.setPixelRatio(window.__bakeRatio); setTimeout(() => resolve(document.querySelectorAll('.xcity__rs .xr').length), 600); }); return; }
      if (Date.now() - t0 > 20000) { reject(new Error('map did not load for ' + cid)); return; }
      setTimeout(wait, 100);
    };
    wait();
  }),
  /* hide the route layers, wait until the map is drawn, then read the canvas inside a render frame */
  shot: (quality) => new Promise((resolve) => {
    const map = XMAP.map;   // eslint-disable-line no-undef
    map.getStyle().layers.forEach((l) => { if (/^xflow/.test(l.id)) map.setLayoutProperty(l.id, 'visibility', 'none'); });
    const read = () => {
      map.once('render', () => {
        const c = map.getCenter(), p = map.getPadding(), el = map.getContainer();
        resolve({ img: map.getCanvas().toDataURL('image/jpeg', quality),
          view: { center: [c.lng, c.lat], zoom: map.getZoom(), bearing: map.getBearing(), padding: { top: p.top || 0, bottom: p.bottom || 0, left: p.left || 0, right: p.right || 0 }, W: el.clientWidth, H: el.clientHeight } });
      });
      map.triggerRepaint();
    };
    const idle = () => { if (map.loaded() && !map.isMoving()) setTimeout(read, 250); else setTimeout(idle, 100); };
    setTimeout(idle, 300);
  }),
  pick: (i) => new Promise((resolve) => { document.querySelectorAll('.xcity__rs .xr')[i].click(); setTimeout(resolve, 1900); }),   // api.focus easeTo 1400 ms
  back: () => new Promise((resolve) => { document.querySelector('.xd__acts .xd__back').click(); setTimeout(resolve, 1900); }),
};

async function main() {
  const web = path.resolve(opt('web', ''));
  if (!opt('web') || !fs.existsSync(path.join(web, 'mp.html'))) { console.error('need --web <prototype/web>(含 mp.html)'); process.exit(2); }
  const trees = JSON.parse(fs.readFileSync(path.join(web, 'src', 'data', 'xmas', 'trees.json'), 'utf8'));
  const only = opt('city');
  const cities = trees.cities.filter((c) => !c.hidden && c.routes.length && (!only || c.id === only));
  if (!cities.length) { console.error('没有可烘的城' + (only ? ':' + only + '(隐藏 / 没有路线 / 不存在)' : '')); process.exit(2); }

  const { chromium } = require('playwright');
  const server = await serve(web);
  const url = 'http://127.0.0.1:' + server.address().port + '/mp.html';
  const browser = await chromium.launch();
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const written = [];
  const save = (name, dataUrl) => { fs.writeFileSync(path.join(OUT_DIR, name), Buffer.from(dataUrl.split(',')[1], 'base64')); written.push(name); };
  try {
    for (const c of cities) {
      const page = await browser.newPage({ viewport: { width: 1300, height: 900 }, deviceScaleFactor: PIXEL_RATIO, reducedMotion: 'reduce' });
      await page.addInitScript((r) => { window.__bakeRatio = r; }, PIXEL_RATIO);
      await page.goto(url, { waitUntil: 'load' });
      await page.waitForTimeout(1200);
      const n = await page.evaluate(inPage.open, c.id);
      if (n !== c.routes.length) throw new Error(c.id + ': 原型画了 ' + n + ' 条路线,数据里是 ' + c.routes.length);
      const meta = {};
      const all = await page.evaluate(inPage.shot, JPEG_QUALITY);
      meta.all = all.view; save('xmas-' + c.id + '-all.jpg', all.img);
      for (let i = 0; i < c.routes.length; i++) {
        await page.evaluate(inPage.pick, i);
        const r = await page.evaluate(inPage.shot, JPEG_QUALITY);
        meta['r' + i] = r.view; save('xmas-' + c.id + '-r' + i + '.jpg', r.img);
        await page.evaluate(inPage.back);
      }
      /* 路线 id 一并记下:数据换了路线而图没重烘时,组件 / 单测能看出来 */
      meta.routes = c.routes.map((r) => r.id);
      fs.writeFileSync(path.join(OUT_DIR, 'xmas-' + c.id + '.json'), JSON.stringify(meta) + '\n'); written.push('xmas-' + c.id + '.json');
      console.log(c.id + ' · 全城 + ' + c.routes.length + ' 条路线 · zoom ' + meta.all.zoom.toFixed(2));
      await page.close();
    }
  } finally {
    await browser.close();
    server.close();
  }

  let cur = {};
  try { cur = JSON.parse(fs.readFileSync(OUT_MANIFEST, 'utf8')); } catch (e) { cur = {}; }
  const out = Object.assign({ bucket: 'chengyin-oss', region: 'oss-cn-shanghai', base: OSS_BASE, files: {} }, cur);
  const files = Object.assign({}, out.files || {});
  Object.keys(files).forEach((k) => { if (k.indexOf(REL_DIR) === 0 && !fs.existsSync(path.join(ROOT, k))) delete files[k]; });
  for (const f of fs.readdirSync(OUT_DIR).sort()) files[REL_DIR + f] = OSS_PREFIX + f;
  out.files = Object.keys(files).sort().reduce((o, k) => { o[k] = files[k]; return o; }, {});
  fs.writeFileSync(OUT_MANIFEST, JSON.stringify(out, null, 2) + '\n');
  console.log('wrote ' + written.length + ' files → ' + path.relative(ROOT, OUT_DIR) + ' · manifest ' + path.relative(ROOT, OUT_MANIFEST));
}

main().catch((e) => { console.error(e); process.exit(1); });
