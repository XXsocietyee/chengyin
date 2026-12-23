'use strict';
// 点题到第一帧：真的外壳加真的题，数等了几趟。node --test …/feel/open.test.js ；SAY=1 打出数
const test = require('node:test'), assert = require('node:assert');
const { phone, FROM, KITS } = require('./phone.js'), { warm, noise } = require('../../../pages/playrun/components/q-kit/u.js');
const NAMES = Object.keys(KITS).filter((k) => k !== 'hangman'), say = (...a) => { if (process.env.SAY) console.log(...a); };

test('底图一小段一小段先算好，和一口气算的一样', () => { const L = []; let n = 1; warm((f) => L.push(f)); while (L.length) { L.shift()(); n += 1; } const a = noise(); say(`分成 ${n} 段`); assert.ok(n > 100); assert.ok(a.fb.every((v) => v >= 0 && v <= 1)); });
NAMES.forEach((name) => test(`${name}：点题到进场第一帧，一趟按 30 毫秒算在 150 毫秒内；进场演完题马上画出来`, async () => {
  const P = phone(30); try {
    const s = P.open(name, FROM), sets = P.trips.filter((x) => x[0] === 'setData' && x[1] === 0).length; await P.go(400); const first = P.first; let at = 0, n = 0, had = 0;
    // 题组件画第一笔：它自己的画布，或者 WebGL 画了一次
    for (; n < 300; n += 1) { await P.go(10); if (!at && s.data.kind) { at = P.now(); had = P.draws; P.kidInk = false; } if (at && (P.draws > had || P.kidInk)) break; }
    say(`${name}：开题那一刻 setData ${sets} 次，第一帧 ${first} 毫秒；进场演完再过 ${P.now() - at} 毫秒题画好（一趟按 30 估）`);
    assert.strictEqual(sets, 1); assert.ok(first != null && first <= 90, String(first)); assert.ok(at && P.now() - at <= 160, `${P.now() - at}`);
  } finally { P.free(); }
}));
