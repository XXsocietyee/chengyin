#!/usr/bin/env node
'use strict';
// 真外壳里截图：node chengyinhub-xcx/tests/playrun/fit-320/shots.js --out 目录 [--scene six,match] [--look all] [--size 320x568,390x844] [--root 另一份 chengyinhub-xcx]
// 手写字体从原型分支取，--fonts 指过去；没有就用系统字体。中文字体要先装好（Noto Sans CJK SC）。
const fs = require('fs'), os = require('os'), path = require('path');
const A = process.argv.slice(2), arg = (k, d) => { const i = A.indexOf(k); return i < 0 ? d : A[i + 1]; };
const ROOT = path.resolve(arg('--root', path.join(__dirname, '../../..')));
const { buildPage } = require(path.join(ROOT, 'scripts/dice-shot/page.js'));
const { chromium } = require('playwright');
const DIR = path.resolve(ROOT, arg('--dir', 'tests/playrun/fit-320/shell')), OUT = path.resolve(arg('--out', path.join(os.tmpdir(), 'fit-320'))), FONTS = arg('--fonts', '');
const LOOKS = arg('--look', 'all') === 'all' ? ['stardust', 'paper', 'survival', 'cyber'] : arg('--look').split(',');
const SIZES = arg('--size', '320x568,390x844').split(',').map((s) => s.split('x').map(Number));

// 软件显卡很慢：快进时往屏幕上画的那一笔跳过，只有要拍的那一帧才真画。随机数也固定，改前改后才好逐点比
const FASTGL = () => { let r = 7; Math.random = () => { r = (r * 16807) % 2147483647; return r / 2147483647; }; const P = WebGLRenderingContext.prototype, draw = P.drawArrays, bind = P.bindFramebuffer; P.bindFramebuffer = function (t, f) { this.off = f; bind.call(this, t, f); }; P.drawArrays = function (...a) { if (!window.FAST || this.off) draw.apply(this, a); }; };

// 字号变量在全站的 tokens.wxss 里，rpx 按屏宽换成像素
const tokens = (w) => fs.readFileSync(path.join(__dirname, '../../../style/tokens.wxss'), 'utf8').replace(/(^|[\s,}])page(?=[\s,{])/g, '$1:root').replace(/([\d.]+)rpx/g, (_, n) => `${n * w / 750}px`);

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const built = buildPage(DIR), html = path.join(OUT, '.page.html'); fs.writeFileSync(html, built.html || built);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--force-color-profile=srgb'] });
  const names = arg('--scene', '') ? arg('--scene').split(',') : Object.keys(require(path.join(DIR, 'demo.js')).scenes);
  const jobs = SIZES.flatMap(([w, h]) => LOOKS.flatMap((look) => names.map((scene) => ({ w, h, look, scene })))), errs = [];
  const css = FONTS ? [['CyMaShan', 'mashan.woff2'], ['CyWenKai', 'wenkai-sub.woff2']].map(([n, f]) => `@font-face{font-family:${n};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(FONTS, f)).toString('base64')})}`).join('') : '';
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let j = jobs.shift(); j; j = jobs.shift()) {
      const tag = `${j.scene}-${j.look}-${j.w}`, p = await b.newPage({ viewport: { width: j.w, height: j.h }, deviceScaleFactor: 2 });
      p.on('pageerror', (e) => errs.push(`${tag}：${e.message}`));
      try {
        await p.route(/^https?:/, (r) => r.abort());
        await p.addInitScript(FASTGL);
        await p.goto(`file://${html}`);
        await p.addStyleTag({ content: `${tokens(j.w)}${css}@font-face{font-family:"PingFang SC";src:local("Noto Sans CJK SC"),local("NotoSansCJKsc-Regular")}` });
        await p.evaluate(() => Promise.all(['CyMaShan', 'CyWenKai', '"PingFang SC"'].map((n) => document.fonts.load(`20px ${n}`, '末班船她').catch(() => 0))));
        const at = await p.evaluate(async (o) => { const i = window.SHOT.info(o.scene); await window.SHOT.open(o); return i.at; }, { scene: j.scene, look: j.look, pal: 'default', pet: 'peng', w: j.w, h: j.h });
        for (const t of at) {
          await p.evaluate(async (x) => { window.FAST = true; await window.SHOT.to(x - 17); window.FAST = false; const k = window.SHOT.live.kid(), q = k && (k._e || k.r || (k.m && k)); if (q && q.kick) q.kick(); await window.SHOT.to(x); }, t);
          await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); await p.screenshot({ path: path.join(OUT, `${tag}-${t}.png`) });
        }
      } catch (e) { errs.push(`${tag}：${e.message}`); }
      await p.close();
    }
  }));
  await b.close(); fs.unlinkSync(html);
  console.log(OUT, errs.length ? `\n报错：\n${[...new Set(errs)].join('\n')}` : '没有报错'); process.exit(errs.length ? 1 : 0);
})();
