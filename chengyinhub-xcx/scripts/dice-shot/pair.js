#!/usr/bin/env node
'use strict';
// 左边原型网页，右边小程序组件，同一个状态、同一个主题并排。用法见 README.md。
const fs = require('node:fs');
const path = require('node:path');
const { args, shoot, tell } = require('./shot.js');
const { compose, nameOf } = require('./sheet.js');
const { SITE, launch, openPage, safeName } = require('./browser.js');

function siteOf(dir) {
  const hit = ['', 'site', 'run/site', 'proto/run/site'].map((p) => path.resolve(dir, p)).find((d) => fs.existsSync(path.join(d, 'index.html')));
  if (!hit) throw new Error(`${dir} 里找不到原型网页（index.html）`);
  return hit;
}

// 把原型跳到 how 说的那一步，走 how.wait 毫秒，截下手机那一块
async function shootWeb(browser, site, how, look, pal, file, size) {
  const { page, errors, close } = await openPage(browser, { w: 1440, h: Math.max(1000, size.h + 120), mounts: { '/': site } });
  try {
    await page.addInitScript(`${fs.readFileSync(path.join(__dirname, 'vtime.js'), 'utf8')};window.__vt=makeVTime(true);`);
    await page.goto(`${SITE}/index.html`);
    await page.waitForFunction(() => window.RP && document.fonts.status === 'loaded', null, { polling: 50, timeout: 20000 });
    // 原型一格要画好几块立体画布，云端没显卡很慢：前面大步走，最后半秒小步走
    const walk = (ms) => page.evaluate(async (n) => { if (n > 600) await window.__vt.adv(n - 500, 80); await window.__vt.adv(Math.min(n, n > 600 ? 500 : n), 32); }, ms);
    // 原型分支只留了一条样例路线，右边审阅栏却按五条画，会报错断在半路：补齐空位再跳
    await page.evaluate(() => { if (typeof GAMES !== 'undefined') while (GAMES.length < 5) GAMES.push(GAMES[0]); });
    await walk(64);
    errors.length = 0;
    await page.evaluate(([l, p]) => window.RP.set(0, l, p), [look, pal]);
    if (!(await page.locator(how.el || '#ph').count())) throw new Error(`原型里没有 ${how.el || '#ph'}`);
    if (how.go) await page.evaluate((a) => window.RP.go(...a), how.go);
    else if (how.q) await page.evaluate((a) => window.RP.q(...a), [].concat(how.q));
    if (how.force !== undefined || how.cast) {
      const st = async () => page.evaluate(() => { const D = typeof DICE === 'undefined' ? null : DICE; return D && D.cur && D.cur.st; });
      if (how.force !== undefined) await page.evaluate((n) => { DICE.force = n; }, how.force);
      if (how.cast) {
        let n = 0;
        while ((await st()) !== 'wait') { n += 1; if (n > 40) throw new Error(`原型一直没到能掷的时候（现在是 ${await st()}）`); await walk(250); }
        await page.evaluate(() => { DICE.cur.cast(); });
      }
    }
    const box = async () => { return page.locator(how.el || '#ph').boundingBox(); };
    const at = async (p) => { if (Array.isArray(p)) { const b = await box(); return [b.x + p[0], b.y + p[1]]; } const b = await page.locator(`#ph ${p}`).first().boundingBox({ timeout: 2000 }); if (!b) throw new Error(`原型画面上没有 ${p}`); return [b.x + b.width / 2, b.y + b.height / 2]; };
    for (const s of how.steps || []) {
      if (s.wait !== undefined) await walk(s.wait);
      else if (s.tap) { await page.mouse.click(...(await at(s.tap))); await walk(16); } else if (s.drag) {
        const [a, b] = s.drag.length === 4 ? [s.drag.slice(0, 2), s.drag.slice(2)] : s.drag;
        const [x, y] = await at(a);
        const [x2, y2] = await at(b);
        await page.mouse.move(x, y); await page.mouse.down();
        for (let i = 1; i <= 10; i += 1) { await page.mouse.move(x + (x2 - x) * i / 10, y + (y2 - y) * i / 10); await walk((s.ms || 300) / 10); }
        await page.mouse.up(); await walk(16);
      } else throw new Error(`proto.steps 只认 wait / tap / drag：${JSON.stringify(s)}`);
    }
    if (how.wait) await walk(how.wait);
    await page.evaluate(async (sel) => { await Promise.race([Promise.all([...document.querySelectorAll(`${sel} img`)].map((i) => i.decode().catch(() => {}))), window.__vt.paint().then(() => window.__vt.paint())]); await window.__vt.paint(); }, how.el || '#ph');
    await page.locator(how.el || '#ph').screenshot({ path: file });
    if (errors.length) throw new Error(`原型网页报错：${errors[0]}`);
  } finally {
    await close();
  }
  return file;
}

