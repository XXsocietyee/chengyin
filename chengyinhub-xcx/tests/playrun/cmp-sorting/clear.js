#!/usr/bin/env node
'use strict';
// 两边的箱名离线多远（像素，量画出来的图）：同一刻画三遍——有字有线、没字有线、没字没线，字的点和线动过的点最近隔多少，碰到几个点。
//   node tests/playrun/cmp-sorting/clear.js --fonts ../../web/proto/run/site/assets/fonts [--size 390x844,320x693] [--look all] [--items 短|长|六条|十条] [--root 另一份 chengyinhub-xcx]
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const A = process.argv.slice(2), arg = (k, d) => { const i = A.indexOf(k); return i < 0 ? d : A[i + 1]; };
const ROOT = path.resolve(arg('--root', path.join(__dirname, '../../..'))), { bundle } = require('../../../scripts/dice-shot/bundle.js');
const LOOKS = arg('--look', 'all') === 'all' ? ['stardust', 'paper', 'survival', 'cyber'] : arg('--look').split(','), SIZES = arg('--size', '390x844,320x693').split(',').map((s) => s.split('x').map(Number));
const js = [['q-sorting/model.js', 'MO'], ['q-sorting/draw.js', 'DR'], ['q-sorting/engine.js', 'EN'], ['q-shell/layout.js', 'SH'], ['q-shell/contract.js', 'CO']].map(([f, n]) => bundle(path.join(ROOT, 'pages/playrun/components', f), n)).join('\n');
const font = (f) => fs.readFileSync(path.join(path.resolve(arg('--fonts')), f)).toString('base64');

