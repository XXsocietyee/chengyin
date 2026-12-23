#!/usr/bin/env node
/* 出图：node tools/run-die-film/make.js [--only stardust-default,…] [--out 目录] [--cell 256] [--fps 24] [--loop 30] [--land 15] [--max 1200] [--font-paper 文楷.woff2]
   先用无头浏览器画，再交给 pack.py 压成 webp、逐张核对数字、写 manifest.json。 */
const fs = require('fs'), path = require('path'), {spawnSync} = require('child_process');
const root = path.join(__dirname, '../..'), DIE = path.join(root, 'chengyinhub-xcx/pages/playrun/components/run-die');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const LOOKS = ['stardust', 'paper', 'survival', 'cyber'], PALS = ['default', 'red', 'yellow', 'blue', 'white'];
const all = LOOKS.flatMap(l => PALS.map(p => l + '-' + p)), only = arg('only', '') ? arg('only').split(',') : all;
const o = {cell: +arg('cell', 256), fps: +arg('fps', 24), LOOP: +arg('loop', 30), LAND: +arg('land', 15), half: +arg('half', 1.62), cy: +arg('cy', .55)};
const out = path.resolve(arg('out', path.join(__dirname, 'out')));
const bad = only.filter(s => !all.includes(s)); if (bad.length) throw new Error('没有这一套：' + bad);

/* 把 engine/ 原样装进网页，一个字不改；只另外露出画数字的函数给核对用 */
function bundle() {
  const files = fs.readdirSync(DIE + '/engine').map(f => 'engine/' + f).concat('stub/skin.js').filter(f => fs.existsSync(path.join(DIE, f)));
  const src = f => fs.readFileSync(path.join(DIE, f), 'utf8') + (f === 'engine/glyph.js' ? '\nmodule.exports.dump = (S, k) => NUMF.filter(Boolean).map(f => ({n: f.num, w: CELL[0], h: CELL[1], d: btoa(String.fromCharCode(...glyph(S, String(f.num), k)))}));' : '');
  return `window.RD=(()=>{const D={${files.map(f => JSON.stringify(f) + ':function(module,exports,require){' + src(f) + '\n}').join(',')}},C={};const get=(from,id)=>{const p=from.split('/').slice(0,-1);id.split('/').forEach(s=>s==='..'?p.pop():s!=='.'&&p.push(s));let k=p.join('/');if(!D[k])k+='.js';if(!C[k]){const m=C[k]={exports:{}};D[k](m,m.exports,i=>get(k,i));}return C[k].exports;};return {scene:get('x','./engine/scene'),geom:get('x','./engine/geom'),body:get('x','./engine/body'),glyph:get('x','./engine/glyph')};})();`;
}
/* 字体：纸本用文楷（原型里那份）；另外三套用苹果自带的字，机器上没有就用系统字，也可以自己指 */
const FONTS = {'CY WenKai': arg('font-paper', process.env.FONT), 'SF Pro Rounded': arg('font-round'), 'DIN Condensed': arg('font-din')};

(async () => {
  const {chromium} = require('playwright'), b = await chromium.launch({args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
  if (only.some(s => s.startsWith('paper')) && !FONTS['CY WenKai']) console.warn('没给 --font-paper：纸本的数字会用系统字，不像原型');
  for (const set of only) {
    const t0 = Date.now(), [look, pal] = set.split('-'), p = await b.newPage(), err = []; p.on('pageerror', e => err.push(String(e)));
    const css = Object.entries(FONTS).filter(q => q[1]).map(([n, f]) => `@font-face{font-family:"${n}";font-weight:100 900;src:url(data:font/woff2;base64,${fs.readFileSync(f).toString('base64')})}`).join('');
    await p.setContent(`<style>${css}</style>`);
    for (const n in FONTS) if (FONTS[n]) await p.evaluate(q => document.fonts.load(`700 96px "${q}"`, '0123456789'), n);
    await p.addScriptTag({content: bundle()}); await p.addScriptTag({path: path.join(__dirname, 'page.js')});
    const raw = path.join(out, set, '.raw'); fs.rmSync(path.join(out, set), {recursive: true, force: true}); fs.mkdirSync(raw, {recursive: true});
    const cols = Math.floor(2048 / o.cell), F = await p.evaluateHandle(q => window.film(q), {...o, look, pal}), sheets = [];
    const save = (name, r, extra) => { fs.writeFileSync(path.join(raw, name + '.rgba'), Buffer.from(r.data, 'base64')); sheets.push({name, w: r.w, h: r.h, front: r.front, ...extra}); };
    save('loop', await F.evaluate((f, c) => f.sheet(f.loop(), c), cols), {kind: 'loop'});
    for (let n = 1; n <= 20; n++) save('land-' + n, await F.evaluate((f, [q, c]) => f.sheet(f.land(q), c), [n, cols]), {kind: 'land', n});
    for (const kind of ['', 'ok', 'no', 'luck', 'wait']) {
      const cells = kind === 'luck' ? [1, 2, 3, 4, 5].flatMap(l => Array.from({length: l}, (_, i) => [i + 1, l])) : kind === 'wait' ? [0, 1, 2, 3, 4, 5].map(l => [l > 0 && l < 5 ? l : 20, l]) : Array.from({length: 20}, (_, i) => [i + 1, 0]);
      save('face' + (kind && '-' + kind), await F.evaluate((f, [k, l, c]) => f.sheet(l.map(q => f.face(q[0], k, q[1])), c), [kind, cells, cols]), {kind: 'face', variant: kind, cells});
    }
    const g = await F.evaluate(f => f.ground()); save('ground', await F.evaluate((f, c) => f.sheet(f.ground().cells, c, true), cols), {kind: 'ground', names: g.names, loop: g.loop, land: g.land});
    fs.writeFileSync(raw + '/job.json', JSON.stringify({set, ...o, cols, sheets, quad: await F.evaluate(f => Array.from({length: 20}, (_, i) => f.quad(i + 1))), glyphs: await F.evaluate(f => f.glyphs()), seams: await F.evaluate(f => f.seams())}));
    await F.evaluate(f => f.free()); await p.close(); if (err.length) throw new Error(err.join('\n'));
    const r = spawnSync('python3', [path.join(__dirname, 'pack.py'), 'set', out, set, arg('max', '1200')].concat(process.argv.includes('--keep') ? ['--keep'] : []), {stdio: 'inherit'}); if (r.status !== 0) process.exit(r.status || 1);
    console.log(set, '用时', Math.round((Date.now() - t0) / 1000) + ' 秒');
  }
  await b.close();
  process.exit(spawnSync('python3', [path.join(__dirname, 'pack.py'), 'manifest', out], {stdio: 'inherit'}).status ?? 1);
})().catch(e => { console.error(e); process.exit(1); });
