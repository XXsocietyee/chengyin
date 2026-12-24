'use strict';
// 再进来看到的那一屏。node seen.js stardust 390x844 [再进|没到] [normal|reduced|flat]
const { start } = require('./kit.js'), fs = require('fs'), path = require('path');
const [, , look, wh = '390x844', scene = '再进', how = 'normal'] = process.argv, size = wh.split('x').map(Number);
(async () => {
  const k = await start({ look, size, scene, scale: 2, reduced: how === 'reduced', patch: (s) => (how === 'flat' ? s.replace("getContext('webgl', { alpha: false", "getContext('nope', { alpha: false") : s) }), out = process.env.OUT || __dirname;
  await k.step(0); await k.adv(300); if (process.env.EARLY) fs.writeFileSync(path.join(out, `${look}-${wh}-early.jpg`), await k.page.locator('#phone').screenshot({ type: 'jpeg', quality: 85 }));
  const ready = () => k.page.evaluate(() => [...document.querySelectorAll('#phone *')].some((e) => typeof e.className === 'string' && /rp__scene|rp__page/.test(e.className) && !/is-off/.test(e.className)));
  for (let t = 0; t < 9000 && scene === '再进' && !(await ready()); t += 100) await k.adv(100);
  await k.adv(1200); fs.writeFileSync(path.join(out, `${look}-${wh}-${scene}${how === 'normal' ? '' : `-${how}`}.jpg`), await k.page.locator('#phone').screenshot({ type: 'jpeg', quality: 88 }));
  const r = await k.report(); console.log(look, wh, scene, how, 'lost', [...k.lost].slice(0, 4).join(' '), 'errors', JSON.stringify(r.errors.concat(k.errors)).slice(0, 300)); await k.close();
})().catch((e) => { console.error(look, wh, e.message); process.exit(1); });
