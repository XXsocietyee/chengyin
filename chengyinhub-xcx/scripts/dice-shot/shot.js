#!/usr/bin/env node
'use strict';
// 组件单独截图。用法见同目录 README.md。
const fs = require('node:fs');
const path = require('node:path');
const { buildPage } = require('./page.js');
const { LOOKS, PALS } = require('../../pages/playrun/core/look.js');

function args(argv) {
  const o = { looks: LOOKS, pals: ['default'], pet: 'peng', out: 'dice-shot-out', w: 390, h: 844 };
  for (let i = 0; i < argv.length; i += 1) {
    const k = argv[i];
    const next = () => argv[(i += 1)];
    if (k === '--look') o.looks = next() === 'all' ? LOOKS : argv[i].split(',');
    else if (k === '--pal') o.pals = next() === 'all' ? PALS : argv[i].split(',');
    else if (k === '--scene') o.scenes = next().split(',');
    else if (k === '--at') o.at = next().split(',').map(Number);
    else if (k === '--pet') o.pet = next();
    else if (k === '--size') [o.w, o.h] = next().split('x').map(Number);
    else if (k === '--out') o.out = next();
    else if (k === '--reduced') o.reduced = true;
    else if (k === '--html') o.html = next();
    else if (k.startsWith('--')) throw new Error(`不认识的参数 ${k}`);
    else o.dir = path.resolve(k);
  }
  if (!o.dir) throw new Error('要给一个组件目录，例如 pages/playrun/components/run-die');
  return o;
}

function loadChromium() {
  for (const name of ['playwright', 'playwright-core']) {
    try {
      return require(name).chromium;
    } catch (e) {
      if (e.code !== 'MODULE_NOT_FOUND') throw e;
    }
  }
  throw new Error('没有 playwright。云端先跑：npm i --no-save playwright && npx playwright install chromium');
}

async function main() {
  const o = args(process.argv.slice(2));
  const html = buildPage(o.dir);
  if (o.html) {
    fs.writeFileSync(o.html, html);
    console.log(`网页写到 ${o.html}`);
    return;
  }
  fs.mkdirSync(o.out, { recursive: true });
  const file = path.resolve(o.out, 'page.html');
  fs.writeFileSync(file, html);
  const browser = await loadChromium().launch({
    executablePath: process.env.DICE_SHOT_BROWSER || undefined,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const page = await browser.newPage({ viewport: { width: o.w, height: o.h }, deviceScaleFactor: 2 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`file://${file}`);
  const scenes = o.scenes || (await page.evaluate(() => window.SHOT.scenes));
  let count = 0;
  for (const scene of scenes) {
    const at = o.at || (await page.evaluate((s) => window.SHOT.at[s], scene));
    for (const look of o.looks) {
      for (const pal of o.pals) {
        await page.evaluate((q) => window.SHOT.open(q), {
          scene, look, pal, pet: o.pet, reduced: o.reduced, w: o.w, h: o.h,
        });
        for (const ms of at) {
          await page.evaluate((t) => window.SHOT.to(t), ms);
          await page.locator('#phone').screenshot({ path: path.join(o.out, `${scene}-${look}-${pal}-${ms}.png`) });
          count += 1;
        }
      }
    }
  }
  await browser.close();
  console.log(`截图 ${count} 张，在 ${o.out}`);
  if (errors.length) {
    console.error(`网页报错 ${errors.length} 条：\n${[...new Set(errors)].join('\n')}`);
    process.exitCode = 1;
  }
}

main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
