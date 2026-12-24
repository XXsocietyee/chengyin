'use strict';
// 点「分享」存下来的那张。node share.js stardust 390x844 [normal|flat|noscene]
const { start } = require('./kit.js'), fs = require('fs'), path = require('path');
const [, , look, wh = '390x844', how = 'normal'] = process.argv, size = wh.split('x').map(Number);
(async () => {
  const k = await start({ look, size, scene: '再进', scale: 1, patch: (s) => (how === 'flat' ? s.replace("getContext('webgl', { alpha: false", "getContext('nope', { alpha: false") : how === 'noscene' ? s.replace("preserveDrawingBuffer: true });", "preserveDrawingBuffer: true }) && null;") : s).replace(/pixelRatio: [\d.]+/g, 'pixelRatio: 3') });
  await k.step(0);
  const has = (re) => k.page.evaluate((q) => [...document.querySelectorAll('#phone *')].some((e) => typeof e.className === 'string' && new RegExp(q).test(e.className) && !/is-off/.test(e.className)), re);
  for (let t = 0; t < 9000 && !(await has('rp__scene|rp__page')); t += 100) await k.adv(100);
  await k.adv(300); const t0 = Date.now(); await k.act({ tap: '.rp__act' });
  let ev = null; for (let t = 0; t < 12000 && !ev; t += 100) { await k.adv(100); ev = (await k.report()).events.find((e) => e.name === 'page' && /^share/.test(e.detail.type)); }
  const p = ev && ev.detail.payload.path; if (!p) throw new Error('没出图 ' + JSON.stringify(ev) + JSON.stringify((await k.report()).errors));
  const b = await k.page.evaluate(async (u) => { const r = await fetch(u), a = new Uint8Array(await r.arrayBuffer()); let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s); }, p);
  const f = path.join(process.env.OUT || __dirname, `分享图-${look}-${wh}${how === 'normal' ? '' : `-${how}`}.jpg`); fs.writeFileSync(f, Buffer.from(b, 'base64')); console.log(path.basename(f), Buffer.from(b, 'base64').length, '用时', Date.now() - t0, 'errors', JSON.stringify((await k.report()).errors.concat(k.errors)).slice(0, 300)); await k.close();
})().catch((e) => { console.error(look, wh, how, e.message.slice(0, 600)); process.exit(1); });
