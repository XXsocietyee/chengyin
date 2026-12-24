'use strict';
// 真的 run-stage 从结局点「收下纪念」：0.1 秒以后屏上是什么。node tap.js cyber hot|cold 出图目录。cold：字刚停就点，还没备好
const { start } = require('./kit.js'), [, , look, how, out] = process.argv;
(async () => {
  const k = await start({ look, scene: '全', scale: 1 }), on = (q) => k.page.evaluate((c) => [...document.querySelectorAll('#phone *')].some((e) => typeof e.className === 'string' && c.every((x) => e.className.split(/\s+/).includes(x))), q), hot = () => k.page.evaluate(() => performance.now());
  await k.step(0); if (how === 'hot') await k.adv(9000); else { let i = 0; while (!(await on(['rp'])) && i++ < 200) await k.adv(50); }
  await k.act({ tap: '.se__take' }); const down = await on(['se__take', 'is-down']); await k.act({ call: ['tell', 'passport'] }); await k.adv(96, 16); // 故事页的 play-order.js 接着说的那句
  console.log(look, how, '按钮变样', down, '；0.1 秒：第一格露了', await on(['rp__scene']) && !(await on(['rp__scene', 'is-off'])), '合着的那本在', await on(['rp__shut', 'is-in']), '结局还在', await on(['se__take']));
  if (out) { await k.adv(how === 'hot' ? 700 : 400, 16); await k.shot(`${out}/tap-${look}-${how}.png`); } await k.close(); process.exit();
})().catch((e) => { console.error(look, how, e.message); process.exit(1); });
