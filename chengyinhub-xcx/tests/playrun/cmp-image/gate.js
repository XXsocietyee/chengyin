#!/usr/bin/env node
'use strict';
// 原尺寸单格：左网页右小程序，各 780×1688（390×844 的两倍），一个时刻一张，不超过 500 KB。
// 先让三个 cmp 把每一格存下来，再拼：
//   GATE=1 node tests/playrun/cmp-dot/cmp.js stardust --long --raw 目录 --out 目录
//   GATE=1 RAW=目录 node tests/playrun/cmp-choice/cmp.js paper --long --out 目录
//   GATE=1 RAW=目录 node tests/playrun/cmp-image/six.js image paper --long --out 目录
//   node tests/playrun/cmp-image/gate.js 目录 dot=stardust choice=paper image=paper
// 只换一格：ONLY=站定，前一步配 STAND=1（选图）
// 句号和选图存的文件名一样，两种题要各用一个目录，分两次拼
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const [dir, ...jobs] = process.argv.slice(2);
const CUT = [['开场', '开场 2'], ['手在动', '拖到一半'], ['判错', '判错'], ['错1秒', '错 1 秒'], ['判对', '答对'], ['对1秒', '对 1 秒'], ['站定', '读回复']];
(async () => {
  const b = await chromium.launch(), m = await b.newPage({ viewport: { width: 1560, height: 1688 } });
  for (const [kind, look] of jobs.map((j) => j.split('='))) {
    const out = path.join(__dirname, '..', 'cmp-' + kind, 'gate'); fs.mkdirSync(out, { recursive: true });
    for (let i = 0; i < CUT.length; i++) {
      if (process.env.ONLY && process.env.ONLY !== CUT[i][0]) continue;
      const im = ['p', 'm'].map((s) => { const f = path.join(dir, `${look}${kind === 'choice' ? '' : '-default'}-${CUT[i][1]}-${s}.png`); return `<img src="data:image/png;base64,${fs.readFileSync(f).toString('base64')}">`; });
      await m.setContent(`<style>body{margin:0;display:flex;width:1560px}img{display:block;width:780px;height:1688px}</style>${im.join('')}`); await m.evaluate(() => Promise.all([...document.images].map((x) => x.decode())));
      const f = path.join(out, `${look}-${i + 1}-${CUT[i][0]}.jpg`); let q = 94; do { await m.screenshot({ path: f, type: 'jpeg', quality: q }); q -= 4; } while (fs.statSync(f).size > 500 * 1000 && q > 30);
      console.log(path.relative(process.cwd(), f), Math.round(fs.statSync(f).size / 1000) + ' KB', 'Q' + (q + 4));
    }
  }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
