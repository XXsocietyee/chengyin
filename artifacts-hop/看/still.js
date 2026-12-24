'use strict';
// 票夹停好以后，改前改后逐像素比。node still.js 改前的站点目录 改后的站点目录 [外观] [场景,场景]   站点目录 = SITE=… node run.js x 搭 出来的那个
const { spawnSync } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
const CASES = { 一张: {}, 三张: { many: 1 }, 圣诞颂歌: { carol: 9920001 }, 没有画布: { noGl: 1, many: 1 }, 减弱动态: { reduced: 1, many: 1 }, 开了掷骰: { dice: 1, many: 1 }, 读失败: { fail: 1 }, 从护照来: { film: 1 }, 从护照退回来: { film: 1, under: 1, many: 1 } };
const [, , a, b, look = 'stardust', pick] = process.argv, names = pick ? pick.split(',') : Object.keys(CASES);
if (process.env.ONE) (async () => {
  const { open, passport } = require('./run.js');
  for (const n of names) { const cfg = { look, ...CASES[n] }, T = await open(cfg);
    if (cfg.film) { await passport(T); await T.run(3000); } else { await T.ev((f) => { if (f) window.WENT = 1; const wx = window.WX; if (window.CFG.reduced) wx.setStorageSync('play_reduced_motion', true); wx.PAGES.length = 0; wx.navUp('/subpackageMember/signup/index'); }, !!cfg.fail); await T.run(3500); }
    fs.writeFileSync(path.join(process.env.ONE, `${look}-${n}.png`), await T.shot()); await T.close(); }
})().catch((e) => { console.error(e.message.slice(0, 900)); process.exit(1); });
else {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'still-')), sub = (k) => { const d = path.join(dir, k); fs.mkdirSync(d); return d; }, kids = [[a, sub('改前'), process.env.OLD], [b, sub('改后'), '']];
  for (const [site, d, xcx] of kids) { const r = spawnSync(process.execPath, [__filename, a, b, look, names.join()], { env: { ...process.env, SITE: site, ONE: d, ...(xcx ? { XCX: xcx } : {}) }, encoding: 'utf8' }); if (r.status) { console.log('红', look, r.stderr.slice(0, 900)); process.exit(1); } }
  const r = spawnSync('python3', ['-c', `
import sys
from PIL import Image, ImageChops
for n in sys.argv[3].split(','):
    p, q = [Image.open(f'{sys.argv[1]}/{k}/{sys.argv[2]}-{n}.png').convert('RGB') for k in ('改前', '改后')]
    d = ImageChops.difference(p, q); px = sum(1 for v in zip(*[iter(d.tobytes())] * 3) if v != (0, 0, 0)); print('过' if not px else '红', sys.argv[2], n, '不一样的点', px, '最大差', max(e[1] for e in d.getextrema()), '亮度', round(sum(p.convert('L').tobytes()) / (p.width * p.height), 1))
`, dir, look, names.join()], { encoding: 'utf8' }); console.log(r.stdout + r.stderr, dir);
}
