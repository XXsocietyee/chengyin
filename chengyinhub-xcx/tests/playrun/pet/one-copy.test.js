'use strict';
// 宠物的图整个小程序只读一份：几处一起用、一处收场、取不到、内存吃紧
const test = require('node:test'), assert = require('node:assert/strict');
const R = '../../../pages/playrun/components/run-pet/', { createPool } = require(R + 'pool.js'), { createSheets } = require(R + 'sheets.js'), { STILL } = require(R + 'clips.js');
const beat = () => new Promise(r => setImmediate(r));
function rig(bad = () => false) {
  const made = [], got = [], forgot = [];
  const store = { get: async url => { got.push(url); return bad(url, 'net') ? null : 'disk:' + url; }, forget: url => forgot.push(url) };
  const loader = () => { let s = ''; const im = { width: 1, get src() { return s; }, set src(v) { s = v; if (v) setImmediate(() => { if (s === v && im.onload) (bad(v, 'img') ? im.onerror : im.onload)(); }); } }; made.push(im); return im; };
  const pool = createPool({ store, loader }), sheets = (tier = 'small', pet = 'peng') => createSheets({ pool, clock: () => 0, resolve: (p, n, t) => 'https://x/' + p + '/' + n + '@' + t, pet, tier, still: '/still.webp' });
  return { pool, sheets, made, got, forgot, live: () => made.filter(m => m.src).length };
}
test('两处用同一张：只读一次，一处收场，另一处照样画得出', async () => {
  const r = rig(), a = r.sheets(), b = r.sheets(); a.keep(['idle']); b.keep(['idle']); await beat(); await beat();
  assert.equal(r.made.length, 1); assert.deepEqual(r.got, ['https://x/peng/idle@small']); assert.ok(a.get('idle')); assert.equal(a.get('idle'), b.get('idle'));
  a.clear(); assert.equal(a.get('idle'), null); assert.equal(b.ready('idle'), true); assert.ok(b.get('idle').src);
  b.keep(['walk']); await beat(); await beat(); assert.equal(b.get('idle'), null); assert.equal(r.live(), 1);
});
test('大图小图、不同宠物各是各的', async () => {
  const r = rig(); const l = [r.sheets(), r.sheets('stage'), r.sheets('small', 'mian')]; l.forEach(s => s.keep(['idle'])); await beat(); await beat();
  assert.equal(new Set(l.map(s => s.get('idle'))).size, 3); l[0].clear(); assert.ok(l[1].get('idle').src && l[2].get('idle').src);
});
test('留着的名单：来回换动作不再重读；换了宠物就放；内存吃紧只放没人用的', async () => {
  const r = rig(), u = n => 'https://x/peng/' + n + '@small', s = r.sheets(); r.pool.stay([u('idle'), u('walk')]);
  for (const n of ['idle', 'walk', 'sad', 'idle', 'walk', 'idle']) { s.keep([n]); await beat(); await beat(); assert.ok(s.get(n).src, n); }
  assert.equal(r.made.length, 3); assert.equal(r.live(), 2); r.pool.low(); assert.equal(r.live(), 1); assert.ok(s.get('idle').src);
  s.clear(); assert.equal(r.live(), 1); r.pool.stay([]); assert.equal(r.live(), 0);
});
test('图坏了：忘掉和重取只做一次，两处都知道；重新进来再取', async () => {
  let broken = true; const r = rig((v, k) => broken && k === 'img'), a = r.sheets(), b = r.sheets(); a.keep(['idle']); b.keep(['idle']); for (let i = 0; i < 8; i++) await beat();
  assert.equal(r.made.length, 2); assert.equal(r.forgot.length, 2); assert.ok(a.failed('idle') && b.failed('idle')); assert.equal(r.live(), 0);
  broken = false; a.keep(['idle']); assert.equal(r.made.length, 2); a.clear(); a.keep(['idle']); await beat(); await beat(); assert.ok(a.get('idle').src);
});
test('下不来：两处都知道，不一直重试；站着的那张也一样', async () => {
  const r = rig(v => !/walk/.test(v)), a = r.sheets(), b = r.sheets(); a.keep(['idle']); b.keep(['idle', 'walk']); a.get(STILL); for (let i = 0; i < 8; i++) { await beat(); a.get(STILL); }
  assert.ok(a.failed('idle') && b.failed('idle')); assert.ok(b.get('walk').src); assert.equal(a.get(STILL), null); assert.equal(r.made.length, 4); a.clear(); assert.ok(b.get('walk').src);
});
test('还没到就都不要了：到了也不留，也不出错', async () => { const r = rig(), a = r.sheets(); a.keep(['sad']); a.clear(); await beat(); await beat(); assert.equal(r.live(), 0); assert.equal(r.pool.size, 0); });
/* 真的那一份：假 wx，图都已经下好 */
function phone() {
  const made = [], F = {}, P = require.resolve(R + 'pool.js'), Q = require.resolve(R + 'store.js'); [P, Q].forEach(k => delete require.cache[k]);
  const head = new ArrayBuffer(12), v = new DataView(head); v.setUint32(0, 0x52494646); v.setUint32(8, 0x57454250); v.setUint32(4, 4, true);
  const fs = { readFile: o => o.success({ data: head }), getFileInfo: o => o.success({ size: 12 }) };
  const cv = { getContext: () => ({ drawImage() {} }), createImage() { let s = ''; const im = { get src() { return s; }, set src(x) { s = x; if (x) setImmediate(() => { if (s === x && im.onload) im.onload(); }); } }; made.push(im); im.at = () => s; F[made.length] = im; return im; } };
  global.wx = { env: { USER_DATA_PATH: 'usr' }, getFileSystemManager: () => fs, createOffscreenCanvas: () => cv };
  const pool = require(R + 'pool.js'), { store } = require(R + 'store.js'), { petArt } = require('../../../pages/playrun/skins/assets-manifest.js');
  return { pool, store, petArt, made, big: petArt('peng', 'idle', 'stage').url, live: () => made.filter(m => m.src).map(m => m.src), pets: (tier) => { pool.join(); const s = createSheets({ pool: pool.shared('peng'), clock: () => 0, resolve: (p, n, t) => petArt(p, n, t).url, pet: 'peng', tier }); return { s, off() { s.clear(); pool.leave(); } }; } };
}
const calm = async () => { for (let i = 0; i < 6; i++) await beat(); };
test('故事、题、故事来回三次：每张只读一次；中间一只宠物都没有也不放；都拆了一张不剩', async () => {
  const f = phone(); await f.store.get(f.big); f.pool.join();   // 总控一直在
  for (let i = 0; i < 3; i++) {
    const let_go = f.pool.early(f.big), a = f.pets('small'); for (const n of ['idle', 'walk', 'idle']) { a.s.keep([n]); await calm(); } a.off(); let_go();   // 故事里备着骰子；进题先放手、角落那只先拆
    const b = f.pets('small'); for (const n of ['walk', 'idle']) { b.s.keep([n]); await calm(); assert.ok(b.s.get(n).src); } b.off();
  }
  assert.equal(f.made.length, 3); assert.equal(f.live().length, 3); f.pool.leave(); assert.deepEqual(f.live(), []); delete global.wx;
});
test('最后一个宠物组件拆掉后一张不剩；没下好的大图不占；内存吃紧时正在画的不动', async () => {
  const f = phone(); assert.equal(f.pool.early(f.big), null); assert.equal(f.made.length, 0); const a = f.pets('small'), b = f.pets('stage'); a.s.keep(['idle']); b.s.keep(['idle', 'cheer']); await calm(); assert.equal(f.live().length, 3);
  a.s.clear(); f.pool.low(); assert.equal(f.live().length, 2); assert.ok(b.s.get('idle').src); a.off(); assert.ok(b.s.get('cheer').src); b.off(); assert.deepEqual(f.live(), []); delete global.wx;
});
