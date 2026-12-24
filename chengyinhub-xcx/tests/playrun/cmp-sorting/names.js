#!/usr/bin/env node
'use strict';
// 两边的箱名逐格对：左网页右小程序，同一根手指，手正划着、划完、分完三个时刻；量字号、中心、亮度和离线多远。
//   node tests/playrun/cmp-sorting/names.js --proto ../../web --raw 目录 [--look paper,cyber] [--size 390x844,320x693] [--kinds 2,3,4] [--len 2,3,4,5,6] [--side 1,-1 第一条往哪边绕] [--blank 1 另拍一遍没有名字的，量离线多远]
const fs = require('fs'), path = require('path');
const { both } = require('./lib.js');
const A = process.argv.slice(2), arg = (k, d) => { const i = A.indexOf(k); return i < 0 ? d : A[i + 1]; }, list = (k, d) => arg(k, d).split(',');
const RAW = path.resolve(arg('--raw')), BLANK = arg('--blank', '');
const NAMES = { 2: ['会响', '会亮', '能写', '能穿'], 3: ['会响的', '会亮的', '能写的', '能穿的'], 4: ['不会响的', '不会亮的', '能写字的', '能穿戴的'], 5: ['还会响着的', '还会亮着的', '还能写字的', '还能穿戴的'], 6: ['还会响的东西', '还会亮的东西', '能写字的东西', '能穿戴的东西'] };
const ITEMS = ['写着名字的课本', '磨花了的硬币', '绣着地址的手帕', '单只的旧手套'];
const G = (p) => (p ? 'JN.test.sorting && JN.test.sorting.G()' : 'SHOT.live.kid() && SHOT.live.kid()._e && SHOT.live.kid()._e.model.G');
const st = (p) => `(() => { const G = ${G(p)}; if (!G) return { ph: 'in' }; const L = G.L; return { ph: G.ph, 轮: G.round, 纸: [L.top, L.bot, L.hh], 行: L.rows.map((r) => r.y0), 名: ${p ? '[parseFloat(L.nm.hf.split(" ")[1]), 29.5, 21]' : '[L.nm ? L.nm.px : L.hs, L.nm ? L.nm.y : 29.5, L.nm ? L.nm.pitch : 21]'}, 线: ${p ? '0' : '0'} }; })()`;
const line = async (S, cls) => { const g = await S.page.evaluate(`(() => { const G = ${G(S.isP)}; return { tip: [...G.tip], rows: G.L.rows.map((r) => ({ y0: r.y0, y1: r.y1, cx: r.cx, w: r.w })) }; })()`), P = [g.tip]; g.rows.forEach((r, i) => { const x = r.cx + (cls[i] === 0 ? 1 : -1) * (r.w / 2 + 25); P.push([x, r.y0 - 4], [x, r.y1 + 4]); }); P.push([P[P.length - 1][0], g.rows[g.rows.length - 1].y1 + 60]); return P; };

async function one(j) {
  const cls = Array.from({ length: 4 }, (_, i) => (j.side > 0 ? i : i + 1) % j.kinds), nm = NAMES[j.len].slice(0, j.kinds).map((t) => (j.blank ? '　'.repeat(j.len) : t)), W = j.size[0];
  const r = await both({ kind: 'sorting', look: j.look, pal: 'default', proto: path.resolve(arg('--proto')), size: j.size, still: true, state: { proto: st(1), shell: st(0) },
    mine: { k: 'sorting', q: '架子上的东西，各放哪一格？', b: nm, o: ITEMS.map((t, i) => [t, cls[i]]), ok: '都放好了。', no: '有一件放错了边。', h: ['看看上面有没有字。'] },
    kit: { kit: { prompt: '架子上的东西，各放哪一格？', bins: nm.map((label, i) => ({ id: 'b' + (i + 1), label })), items: ITEMS.map((label, i) => ({ id: 'i' + (i + 1), label })) }, answer: { cats: nm.map((_, i) => 'b' + (i + 1)), placement: Object.fromEntries(cls.map((c, i) => ['i' + (i + 1), 'b' + (c + 1)])) } },
    walk: async (S) => { await S.until((s) => s.ph === 'draw', '能动'); await S.go(500); await S.drag(await line(S, cls), 1200, { 0.55: '划着' }); S.zero(); await S.at(700, '划完'); if (j.blank) return; const w = S.isP ? 390 : W, y = S.isP ? 480 : j.size[1] * 0.57, up = await S.drag([[w * 0.31, y], [w - 5, y]], 900, {}, true, (s) => s.ph === 'done'); await up(); await S.at(1000, '分完'); } });
  await r.close(); const tag = `${j.look}-${W}-${j.kinds}-${j.len}${j.side > 0 ? '' : '-左'}${j.blank ? '-空' : ''}`;
  if (r.bad.length || r.errs.length) { console.error(tag, r.bad, r.errs); process.exitCode = 1; }
  [['p', r.P], ['m', r.H]].forEach(([n, S]) => { Object.keys(S.pics).forEach((t) => fs.writeFileSync(path.join(RAW, `${tag}-${t}-${n}.png`), S.pics[t])); fs.writeFileSync(path.join(RAW, `${tag}-${n}.json`), JSON.stringify(S.log)); });
}
(async () => {
  fs.mkdirSync(RAW, { recursive: true });
  const jobs = list('--size', '390x844,320x693').flatMap((s) => list('--look', 'stardust,paper,survival,cyber').flatMap((look) => list('--kinds', '2,3,4').flatMap((k) => list('--side', '1').flatMap((side) => list('--len', '2,3,4,5,6').flatMap((len) => (BLANK ? [0, 1] : [0]).map((blank) => ({ look, size: s.split('x').map(Number), kinds: +k, len: +len, side: +side, blank })))))));
  await Promise.all(Array.from({ length: 3 }, async () => { for (let j = jobs.shift(); j; j = jobs.shift()) { const t = Date.now(); await one(j); console.log(Object.values(j).join(' '), Date.now() - t); } }));
})().catch((e) => { console.error(e); process.exit(1); });
