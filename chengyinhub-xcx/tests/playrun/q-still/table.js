#!/usr/bin/env node
'use strict';
// measure.js --out 写的那几份 → 一张表。同一趟后面的盖前面的。--old 旧代码量的那份，另起一张
const fs = require('fs');
const { NAMES, LOOKS } = require('./measure.js');
const FACE = { stardust: '星尘', paper: '纸本', survival: '末世', cyber: '城市' }, NAME = { choice: '单选', multi: '多选', image: '选图', pics: '多选图', spell: '选字', order: '排序', match: '连线', sorting: '分类', story: '剧情', table: '证据表' };
const A = process.argv.slice(2), k = A.indexOf('--old'), old = k < 0 ? [] : A.splice(k).slice(1), n2 = (v) => (v == null ? '没量' : (Math.round(v * 100) / 100).toFixed(2));
const read = (L) => { const m = new Map(); L.forEach((f) => JSON.parse(fs.readFileSync(f, 'utf8')).forEach((r) => { if (!r.err) m.set([r.name, r.look, r.how, r.wait].join(), r); })); return (...a) => m.get(a.join()); };
const now = read(A), was = read(old), out = ['| 题 | 外观 | 等 3 秒：停死（毫秒） | 停死以后选中的 横 / 竖 | 整块画布 横 / 竖 | 答错来回（慢 / 快） | 答对来回（慢 / 快） | 外壳横移 |', '|---|---|---|---|---|---|---|---|'];
NAMES.forEach((n) => LOOKS.forEach((l) => {
  const R = [now(n, l, 'right', 3000), now(n, l, 'wrong', 3000)].filter(Boolean), Q = [now(n, l, 'right', 100), now(n, l, 'wrong', 100)].filter(Boolean), top = (key) => Math.max(...R.map((r) => r[key])), turn = (h, w) => { const r = now(n, l, h, w); return r ? r.after.swingX : '无'; };
  out.push(`| ${NAME[n]} | ${FACE[l]} | ${top('stop')} | ${n2(top('waitX'))} / ${n2(top('waitY'))} | ${n2(top('allX'))} / ${n2(top('allY'))} | ${turn('wrong', 3000)} / ${turn('wrong', 100)} | ${turn('right', 3000)} / ${turn('right', 100)} | ${n2(Math.max(...R.concat(Q).map((r) => r.after.side)))} |`);
}));
if (old.length) { out.push('', '同一把尺量旧代码（答错、等 3 秒）：', '', '| 题 | 外观 | 停死（毫秒） | 0.6 秒以后选中的 横 / 竖 | 整块画布 横 / 竖 |', '|---|---|---|---|---|'); NAMES.forEach((n) => LOOKS.forEach((l) => { const r = was(n, l, 'wrong', 3000); if (r) out.push(`| ${NAME[n]} | ${FACE[l]} | ${r.stop > 2900 ? '一直没停' : r.stop} | ${n2(r.waitX)} / ${n2(r.waitY)} | ${n2(r.allX)} / ${n2(r.allY)} |`); })); }
console.log(out.join('\n'));
