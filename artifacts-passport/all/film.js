'use strict';
// 录像：从结局讲完一直到停在票夹，每秒 25 格。WEB=… node film.js stardust 帧目录
const { start } = require('./kit.js'), fs = require('fs'), [, , look, dir] = process.argv;
(async () => {
  const k = await start({ look, scale: 1 }); let n = 0; fs.mkdirSync(dir, { recursive: true });
  const roll = async (ms) => { for (let t = 0; t < ms; t += 40) { await k.adv(40, 40); await k.page.locator('#phone').screenshot({ path: `${dir}/${String(n++).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 88 }); } };
  const has = (q) => k.page.evaluate((s) => !!document.querySelector(s), q);
  await k.step(0); await k.adv(5400); await roll(1600); await k.act({ tap: '.se__go' }); await k.act({ call: ['tell', 'passport'] });
  while (!(await has('#phone .rp__scene')) || await has('#phone .rp__scene.is-off')) await k.adv(40, 40); // 准备那一段不录，长短要看手机
  await roll(6500); await k.act({ tap: '.rp__btn' }); await roll(6100); await k.act({ tap: '.rp__btn' }); await roll(4800); console.log(n, '格', JSON.stringify((await k.report()).errors)); await k.close();
})();