async function pair(browser, o) {
  const site = siteOf(o.proto || '');
  const how = { ...o.how };
  // 一次只比一张：每个场景取它最后一张截图
  const r = await shoot(browser, o);
  const grid = { cols: [], rows: [] };
  const looks = o.looks.flatMap((look) => o.pals.map((pal) => ({ look, pal })));
  const errors = [...r.errors];
  const scenes = [...new Set(r.shots.map((s) => s.scene))];
  grid.cols = looks.flatMap(({ look, pal }) => { const n = nameOf(look) + (o.pals.length > 1 ? ` ${nameOf(pal)}` : ''); return [`网页 · ${n}`, `小程序 · ${n}`]; });
  const jobs = [];
  for (const scene of scenes) {
    const plan = { ...r.info[scene].proto, ...how };
    if (!plan.go && !plan.q) { errors.push(`${scene}：没说对应原型的哪一步，场景里写 proto: { go: ['start', '18'] }，或者加 --go / --q`); continue; }
    const row = { label: scene, cells: [] };
    grid.rows.push(row);
    looks.forEach(({ look, pal }, i) => {
      const mine = r.shots.filter((s) => s.scene === scene && s.look === look && s.pal === pal).pop();
      row.cells[i * 2 + 1] = mine ? mine.file : null;
      row.cells[i * 2] = null;
      jobs.push(async () => {
        try { row.cells[i * 2] = await shootWeb(browser, site, plan, look, pal, path.resolve(o.out, `web-${safeName(scene)}-${look}-${pal}.png`), o); } catch (e) { errors.push(`${scene} · ${look} 网页：${e.message.split('\n')[0]}`); }
      });
    });
  }
  await Promise.all(Array.from({ length: 4 }, async () => { while (jobs.length) await jobs.shift()(); }));
  let file = null;
  if (grid.rows.length) file = await compose(browser, grid, path.join(o.out, 'pair.png'), o.width || 260);
  return { file, errors, notes: r.notes };
}

const EXTRA = {
  '--proto': (o, next) => { o.proto = next(); },
  '--go': (o, next) => { o.how.go = next().split(','); delete o.how.q; },
  '--q': (o, next) => { o.how.q = next().split(','); },
  '--force': (o, next) => { o.how.force = Number(next()); },
  '--cast': (o) => { o.how.cast = true; },
  '--wait': (o, next) => { o.how.wait = Number(next()); },
  '--width': (o, next) => { o.width = Number(next()); },
};

async function main() {
  const how = {};
  const o = args(process.argv.slice(2), Object.fromEntries(Object.entries(EXTRA).map(([k, f]) => [k, (t, next) => { t.how = how; f(t, next); }])));
  o.how = how;
  if (!o.proto) throw new Error('要给原型目录：--proto /tmp/proto');
  const browser = await launch();
  try {
    const r = await pair(browser, o);
    if (r.file) console.log(`对照图写到 ${r.file}`);
    tell(r);
  } finally {
    await browser.close();
  }
}

if (require.main === module) main().catch((e) => { console.error(e.message); process.exitCode = 1; });

module.exports = { pair };
