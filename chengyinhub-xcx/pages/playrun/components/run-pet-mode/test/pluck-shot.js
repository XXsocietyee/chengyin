/* 摸一件的截图：真组件放进无头浏览器，场景用 demo.js 的「摸_*」。
   node test/pluck-shot.js <输出目录> [外观,外观] [场景,场景]   PETS=<宠物切图目录，里面是 douya/idle.webp> SIZE=390x844 PET=douya REDUCED=1 LEGS=arrive（到站）FONT=1.3 */
const fs = require('fs'), path = require('path'), X = path.resolve(__dirname, '../../../../..'), ROOT = path.dirname(X);
const { buildPage } = require(path.join(X, 'scripts/dice-shot/page.js')), { SITE, launch, openPage } = require(path.join(X, 'scripts/dice-shot/browser.js')), demo = require('../demo.js').make(undefined);
const [out, looks, only] = process.argv.slice(2), [w, h] = (process.env.SIZE || '390x844').split('x').map(Number), PETS = process.env.PETS || '';
const send = (r, f, type) => (fs.existsSync(f) ? r.fulfill({ contentType: type || 'image/webp', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(f) }) : r.abort());
(async () => {
  fs.mkdirSync(out, { recursive: true }); const html = buildPage(path.resolve(__dirname, '..'), true).html.replace(/make\(\{ base: '' \}\)/g, 'make(undefined)').replace(/f && \+f\.fontSizeSetting \|\| 16/, String(16 * (process.env.FONT || 1))), b = await launch(), jobs = []; let bad = 0;
  (looks || 'stardust,paper,survival,cyber').split(',').forEach(look => Object.keys(demo).filter(k => /^摸_/.test(k) && (!only || only.split(',').includes(k.slice(2)))).forEach(k => jobs.push([look, k])));
  const one = async () => { for (let j = jobs.shift(); j; j = jobs.shift()) {
    const [look, k] = j, q = demo[k], { page, errors, close } = await openPage(b, { w, h, scale: 2, mounts: { '/page.html': html, '/fs': '/' } });
    await page.route(/finale-scene\/v1\//, r => r.abort()); await page.route(/\/pets5-[12]\//, r => { const [pet, f] = new URL(r.request().url()).pathname.split('/').slice(-2); return PETS && /5-1/.test(r.request().url()) ? send(r, path.join(PETS, pet, f.split('@')[0] + '.webp')) : r.abort(); });
    await page.route(/\/ground-1\//, r => send(r, path.join(ROOT, 'tools/run-assets/pet-props', new URL(r.request().url()).pathname.split('/').slice(-2).join('/')))); await page.route(/xfer-20261207\/items\//, r => send(r, path.join(ROOT, 'assets/xfer-20261207/items', path.basename(new URL(r.request().url()).pathname)), 'image/png'));
    let t = 0; const to = async ms => { t += ms; await page.evaluate(v => window.SHOT.run ? window.SHOT.run(v) : window.SHOT.to(v), ms); await page.waitForTimeout(60); }, step = s => page.evaluate(v => window.SHOT.live.step(v), s), snap = async n => { await page.evaluate(() => window.SHOT.run(0)); await page.locator('#phone').screenshot({ path: path.join(out, [k.slice(2) + (n ? '-' + n : ''), look].join('.') + '.png') }); };
    try {
      await page.goto(SITE + '/page.html'); await page.evaluate(o => window.SHOT.open(o), { scene: k, look, pal: 'default', pet: process.env.PET || 'douya', reduced: !!process.env.REDUCED, force: ['pet', 'reduced'], w, h });
      if (process.env.LEGS) await step({ props: { data: Object.assign({}, q.props.data, { leg: Object.assign({}, q.props.data.leg, { m: 0, arrived: true, got: true }) }) } });
      await to(1500); await page.waitForTimeout(500); await to(4500); if (!q.touch) await snap(''); else {
        await step({ tap: '.rm__luck .rm__ck' }); await to(200); if (k === '摸_体力') await snap('星飞'); await to(900); if (k === '摸_体力') await snap('刨着');
        if (q.miss) { await step({ props: { data: Object.assign({}, q.props.data, { touchFail: 1 }) } }); await to(460); await snap('回去'); await to(900); await snap(''); } else {
          await step({ props: { run: q.reply } }); await to(460); if (k === '摸_体力') await snap('弹出'); await to(1000); await page.waitForTimeout(300); await to(100); await snap(''); if (k === '摸_体力') { await step({ tap: '.rm__held' }); await to(300); await snap('收下'); await to(1700); await snap('收起'); } }
      }
    } catch (e) { bad = 1; console.log(k, look, e.message.slice(0, 400)); }
    if (errors.length) { bad = 1; console.log(k, look, [...new Set(errors)].slice(0, 3).join('\n').slice(0, 600)); } await close();
  } };
  await Promise.all([one(), one()]); await b.close(); if (bad) process.exitCode = 1;
})();
