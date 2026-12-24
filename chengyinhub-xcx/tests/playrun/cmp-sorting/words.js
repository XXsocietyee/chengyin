#!/usr/bin/env node
'use strict';
// 开场那几行字：每个字在哪、从中间分开时分在哪一边，网页和小程序逐字比。
//   node tests/playrun/cmp-sorting/words.js sorting paper
// 分类：字的左边在屏幕左半就往左（q.x < W / 2）；连线：字的中间在裂口左边就跟左半；排序不分两边，只比位置。
const path = require('path');
const { both, args } = require('./lib.js');
const { bundle } = require('../../../scripts/dice-shot/bundle.js');
const kind = process.argv.splice(2, 1)[0] || 'sorting', A = args(__dirname);
const side = { sorting: (q) => (q[1] < 195 ? '左' : '右'), match: (q) => (q[1] + q[2] / 2 < 195 + (Math.floor(q[3] / 13) % 2 ? 7 : -7) + Math.sin(q[3] * 0.37) * 5 ? '左' : '右'), order: () => '' }[kind];
(async () => {
  const kit = bundle(path.resolve(__dirname, '../../../pages/playrun/components/q-kit/entry.js'), 'KIT');
  const r = await both(Object.assign({ kind, state: { proto: '1', shell: '1' }, walk: async (S) => {
    S.words = S.isP ? await S.page.evaluate(() => JN.X().story.map((q) => [q.c, q.x, q.w, q.y])) : await S.page.evaluate(`(() => { ${kit}\nreturn KIT.chars(document.createElement('canvas').getContext('2d'), window.CMP.from, { mat: '${A.look}', face: 'serif', ink: '#000' }).map((q) => [q.c, q.x, q.w, q.y]); })()`);
  } }, A));
  if (r.bad.length) { console.error(r.bad); process.exit(1); }
  let far = 0, wrong = []; const p = r.P.words, h = r.H.words; p.forEach((q, i) => { const m = h[i] || ['', 1e4, 0, 0]; far = Math.max(far, Math.abs(q[1] - m[1])); if (q[0] !== m[0] || side(q) !== side(m)) wrong.push(`${q[0]} 网页${side(q)} 小程序${side(m)}`); });
  console.log(`${kind} ${A.look}：${p.length}/${h.length} 个字，横着最多差 ${far.toFixed(2)} 像素，基线差 ${(h[0][3] - p[0][3]).toFixed(2)}；${wrong.length ? '分错边：' + wrong.join('，') : '分在同一边'}`); await r.close();
})().catch((e) => { console.error(e); process.exit(1); });
