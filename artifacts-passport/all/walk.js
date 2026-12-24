'use strict';
// 从结局讲完走到票升上来，十二格拼一张。WEB=网页的 proto/run/site node walk.js stardust 390x844 [全|没照片|三站] [输出目录]
const { start } = require('./kit.js'), fs = require('fs'), path = require('path');
const [, , look, wh = '390x844', scene = '全', out = __dirname] = process.argv, size = wh.split('x').map(Number);
(async () => {
  const k = await start({ look, size, scene, scale: 1 }), { page } = k, shots = [], snap = async (name) => { const b = await k.shot(); if (process.env.RAW) fs.writeFileSync(path.join(process.env.RAW, `${look}-${wh}-${shots.length}.png`), b); shots.push([name, b.toString('base64')]); };
  const on = (s) => page.evaluate((q) => [...document.querySelectorAll('#phone *')].some((e) => typeof e.className === 'string' && q.every((c) => e.className.split(/\s+/).some((x) => x === c))), s);
  const until = async (fn, what, ms = 9000) => { for (let t = 0; t < ms; t += 50) { if (await fn()) return; await k.adv(50); } throw new Error(`等不到${what}`); };
  const ready = async () => await on(['rp__scene']) && !(await on(['rp__scene', 'is-off'])), btn = () => on(['rp__btn', 'is-on']);
  await k.step(0); await k.adv(1500); await snap('结局讲完'); await k.adv(6000); /* 底下在备护照，备好了再点才走全的那条 */ await k.act({ tap: '.se__go' }); if (!(await k.report()).events.some((e) => e.detail.type === 'tale-done')) throw new Error('收下以后没说结局讲完'); await k.act({ call: ['tell', 'passport'] }); await until(ready, '第一格'); // 故事页的 play-order.js 轮到护照时说的
  let t = 0; const to = async (ms, name) => { await k.adv(ms - t); t = ms; await snap(name); };
  await to(700, '飞进来'); await to(1950, '掀开'); await to(3000, '连翻'); await to(4500, '照片落上去'); await until(btn, '盖章'); await k.adv(400); await snap('等盖章');
  await k.act({ tap: '.rp__btn' }); t = 0; await to(650, '盖章'); await to(1700 + 900, '再翻三张'); await until(btn, '回到票夹'); await k.adv(400); await snap('清点，等回票夹');
  await k.act({ tap: '.rp__btn' }); t = 0; await to(750, '合上'); await to(2400, '票升上来'); await to(4600, '停在票夹');
  const r = await k.report(), done = r.events.filter((e) => e.name === 'page').map((e) => e.detail.type);
  const g = await page.evaluate(async ({ shots: S, w, h }) => { const c = document.createElement('canvas'), n = 6, s = Math.min(1, 300 / w), W = Math.round(w * s), H = Math.round(h * s); c.width = (W + 6) * n - 6; c.height = (H + 24) * 2; const x = c.getContext('2d'); x.fillStyle = '#222'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#fff'; x.font = '13px sans-serif'; for (const [i, [name, b]] of S.entries()) { const im = new Image(); im.src = `data:image/png;base64,${b}`; await im.decode(); const X = (i % n) * (W + 6), Y = Math.floor(i / n) * (H + 24); x.drawImage(im, X, Y + 20, W, H); x.fillText(name, X + 4, Y + 14); } return c.toDataURL('image/jpeg', .86).split(',')[1]; }, { shots, w: size[0], h: size[1] });
  fs.writeFileSync(path.join(out, `${look}-${wh}${scene === '全' ? '' : `-${scene}`}.jpg`), Buffer.from(g, 'base64')); fs.writeFileSync(path.join(out, `${look}-${wh}-last.png`), Buffer.from(shots[11][1], 'base64'));
  console.log(look, wh, scene, shots.length, '格；总控说了', done.join(' '), '；报错', JSON.stringify(r.errors.concat(k.errors)).slice(0, 400), '缺', [...k.lost].slice(0, 3).join(' ')); await k.close();
})().catch((e) => { console.error(look, wh, e.message); process.exit(1); });
