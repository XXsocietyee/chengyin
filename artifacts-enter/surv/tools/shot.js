/* node shot.js <输出> '{"at":[0,300],"pal":"red","size":[390,844],"site":"网页 proto/run/site 的地址"}'  小程序那一边逐格截图 */
const fs = require('fs'), {chromium} = require(process.env.PW || 'playwright'), {html, online} = require('./page.js');
(async () => {
  const [,, dir, js] = process.argv, o = JSON.parse(js || '{}'), [W, H] = o.size || [390, 844], site = o.site || 'http://127.0.0.1:8811'; fs.mkdirSync(dir, {recursive: true});
  const b = await chromium.launch({args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']}), p = await b.newPage({viewport: {width: W, height: H}, deviceScaleFactor: o.dpr || 1.5}), err = []; p.on('pageerror', e => err.push(e.message)); p.on('console', m => m.type() === 'error' && err.push(m.text()));
  await p.route('**/__enter', r => r.fulfill({contentType: 'text/html;charset=utf-8', body: html()})); await p.goto(site + '/__enter');
  const info = await p.evaluate(a => open2(a), {W, H, D: o.dpr || 1.5, pal: o.pal, lite: o.lite, baked: o.baked, set: o.raw ? null : online(), covers: o.covers || ['assets/dream/cover.jpg', 'assets/dream/any/poster.jpg', 'assets/dream/any/shop.jpg'], idle: 'pet/idle.webp'}); console.log(JSON.stringify(info));
  for (const t of o.at || [0, 300, 800, 1300, 1600, 1900, 2200, 2640, 3000, 3600, 4420, 4900]) { await p.evaluate(t => show(t), t); await p.screenshot({path: `${dir}/${String(t).padStart(5, '0')}.png`}); }
  if (o.eval) console.log(JSON.stringify(await p.evaluate(o.eval)));
  await b.close(); if (err.length) { console.log('报错\n' + [...new Set(err)].join('\n').slice(0, 3000)); process.exit(1); }
})().catch(e => { console.error(e.message.slice(0, 3000)); process.exit(1); });