const ITEMS = { '': ['写着名字的课本', '磨花了的硬币', '绣着地址的手帕', '单只的旧手套'], 短: ['课本', '硬币', '手帕', '手套'], 长: ['柜台底下压着的那本没有封面的登记簿', '磨花了的硬币', '绣着地址的手帕', '单只的旧手套'], 六条: ['写着名字的课本', '磨花了的硬币', '绣着地址的手帕', '单只的旧手套', '断了柄的黑伞', '褪了色的船票'], 十条: ['课本上的名字', '磨花的硬币', '绣字的手帕', '单只旧手套', '断柄的黑伞', '褪色的船票', '刻字的钢笔', '掉漆的纽扣', '没寄出的信', '空的汽水瓶'] }[arg('--items', '')];
const run = async ([look, W, H, pics, ITEM]) => {
  await Promise.all([['PingFang SC', 'NotoSansCJKsc-Regular', '100 500'], ['PingFang SC', 'NotoSansCJKsc-Bold', '501 900']].map(async ([n, l, w]) => document.fonts.add(await new FontFace(n, `local("${l}")`, { weight: w }).load())));
  await document.fonts.load('20px CyWenKai', '会亮的');
  const out = [], NAME = ['会响', '会亮的', '能写字的', '穿戴用的呀', '说不准的东西'];
  const s = W < 390, f = SH.frame({ w: W, h: H, dpr: 2, safe: s ? 0 : 34 }, s ? { contentTop: 64, actionTop: 24, actionRight: 94 } : { contentTop: 91, actionTop: 51, actionRight: 94 }), z = SH.stem('哪些还找得到主人？', '', f), area = SH.area(f, z.lh, 'sorting'), box = EN.boxOf(area);
  const cv = document.createElement('canvas'); document.body.append(cv); const V = DR.createView({ canvas: cv, box, dpr: 2, look, pal: 'default' }), gl = cv.getContext('webgl');
  const far = (a, b, T) => { const m = new Uint8Array(a.length / 4); for (let i = 0; i < m.length; i++) m[i] = Math.max(Math.abs(a[i * 4] - b[i * 4]), Math.abs(a[i * 4 + 1] - b[i * 4 + 1]), Math.abs(a[i * 4 + 2] - b[i * 4 + 2])) > T; return m; };
  const w = cv.width, dt = (m, h) => { const D = new Float32Array(w * h).fill(1e6), q = (i, j, c) => { if (D[j] + c < D[i]) D[i] = D[j] + c; }; for (let i = 0; i < D.length; i++) if (m[i]) D[i] = 0; for (let y = 1; y < h; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; q(i, i - 1, 1); q(i, i - w, 1); q(i, i - w - 1, 1.414); q(i, i - w + 1, 1.414); } for (let y = h - 2; y >= 0; y--) for (let x = w - 2; x > 0; x--) { const i = y * w + x; q(i, i + 1, 1); q(i, i + w, 1); q(i, i + w + 1, 1.414); q(i, i + w - 1, 1.414); } return D; };
  for (const kinds of [2, 4]) {
    // side：线全从右边（1）、全从左边（-1）绕，0 没划
    const st = (name, side) => { let t = 1; const bins = Array.from({ length: kinds }, (_, i) => ({ id: 'b' + i, label: name })), kit = { type: 'classify', prompt: '哪些', attempts: 0, passed: false, bins, items: ITEM.map((label, i) => ({ id: 'i' + i, label })) }; const m = MO.createModel({ data: CO.question(kit, look, {}), area, look, face: V.tones.face, measure: DR.measure, reduced: true, now: () => t, emit() {} }), adv = (n) => { for (let i = 0; i < n; i++) { t += 1 / 60; m.step(1 / 60, t); } }; adv(5); if (side) { m.G.L.rows.forEach((_, i) => { m.tap(i); if (side < 0) m.tap(i); }); adv(240); } const G = m.G; if (side && G.L.rows.some((r) => r.side !== side)) throw new Error('没绕到这边'); Object.assign(G, { dotR: 0, fresh: true, now: 99, t0: 0, scroll: 0, fy: G.L.top - 40, fs: 0 }); const h = Math.round((G.L.top + G.L.hh + 30 - box.y) * 2); V.paint(G); const d = new Uint8Array(w * h * 4); gl.readPixels(0, cv.height - h, w, h, gl.RGBA, gl.UNSIGNED_BYTE, d); return { d, h, G }; };
    const c = st('　　', 0);
    for (const side of [1, -1]) { const b = st('　　', side), ln = far(b.d, c.d, 14), D = dt(ln, b.h); for (const name of NAME) { const a = st(name, side), ink = far(a.d, b.d, 24); let near = 1e6, hit = 0; for (let i = 0; i < ink.length; i++) if (ink[i]) { if (ln[i]) hit++; if (D[i] < near) near = D[i]; } out.push({ len: name.length, side, px: a.G.L.nm ? a.G.L.nm.px : a.G.L.hs, hit, near: near / 2 }); if (pics && kinds === 2) { const o = document.createElement('canvas'); o.width = w; o.height = b.h; const g = o.getContext('2d'), I = g.createImageData(w, b.h); for (let y = 0; y < b.h; y++) for (let x = 0; x < w; x++) { const i = ((b.h - 1 - y) * w + x) * 4, k = (y * w + x) * 4; for (let q = 0; q < 3; q++) I.data[k + q] = a.d[i + q]; I.data[k + 3] = 255; if (pics === 'mark' && ink[i / 4] && ln[i / 4]) I.data.set([255, 0, 0], k); } g.putImageData(I, 0, 0); out[out.length - 1].pic = o.toDataURL(); } } }
  }
  return out;
};
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), jobs = SIZES.flatMap((s) => LOOKS.map((l) => [l, ...s, arg('--pics', '') && (arg('--mark', '') ? 'mark' : 'plain'), ITEMS])), out = {};
  await Promise.all(Array.from({ length: 4 }, async () => { for (let j = jobs.shift(); j; j = jobs.shift()) { const p = await b.newPage(); await p.setContent(`<style>@font-face{font-family:CyWenKai;src:url(data:font/woff2;base64,${font('wenkai-sub.woff2')})}</style>`); await p.addScriptTag({ content: js }); const id = j.slice(0, 3).join(' '); out[id] = await p.evaluate(run, j); out[id].filter((r) => r.pic).forEach((r) => { fs.mkdirSync(arg('--pics'), { recursive: true }); fs.writeFileSync(path.join(arg('--pics'), `${j[0]}-${j[1]}-${r.len}-${r.side}.png`), Buffer.from(r.pic.split(',')[1], 'base64')); }); await p.close(); } }));
  Object.keys(out).sort().forEach((k) => { console.log(k); [2, 3, 4, 5, 6].forEach((len) => { const q = out[k].filter((r) => r.len === len), n = (f) => Math.min(...q.filter(f).map((r) => r.near)).toFixed(1); console.log(`  ${len} 个字 ${q[0].px} 号：碰到 ${Math.max(...q.map((r) => r.hit))} 点，最近 ${n(() => true)} 像素（线从右 ${n((r) => r.side > 0)}，从左 ${n((r) => r.side < 0)}）`); }); });
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
