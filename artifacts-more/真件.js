'use strict';
/* 真的护照组件跑进浏览器：开了掷骰、从票夹再进来的那本，盖章那一页和路线卡那一页。node 真件.js 外观 输出目录 390x844。只换场景的 data，别的照 artifacts-all/kit.js */
const path = require('path'), fs = require('fs'), Module = require('module'), ALL = path.join(__dirname, '../artifacts-all'), load = Module._extensions['.js'];
Module._extensions['.js'] = (m, f) => (f === path.join(ALL, 'kit.js') ? m._compile(fs.readFileSync(f, 'utf8').replace("path.join(__dirname, 'demo.js')", JSON.stringify(path.join(__dirname, 'demo.js'))), f) : load(m, f));
const { start } = require(path.join(ALL, 'kit.js')), [, , look, out, wh = '390x844'] = process.argv, size = wh.split('x').map(Number); fs.mkdirSync(out, { recursive: true });
(async () => { const k = await start({ look, size, scene: '掷骰', scale: 1.5 });
  const until = async (f, what) => { for (let t = 0; t < 400; t += 1) { if (await f()) return; await k.adv(48, 16); } throw new Error(`等不到${what} ${JSON.stringify((await k.report()).errors).slice(0, 300)}`); };
  await until(() => k.page.evaluate(() => { const e = [...document.querySelectorAll('#phone *')].find((q) => /rp__scene/.test(q.className || '')); return !!e && !/is-off/.test(e.className); }), '第一格'); await k.adv(900, 16); await k.shot(`${out}/${look}-${size[0]}-盖章.png`);
  // 真的手指点在章上：拿起来，拨到背面，再点贴回去
  if (process.env.TAP) { await k.act({ tap: [size[0] * .68, size[1] * .634] }); await k.adv(1600, 16); await k.shot(`${out}/${look}-${size[0]}-章.png`); await k.act({ drag: [size[0] * .3, size[1] * .4, size[0] * .8, size[1] * .4], ms: 420 }); await k.adv(1600, 16); await k.shot(`${out}/${look}-${size[0]}-章背.png`); await k.act({ tap: [size[0] * .5, size[1] * .4] }); await k.adv(900, 16); await k.shot(`${out}/${look}-${size[0]}-放回.png`); const r = await k.report(); console.log(look, wh, r.errors.concat(k.errors).join('\n').slice(0, 300) || '没有报错'); await k.close(); return; }
  const x = size[0] * .6, c = size[1] * .5; const card = () => k.page.evaluate(() => [...document.querySelectorAll('#phone .rp__act')].some((e) => e.textContent.includes('保存图片')));
  for (let i = 0; i < 6 && !(await card()); i += 1) { await k.act({ drag: [x, c + 100, x, c - 130], ms: 160 }); await k.adv(1100, 32); } if (!(await card())) throw new Error('没翻到路线卡'); await k.adv(300, 32); await k.shot(`${out}/${look}-${size[0]}-路线卡.png`);
  await k.close(); console.log(look, wh, '好'); })().catch((e) => { console.error(look, wh, e.message); process.exit(1); });
