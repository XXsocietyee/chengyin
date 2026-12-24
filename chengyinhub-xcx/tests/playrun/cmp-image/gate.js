#!/usr/bin/env node
'use strict';
// 原尺寸单格：左网页右小程序，各 780×1688（390×844 的两倍），一个时刻一张，不超过 500 KB。
// 先让三个 cmp 把每一格存下来，再拼：
//   GATE=1 node tests/playrun/cmp-dot/cmp.js stardust --long --raw 目录 --out 目录
//   GATE=1 RAW=目录 node tests/playrun/cmp-choice/cmp.js paper --long --out 目录
//   GATE=1 RAW=目录 node tests/playrun/cmp-image/six.js image paper --long --out 目录
//   SHUT=1 LAG=100 GATE=1 RAW=目录 node tests/playrun/cmp-image/six.js image paper --long --out 目录   （选图「合上」那一格）
//   node tests/playrun/cmp-image/gate.js 目录 dot=stardust choice=paper image=paper
// ONLY=手在动,判对 只拼这几格。选图另拼一张线的放大图（6 倍）：上面手正划着，中间站定的左边，下面站定的接头
// OLD=目录（改前那一份 --raw 出来的）：选图再拼一张接头，6 倍，左网页、中改前、右改后
// 句号和选图存的文件名一样，两种题要各用一个目录，分两次拼
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const [dir, ...jobs] = process.argv.slice(2);
const CUT = [['开场', '开场 2'], ['手在动', '拖到一半'], ['判错', '判错'], ['错1秒', '错 1 秒'], ['判对', '答对'], ['对1秒', '对 1 秒'], ['站定', '读回复'], ['合上', '合上', '4']];
(async () => {
  const b = await chromium.launch(), m = await b.newPage({ viewport: { width: 1560, height: 1688 } });
  for (const [kind, look] of jobs.map((j) => j.split('='))) {
    const out = path.join(__dirname, '..', 'cmp-' + kind, 'gate'); fs.mkdirSync(out, { recursive: true });
    for (let i = 0; i < CUT.length; i++) {
      if (process.env.ONLY && !process.env.ONLY.split(',').includes(CUT[i][0])) continue;
      if (CUT[i][0] === '合上' && !fs.existsSync(path.join(dir, `${look}-default-合上-p.png`))) continue;   // 要先 SHUT=1 拍过
      const im = ['p', 'm'].map((s) => { const f = path.join(dir, `${look}${kind === 'choice' ? '' : '-default'}-${CUT[i][1]}-${s}.png`); return `<img src="data:image/png;base64,${fs.readFileSync(f).toString('base64')}">`; });
      await m.setContent(`<style>body{margin:0;display:flex;width:1560px}img{display:block;width:780px;height:1688px}</style>${im.join('')}`); await m.evaluate(() => Promise.all([...document.images].map((x) => x.decode())));
      const f = path.join(out, `${look}-${CUT[i][2] || i + 1}-${CUT[i][0]}.jpg`); let q = 94; do { await m.screenshot({ path: f, type: 'jpeg', quality: q }); q -= 4; } while (fs.statSync(f).size > 500 * 1000 && q > 30);
      console.log(path.relative(process.cwd(), f), Math.round(fs.statSync(f).size / 1000) + ' KB', 'Q' + (q + 4));
    }
    if (kind !== 'image') continue;
    // [哪一格, 左, 上]，130×93 的一块（页面像素）
    const ZOOM = [['拖到一半', 258, 665], ['读回复', 22, 150], ['读回复', 190, 118]], cell = ([k, x, y], s) => `<div style="background:url(data:image/png;base64,${fs.readFileSync(path.join(dir, `${look}-default-${k}-${s}.png`)).toString('base64')}) ${-x * 6}px ${-y * 6}px/2340px auto"></div>`;
    await m.setContent(`<style>body{margin:0;width:1560px;display:flex;flex-wrap:wrap}div{width:776px;height:558px;margin:0 4px 4px 0;image-rendering:pixelated}</style>${ZOOM.map((z) => cell(z, 'p') + cell(z, 'm')).join('')}`); await m.waitForTimeout(300);
    const f = path.join(out, `${look}-8-线放大.jpg`); let q = 94; do { await m.screenshot({ path: f, type: 'jpeg', quality: q }); q -= 4; } while (fs.statSync(f).size > 500 * 1000 && q > 30); console.log(path.relative(process.cwd(), f), Math.round(fs.statSync(f).size / 1000) + ' KB', 'Q' + (q + 4));
    if (!process.env.OLD) continue;
    const three = [[dir, 'p'], [process.env.OLD, 'm'], [dir, 'm']].map(([d, s]) => `<div style="width:516px;background:url(data:image/png;base64,${fs.readFileSync(path.join(d, `${look}-default-读回复-${s}.png`)).toString('base64')}) ${-196 * 6}px ${-104 * 6}px/2340px auto"></div>`);
    await m.setContent(`<style>body{margin:0;width:1560px;display:flex}div{height:480px;margin-right:4px;image-rendering:pixelated}</style>${three.join('')}`); await m.waitForTimeout(300);
    const j = path.join(out, `${look}-9-接头.jpg`); await m.screenshot({ path: j, type: 'jpeg', quality: 94, clip: { x: 0, y: 0, width: 1560, height: 480 } }); console.log(path.relative(process.cwd(), j), Math.round(fs.statSync(j).size / 1000) + ' KB');
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
