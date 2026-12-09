// 原型对齐 2(dev-only,不进包):连上 DevTools(端口 9471),把 _shot_parity 的主题 fixture 喂进游玩页,执行步骤并截图。
//   NODE_PATH=chengyinhub-xcx/node_modules node scripts/_mp2.js <theme> <outDir> '<steps json>'
//   steps: [["wait",ms],["eval","js expr on page p"],["shot","name"],["seekShots",fromMs,toMs,stepMs,"prefix"]]
'use strict';
const path = require('path');
const fs = require('fs');
const { launch } = require('/private/tmp/claude-501/me/wx/lib.js');
const { convert } = require('./_shot_parity.js');
const PORT = Number(process.env.WX_AUTO_PORT || 9471);
(async () => {
  const [theme, out, stepsJson] = process.argv.slice(2);
  fs.mkdirSync(out, { recursive: true });
  const mp = await launch(path.resolve(__dirname, '..'), PORT);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const steps = JSON.parse(stepsJson || '[]');
  if (theme && theme !== '-') {
    const d = convert(theme);
    d.mapBase = process.env.MAP_BASE || 'http://127.0.0.1:8793/maps/';
    d.cityBase = process.env.CITY_BASE || 'http://127.0.0.1:8793/city/';
    for (let k = 0; k < 4; k++) {
      await mp.reLaunch('/pages/play/index?preview=1'); await wait(2500);
      if (await mp.evaluate(() => { const p = getCurrentPages().slice(-1)[0]; return !!(p && p.applyPreviewData); })) break;
    }
    await mp.evaluate((dd) => { getCurrentPages().slice(-1)[0].applyPreviewData(dd); }, d);
    await wait(2000);
  }
  for (const s of steps) {
    if (s[0] === 'wait') await wait(s[1]);
    else if (s[0] === 'eval') console.log('eval →', JSON.stringify(await mp.evaluate(new Function('const p = getCurrentPages().slice(-1)[0]; return (' + s[1] + ');'))));
    else if (s[0] === 'boxes') {
      const r = await mp.evaluate((sels) => new Promise((res) => { const q = wx.createSelectorQuery(); sels.forEach((x) => q.selectAll(x).boundingClientRect()); q.exec((a) => res(a.map((list, i) => sels[i] + ' ' + JSON.stringify((list || []).map((b) => [Math.round(b.left * 10) / 10, Math.round(b.top * 10) / 10, Math.round(b.width * 10) / 10, Math.round(b.height * 10) / 10]))))); }), s[1]);
      console.log(r.join('\n'));
    }
    else if (s[0] === 'shot') await mp.screenshot({ path: path.join(out, s[1] + '.png') });
    else if (s[0] === 'seekShots') {
      for (let t = s[1]; t <= s[2]; t += s[3]) {
        await mp.evaluate(new Function('t', 'const p = getCurrentPages().slice(-1)[0]; p.flySeek(t);'), t);
        await wait(s[5] || 350);
        await mp.screenshot({ path: path.join(out, s[4] + String(t).padStart(5, '0') + '.png') });
      }
    }
  }
  await mp.disconnect();
  process.exit(0);
})().catch((e) => { console.error('FAIL', e && e.stack || e); process.exit(1); });
