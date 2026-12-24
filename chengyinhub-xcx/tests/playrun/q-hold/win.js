#!/usr/bin/env node
'use strict';
// 答对以后逐帧量题那一块：没有空的一帧，没有两份叠出重影、忽然变粗变亮的一帧，挪动不一下跳过去。真外壳、真题组件，假时钟，16 毫秒一帧。
//   node tests/playrun/q-hold/win.js                七种题 × 四套外观，成品图 64 毫秒装好；再加照片题 0、240、450 毫秒、装不出来
//   XCX=旧代码 node …                               看改以前会不会红
//   node … --strip 出图目录                         照片题四套外观拼条
const fs = require('fs'), path = require('path'), { desk, launch, win, frame, png, strip, LOOKS } = require('./desk.js');
const KINDS = ['choice', 'image', 'spell', 'order', 'match', 'sorting', 'story'], N = 30;
/** 题那一块（成品图在哪就量哪，还没有就量 at）比底色亮、暗多少，平均到每个像素 */
async function look(p, at) {
  const r = await p.evaluate((a) => { const e = document.querySelector('.qs__img'), o = document.getElementById('phone').getBoundingClientRect(), b = e && e.getBoundingClientRect(); return b && b.width > 4 ? { x: b.left - o.left, y: b.top - o.top, w: b.width, h: b.height } : a; }, at);
  const buf = await p.snap(), im = png(buf), bg = [0, 1, 2].map((k) => im.o[(im.h - 4) * im.w * im.n + 4 * im.n + k]); let s = 0, n = 0;
  for (let y = Math.max(0, Math.round(r.y)); y < Math.min(im.h, r.y + r.h); y += 1) for (let x = Math.max(0, Math.round(r.x)); x < Math.min(im.w, r.x + r.w); x += 1) { const i = (y * im.w + x) * im.n; s += Math.abs(im.o[i] - bg[0]) + Math.abs(im.o[i + 1] - bg[1]) + Math.abs(im.o[i + 2] - bg[2]); n += 1; }
  return { r, buf, e: s / n };
}
async function one(b, o) {
  const p = await desk(b, { look: o.look, scene: `walk-${o.kind}`, net: { pic: o.ms, broke: o.ms < 0 } }), bad = [], L = [];
  try {
    await win(p, o.kind); const at = await p.evaluate(() => { const m = /left:(-?[\d.]+)px;top:(-?[\d.]+)px;width:([\d.]+)px;height:([\d.]+)px/.exec(SHOT.live.s.data.img.box); return { x: +m[1], y: +m[2], w: +m[3], h: +m[4] }; });
    for (let i = 0; i < N; i += 1) { L.push(await look(p, at)); await frame(p); }
    const e0 = Math.max(L[N - 1].e, L[0].e, 8), all = Math.abs(L[N - 1].r.y - L[0].r.y);
    L.forEach((x, i) => { const k = x.e / e0; if (k < 0.8) bad.push(`${i * 16} 毫秒空了（只剩 ${(k * 100).toFixed(0)}%）`); else if (k > 1.2) bad.push(`${i * 16} 毫秒忽然变亮（${(k * 100).toFixed(0)}%）`); if (i) { const d = Math.abs(x.r.y - L[i - 1].r.y); if (all > 20 && d > all * 0.2) bad.push(`${i * 16} 毫秒一下跳了 ${d.toFixed(0)} px（一共要走 ${all.toFixed(0)}）`); } });
    if (all > 20 && L[24].r.y === L[0].r.y) bad.push('没往上挪');
    if (!(await p.evaluate(() => { const e = document.querySelector('.qs__go.is-next.is-in'); return !!e; }))) bad.push('「继续」没出来');
  } catch (e) { bad.push(e.message.split('\n')[0]); }
  if (p.errs.length) bad.push(`报错 ${p.errs[0]}`); await p.close(); return { bad, L };
}
const NAME = { choice: '选择', image: '照片', spell: '选字', order: '排序', match: '配对', sorting: '分类', story: '剧情' };
(async () => {
  const S = process.argv.indexOf('--strip'), out = S > 0 && process.argv[S + 1], jobs = out ? LOOKS.map((l) => ({ kind: 'image', look: l, ms: 64 })) : [].concat(...KINDS.map((kind) => LOOKS.map((l) => ({ kind, look: l, ms: 64 })))).concat([0, 240, 450, -1].map((ms, i) => ({ kind: 'image', look: LOOKS[i], ms })), [{ kind: 'match', look: 'paper', ms: 450 }]);
  const only = (process.env.ONLY || '').split(',').filter(Boolean), list = jobs.filter((j) => !only.length || only.includes(j.kind)); let no = 0; const rows = [];
  await Promise.all([0, 1, 2, 3].map(async () => { const b = await launch(); for (let j = list.shift(); j; j = list.shift()) { const r = await one(b, j), t = `${NAME[j.kind]} ${j.look} ${j.ms < 0 ? '成品图装不出来' : `成品图 ${j.ms} 毫秒`}`; if (r.bad.length) no += 1; console.log(r.bad.length ? `✗ ${t}：${r.bad.slice(0, 4).join('；')}${r.bad.length > 4 ? ` 等 ${r.bad.length} 处` : ''}` : `✓ ${t}`); if (out) rows.push([j.look, r.L.map((x, i) => [`${i * 16}`, x.buf]).filter((x, i) => i < 12 || i % 3 === 2)]); } await b.close(); }));
  if (out) { fs.mkdirSync(out, { recursive: true }); const b = await launch(); rows.sort((x, y) => LOOKS.indexOf(x[0]) - LOOKS.indexOf(y[0])); console.log(await strip(b, rows, path.join(out, process.env.OUT || '赢了以后.jpg'), 100), 'KB'); await b.close(); }
  console.log(no ? `错 ${no}` : '全过'); process.exitCode = no ? 1 : 0;
})().catch((e) => { console.error(e); process.exit(1); });
