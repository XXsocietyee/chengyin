/* 切到后台：整屏那块画布还掉，骰子还在手里；回来大小、镜头都和走之前一样，当场就画好，不等下一帧 */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), { shell } = require('./shell.js');
for (const [what, till] of [['拿在手里', 'wait'], ['掷完了', 'done']]) test(what + '：切后台还掉，回来原样', async () => {
  const s = shell({ name: 'mid-win' }), c = s.c;
  try {
    await s.until('wait'); if (till === 'done') { c.onCast(); await s.until(['done', 'ask']); }
    const cv = c._cv, S = c._s.scene, was = { w: cv.width, h: cv.height, dz: S.view.dz, dx: S.view.dx, st: c._s.flow.st, live: JSON.stringify(cv.live) }; let drew = 0; const draw = S.draw; S.draw = () => { drew += 1; draw(); };
    assert.ok(was.w > 300 && was.h > 600);
    for (let i = 0; i < 3; i++) {
      s.hide(); assert.deepEqual([cv.width, cv.height], [1, 1]); await s.go(3000); assert.equal(cv.width, 1, '后台里又占上了');
      drew = 0; s.show(); assert.equal(drew, 1, '回来那一刻是空的');
      assert.deepEqual({ w: cv.width, h: cv.height, dz: S.view.dz, dx: S.view.dx, st: c._s.flow.st }, { w: was.w, h: was.h, dz: was.dz, dx: was.dx, st: was.st });
    }
    const n = JSON.parse(was.live), m = cv.live; Object.keys(n).filter(k => k !== 'raf').forEach(k => assert.equal(m[k], n[k], k + ' 涨了'));
  } finally { c._free(); }
});
