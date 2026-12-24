'use strict';
const { document, getComputedStyle, PET } = globalThis;
// 真组件放进无头浏览器：三个尺寸 × 四套，气泡在屏里、字不出底、箭头不压字；一处白底黑字都没有。不是真机。
const test = require('node:test'), assert = require('node:assert/strict'), { chromium } = require('playwright'), { page, serve, mount, SCENES, LOOKS } = require('./shots.js');
test('气泡放得下：320×568、390×844、390×867', { timeout: 120000 }, async () => {
  const s = await serve(page()), br = await chromium.launch(), bad = []; let n = 0;
  try {
    await Promise.all([[320, 568], [390, 844], [390, 867]].map(async ([w, h]) => {
      const p = await br.newPage({ viewport: { width: 400, height: 900 } }); await p.goto(`http://127.0.0.1:${s.address().port}/mini`);
      for (const look of Object.keys(LOOKS)) for (const k of Object.keys(SCENES)) {
        await mount(p, look, 'default', k, w, h);
        const r = await p.evaluate(() => { const P = document.getElementById('phone').getBoundingClientRect(), out = []; document.querySelectorAll('#phone .bub:not(.bub--knob)').forEach((e) => {
          const b = e.getBoundingClientRect(), g = document.createRange(), st = getComputedStyle(e), chips = e.classList.contains('bub--pick'); let l = 1e4, t = 1e4, rt = 0, bt = 0; const go = (x) => { if (x.nodeType === 3) { g.selectNodeContents(x); for (const q of g.getClientRects()) { l = Math.min(l, q.left); rt = Math.max(rt, q.right); t = Math.min(t, q.top); bt = Math.max(bt, q.bottom); } } else x.childNodes.forEach(go); }; go(e);
          const why = []; if (!chips && (b.left < P.left - 0.5 || b.right > P.right + 0.5 || b.top < P.top)) why.push('出屏'); if (l < b.left + 3 || rt > b.right - (e.classList.contains('bub--act') ? 12 : 3) || t < b.top - 1 || bt > b.bottom + 1) why.push('字出底'); if (st.color === 'rgb(17, 17, 17)' || /rgb\(255, 255, 255\)/.test(st.backgroundColor)) why.push('白底黑字'); out.push([e.textContent, why.join()]); }); return out; });
        assert.ok(r.length, `${look} ${k} ${w} 没有气泡`); r.forEach(([t, why]) => { n++; if (why) bad.push(`${look} ${k} ${w}×${h}「${t}」${why}`); });
      }
      const e = await p.evaluate(() => PET.errors); assert.deepEqual(e, []);
    }));
  } finally { await br.close(); s.close(); }
  assert.deepEqual(bad, []); assert.ok(n > 80, String(n));
});
