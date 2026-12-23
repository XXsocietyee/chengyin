#!/usr/bin/env node
'use strict';
// 组件单独截图。用法见同目录 README.md。
const fs = require('node:fs');
const path = require('node:path');
const { buildPage } = require('./page.js');
const { SITE, launch, openPage, safeName } = require('./browser.js');
const { LOOKS, PALS } = require('../../pages/playrun/core/look.js');

function args(argv, extra = {}) {
  const o = { looks: LOOKS, pals: ['default'], pet: 'peng', out: 'dice-shot-out', w: 390, h: 844, force: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const k = argv[i];
    const next = () => { i += 1; if (argv[i] === undefined) throw new Error(`${k} 后面要给值`); return argv[i]; };
    if (k === '--look') o.looks = next() === 'all' ? LOOKS : argv[i].split(',');
    else if (k === '--pal') o.pals = next() === 'all' ? PALS : argv[i].split(',');
    else if (k === '--scene') o.scenes = next().split(',');
    else if (k === '--at') o.at = next().split(',').map(Number);
    else if (k === '--pet') { o.pet = next(); o.force.push('pet'); } else if (k === '--size') [o.w, o.h] = next().split('x').map(Number);
    else if (k === '--out') o.out = next();
    else if (k === '--reduced') { o.reduced = true; o.force.push('reduced'); } else if (k === '--html') o.html = next();
    else if (k === '--events') o.events = true;
    else if (k === '--loose') o.loose = true;
    else if (extra[k]) extra[k](o, next);
    else if (k.startsWith('--')) throw new Error(`不认识的参数 ${k}`);
    else o.dir = path.resolve(k);
  }
  o.looks.forEach((x) => { if (!LOOKS.includes(x)) throw new Error(`没有主题 ${x}，有：${LOOKS.join(' ')}`); });
  o.pals.forEach((x) => { if (!PALS.includes(x)) throw new Error(`没有配色 ${x}，有：${PALS.join(' ')}`); });
  if (!o.dir) throw new Error('要给一个组件目录，例如 pages/playrun/components/run-die');
  if (!fs.existsSync(path.join(o.dir, 'demo.js'))) throw new Error(`${o.dir} 里没有 demo.js`);
  return o;
}

// 返回 { shots:[{file,scene,shot,look,pal,...}], errors, notes, logs }
async function shoot(browser, o) {
  const { html, notes, problems } = buildPage(o.dir, o.loose);
  fs.mkdirSync(o.out, { recursive: true });
  const { page, errors, lost, close } = await openPage(browser, { w: o.w, h: o.h, mounts: { '/page.html': html, '/fs': '/' } });
  const shots = [];
  const bad = [...problems];
  const logs = [];
  const warns = new Set(notes);
  await page.goto(`${SITE}/page.html`);
  if (errors.length) { await close(); return { shots, errors: [...new Set(errors)], notes, logs, info: {} }; }
  const scenes = o.scenes || (await page.evaluate(() => window.SHOT.scenes));
  const infos = {};
  for (const scene of scenes) {
    const info = infos[scene] = await page.evaluate((s) => window.SHOT.info(s), scene);
    for (const look of o.looks) {
      for (const pal of o.pals) {
        const where = `${scene} · ${look} · ${pal}`;
        const from = errors.length;
        const snap = async (name) => {
          const file = path.resolve(o.out, `${safeName(scene)}-${look}-${pal}-${safeName(name)}.png`);
          await page.locator('#phone').screenshot({ path: file });
          shots.push({ file, scene, shot: String(name), look, pal, pet: o.pet, reduced: !!o.reduced, w: o.w, h: o.h });
        };
        let doing = '打开';
        try {
          await page.evaluate((q) => window.SHOT.open(q), { scene, look, pal, pet: o.pet, reduced: o.reduced, force: o.force, w: o.w, h: o.h });
          for (let i = 0; i < info.steps.length; i += 1) {
            const s = info.steps[i];
            doing = `第 ${i + 1} 步 ${s.shot ? `截图 ${s.shot}` : s.say}`;
            if (s.shot) { await page.evaluate(() => window.SHOT.run(0)); await snap(s.shot); } else await page.evaluate((k) => window.SHOT.step(k), i);
          }
          for (const ms of o.at || info.at) {
            doing = `${ms} 毫秒`;
            await page.evaluate((t) => window.SHOT.to(t), ms);
            await snap(ms);
          }
        } catch (e) {
          bad.push(`${where} ${doing}：${e.message.replace(/^page\.evaluate: (Error: )?/, '').split('\n    at')[0]}`);
        }
        await page.evaluate(() => new Promise((r) => { setTimeout(r, 0); }));
        const rep = await page.evaluate(() => window.SHOT.report());
        rep.warn.forEach((x) => warns.add(x));
        new Set([...rep.errors, ...errors.slice(from)].map((x) => x.replace(/^Error: /, '').split('\n')[0])).forEach((x) => { if (!bad.some((b) => b.startsWith(where) && b.endsWith(x))) bad.push(`${where}：${x}`); });
        logs.push({ scene, look, pal, events: rep.events, calls: rep.calls });
      }
    }
  }
  lost.forEach((u) => warns.add(`没取到 ${u.slice(0, 160)}`));
  await close();
  const book = path.join(o.out, 'shots.json');
  const old = fs.existsSync(book) ? JSON.parse(fs.readFileSync(book, 'utf8')) : [];
  const now = shots.map((s) => ({ ...s, file: path.basename(s.file) }));
  fs.writeFileSync(book, `${JSON.stringify([...old.filter((x) => !now.some((y) => y.file === x.file)), ...now], null, 1)}\n`);
  return { shots, errors: bad, notes: [...warns], logs, info: infos };
}

function tell({ errors, notes }) {
  if (notes.length) console.log(`留意 ${notes.length} 条：\n${notes.map((x) => `  ${x}`).join('\n')}`);
  if (errors.length) { console.error(`报错 ${errors.length} 条：\n${errors.map((x) => `  ${x}`).join('\n')}`); process.exitCode = 1; }
}

async function main() {
  const o = args(process.argv.slice(2));
  if (o.html) {
    fs.writeFileSync(o.html, buildPage(o.dir).html);
    console.log(`网页写到 ${o.html}；在控制台跑 SHOT.open({scene:'…',look:'paper',pal:'default'}) 再 SHOT.to(600)`);
    return;
  }
  const browser = await launch();
  try {
    const r = await shoot(browser, o);
    console.log(`截图 ${r.shots.length} 张，在 ${o.out}`);
    if (o.events) r.logs.forEach((l) => console.log(`${l.scene} · ${l.look} · ${l.pal}\n${l.events.map((e) => `  ${e.t} ${e.name} ${JSON.stringify(e.detail)}`).concat(l.calls.map((c) => `  ${c.t} wx.${c.name}`)).join('\n')}`));
    tell(r);
  } finally {
    await browser.close();
  }
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
}

module.exports = { args, shoot, tell };
