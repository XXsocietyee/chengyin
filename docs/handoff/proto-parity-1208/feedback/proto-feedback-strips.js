// FEEDBACK 1210 · 原型判对 / 判错那一下的慢放条带(dev-only,不进包)。
// 用法(仓库根下):NODE_PATH=$(npm root -g) PROTO_DIR=<解开的 prototype/web> OUT=<目录> node docs/handoff/proto-parity-1208/feedback/proto-feedback-strips.js
// 每个 外观 × 玩法 × 对/错:慢放 SCALE 倍(虚拟时钟,沿用 chengyinhub-xcx/scripts/_proto_states.js 的 MOTION_PRELUDE),
// 从按下「确认」起每 STEP 原型毫秒拍一帧,共 N 帧;再拼成一张横条 <look>-<key>-<phase>.png(每格下方写原型时刻)。
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const P = require('../../../../chengyinhub-xcx/scripts/_proto_states.js');

const SCALE = Number(process.env.SCALE || 8);
const STEP = Number(process.env.STEP || 100);     // 原型时间(ms)
const N = Number(process.env.N || 14);
const LOOKS = (process.env.LOOKS || 'stardust,paper,survival,cyber').split(',');
const KEYS = (process.env.KEYS || 'qaPick,sort').split(',');
const OUT = path.resolve(process.env.OUT || 'feedback-strips');
const DIR = path.resolve(process.env.PROTO_DIR);

async function main() {
  const http = require('http');
  const srv = http.createServer((req, res) => {
    const f = path.join(DIR, decodeURIComponent(req.url.split('?')[0]) === '/' ? 'mp.html' : decodeURIComponent(req.url.split('?')[0]));
    if (!f.startsWith(DIR) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    const ext = path.extname(f); res.writeHead(200, { 'content-type': ({ '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json' })[ext] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port + '/';
  const browser = await chromium.launch();
  fs.mkdirSync(OUT, { recursive: true });
  for (const look of LOOKS) for (const key of KEYS) for (const phase of ['correct', 'wrong']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await ctx.addInitScript(P.MOTION_PRELUDE);
    await ctx.route('**/*', (r) => (P.isLoopback(r.request().url()) ? r.continue() : r.abort()));
    const page = await ctx.newPage();
    await page.goto(base + 'mp.html', { waitUntil: 'load' });
    await page.waitForFunction(() => typeof startGame === 'function' && Array.isArray(GAMES));
    await page.evaluate((fam) => { OVR = { style: fam, pal: 'default' }; startGame(GAMES[0]); openChapter(); }, look);
    await page.waitForTimeout(2500);
    await page.evaluate((k) => tryGame(k), key);
    await page.waitForSelector('.gk');
    await page.waitForTimeout(1500);
    const tmp = path.join(OUT, '_f'); fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
    // 选中但先不确认:真点选项,让原型自己的 .sel / markIn / gres 走完
    await page.evaluate(({ k, ok }) => {
      const box = [...document.querySelectorAll('.gk')].pop(); box.scrollIntoView({ block: 'center' });
      const d = DEMO[k]();
      if (Array.isArray(d.options)) { const opts = [...box.querySelectorAll('.opt')]; const i = d.options.findIndex((o) => (ok ? o.ok : !o.ok)); opts[i].click(); window.__go = () => { LAST_PRESS = [...box.querySelectorAll('button')].find((b) => b.textContent.trim() === '确认').getBoundingClientRect(); [...box.querySelectorAll('button')].find((b) => b.textContent.trim() === '确认').click(); }; }
      else { const b = [...box.querySelectorAll('button')].pop(); window.__go = () => { LAST_PRESS = b.getBoundingClientRect(); const api = gameApi(box, () => {}, null); if (ok) api.ok('顺序全对', '排序全对'); else api.bad('第 2 条的位置不对'); }; }
    }, { k: key, ok: phase === 'correct' });
    await page.evaluate((s) => window.__setMotionScale(s), SCALE);
    const t0 = Date.now();
    await page.evaluate(() => window.__go());
    for (let i = 0; i < N; i++) {
      const w = t0 + i * STEP * SCALE - Date.now(); if (w > 0) await page.waitForTimeout(w);
      const ph = await page.$('#ph, .ph');
      await ph.screenshot({ path: path.join(tmp, String(i).padStart(2, '0') + '.png') });
    }
    await ctx.close();
    const name = look + '-' + key + '-' + phase;
    execFileSync('python3', ['-c', `
import sys,glob
from PIL import Image, ImageDraw
fs=sorted(glob.glob(sys.argv[1]+'/*.png')); step=int(sys.argv[3])
ims=[Image.open(f).convert('RGB') for f in fs]
w,h=ims[0].size; s=0.5; tw,th=int(w*s),int(h*s)
out=Image.new('RGB',(tw*len(ims),th+22),(255,255,255)); d=ImageDraw.Draw(out)
for i,im in enumerate(ims):
  out.paste(im.resize((tw,th)),(i*tw,0)); d.text((i*tw+6,th+5),'%d ms'%(i*step),fill=(0,0,0))
out.save(sys.argv[2],quality=80)
`, tmp, path.join(OUT, name + '.jpg'), String(STEP)]);
    fs.rmSync(tmp, { recursive: true, force: true });
    console.log('strip', name);
  }
  await browser.close(); srv.close();
}
main().catch((e) => { console.error(e); process.exit(1); });
