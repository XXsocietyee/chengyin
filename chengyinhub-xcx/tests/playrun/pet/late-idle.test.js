#!/usr/bin/env node
'use strict';
// node tests/playrun/pet/late-idle.test.js   错过再对：说完就收手。待机那张图晚 150 毫秒到，收手的时刻也不变
const assert = require('node:assert/strict'), path = require('node:path'), R = path.join(path.resolve(process.argv[2] || path.join(__dirname, '../../..')), 'pages/playrun/components/run-pet/');
const { createPet } = require(R + 'core.js'), { createSheets } = require(R + 'sheets.js');
function rest(lag) {
  let now = 0, due = []; const loader = () => { const im = { width: 1920, height: 508 }; Object.defineProperty(im, 'src', { set(v) { if (v) due.push([now + lag, im]); } }); return im; };
  const p = createPet({ base: () => now, sheets: (clock) => createSheets({ loader, resolve: (a, b) => a + b, pet: 'peng', tier: 1, clock }), W: 390, H: 844, pet: 'peng', mode: 'quiz', onView() {}, emit() {} });
  const tick = () => { now += 16; const d = due.filter((x) => x[0] <= now); due = due.filter((x) => x[0] > now); d.forEach((x) => x[1].onload && x[1].onload()); return p.step().st; };
  for (let i = 0; i < 40; i += 1) tick();
  p.good({ first: false, line: '找到了' }); const t0 = now; let talk = 0;
  while (now - t0 < 6000) { const s = tick(); if (s.name === 'talk' && !talk) talk = now; if (talk && s.name === 'idle') return now - talk; }
  return -1;
}
const a = rest(0), b = rest(150); console.log(`开始说话到收手：图现成 ${a} 毫秒，晚 150 毫秒到 ${b} 毫秒`);
assert.ok(a >= 1690 && a <= 1720, '说完没收手'); assert.equal(b, a, '图晚到，手一直摊着'); console.log('全过');
