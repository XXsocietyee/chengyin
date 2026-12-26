'use strict'
// 画到几倍只有一处：utils/canvas-scale.js。停住的按屏幕真实倍数，在动的也从 3 倍起，跟不上、内存紧自动降，记住这台手机。
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path')
const X = path.join(__dirname, '../../..'), S = require(path.join(X, 'utils/canvas-scale.js'))
const store = {}
function phone(dpr, memory) { S.forget(); global.wx = { getWindowInfo: () => ({ pixelRatio: dpr }), getDeviceInfo: () => ({ memorySize: String(memory) }), getStorageSync: (k) => store[k] || '', setStorageSync: (k, v) => { store[k] = v } } }
const wipe = () => Object.keys(store).forEach((k) => delete store[k])
/** 走 n 格，每格 cost(倍数) 毫秒 */
function run(p, n, cost, from = 0) { let t = from; for (let i = 0; i < n; i += 1) { p.frame(t); t += cost(S.moveScale(407, 888)) } return t }

test('3 倍屏：停住、在动都是 3 倍；2 倍屏都是 2；低内存的老手机最多 2 倍、一边不过 1365', () => {
  wipe(); phone(3, 8192); assert.equal(S.stillScale(407, 888), 3); assert.equal(S.moveScale(407, 888), 3); assert.equal(S.stillScale(), 3); assert.equal(S.texScale(407, 888), 2048 / 888)
  phone(2, 8192); assert.deepEqual([S.stillScale(390, 844), S.moveScale(390, 844)], [2, 2])
  phone(3, 2800); assert.equal(S.stillScale(100, 100), 2); assert.ok(888 * S.stillScale(407, 888) <= 1365.001); assert.equal(S.moveScale(100, 100), 2)
  phone(3, 8192); assert.ok(3000 * S.stillScale(407, 3000) <= 4096)
})
test('跟不上就降到 2，记住这台手机；跟得上一直不动', () => {
  wipe(); phone(3, 8192); let steps = 0; run(S.pace(() => { steps += 1 }), 300, () => 16.7); assert.deepEqual([steps, S.moveScale(407, 888)], [0, 3])
  run(S.pace(() => { steps += 1 }), 300, (k) => (k > 2 ? 26 : 17)); assert.deepEqual([steps, S.moveScale(407, 888)], [2, 2])
  phone(3, 8192); assert.equal(S.moveScale(407, 888), 2, '下次打开还是这一档'); assert.equal(S.stillScale(407, 888), 3, '停住的不跟着降')
})
test('降过的第二天从高一档试：跟得上记回去、再下次又高一档；跟不上降回来，当天不再试', () => {
  wipe(); store.cy_canvas_step = 3; store.cy_canvas_day = 'Wed Dec 23 2026'; const real = Date, at = (s) => { global.Date = class extends real { constructor(...a) { super(...(a.length ? a : [s])) } } }
  try {
    at('2026-12-24T10:00:00'); phone(3, 8192); assert.equal(S.moveScale(407, 888), 2.4); run(S.pace(() => assert.fail('跟得上不该动')), 200, () => 16.7); assert.equal(store.cy_canvas_step, 2)
    phone(3, 8192); assert.equal(S.moveScale(407, 888), 3, '跟得上，当天就能再往上'); run(S.pace(() => {}), 300, (k) => (k > 2.5 ? 26 : 17)); assert.deepEqual([S.moveScale(407, 888), store.cy_canvas_step], [2.4, 2])
    phone(3, 8192); assert.equal(S.moveScale(407, 888), 2.4, '刚试过没跟上，当天不再试')
    at('2026-12-25T10:00:00'); phone(3, 8192); assert.equal(S.moveScale(407, 888), 3)
    S.tight(); assert.equal(S.moveScale(407, 888), 2); store.cy_canvas_step = 3; phone(3, 2800); assert.equal(S.moveScale(100, 100), 2, '老手机不试')
  } finally { global.Date = real }
})
test('省电模式锁 30 帧：降了也没快，升回来，不记，也不来回跳', () => {
  wipe(); phone(3, 8192); let steps = 0; run(S.pace(() => { steps += 1 }), 900, () => 33.4); assert.deepEqual([steps, S.moveScale(407, 888)], [3, 3]); assert.deepEqual(store, {})
})
test('只要降一档就够的，停在 2.4', () => {
  wipe(); phone(3, 8192); let steps = 0; run(S.pace(() => { steps += 1 }), 600, (k) => (k > 2.5 ? 26 : 17)); assert.deepEqual([steps, S.moveScale(407, 888)], [1, 2.4])
})
test('手机说内存紧：在动的降到 2，停住的不动', () => {
  const M = require(path.join(X, 'pages/playkit/utils/play-memory.js')); let warn = null; M._reset({ offMemoryWarning() {} }); M.install({ onMemoryWarning(f) { warn = f } })
  wipe(); phone(3, 8192); assert.equal(S.moveScale(407, 888), 3); warn({ level: 10 }); assert.deepEqual([S.moveScale(407, 888), S.stillScale(407, 888)], [2, 3])
  wipe(); S.forget()
})
test('切后台、停一下再动，不算卡', () => {
  wipe(); phone(3, 8192); const p = S.pace(() => assert.fail('不该降')); let t = 0
  for (let i = 0; i < 12; i += 1) { t = run(p, 40, () => 16.7, t) + 5000; if (i % 2) p.rest() }
})
test('新写的地方不许自己定 2 倍、1365：都从这一处取', () => {
  const RE = /Math\.min\([^;]{0,60}(?:pixelRatio|[dD]pr)[^;]{0,30},\s*2\s*\)|Math\.min\(\s*2\s*,[^;]{0,60}(?:pixelRatio|[dD]pr)|\b1365\b/g
  // 各组还没换过来的，只许变少
  const LEFT = JSON.parse(fs.readFileSync(path.join(__dirname, 'left.json'), 'utf8')), now = {}
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => { const f = path.join(d, e.name); if (e.isDirectory()) { if (!/^(test|docs)$/.test(e.name)) walk(f) } else if (/\.js$/.test(e.name) && !/(gen|demo)\.js$/.test(e.name)) { const n = (fs.readFileSync(f, 'utf8').replace(/^\s*(\/\/|\*|\/\*).*$/gm, '').match(RE) || []).length; if (n) now[path.relative(X, f)] = n } });
  ['pages/play', 'pages/playrun', 'pages/playkit', 'subpackagePass/run-passport'].forEach((d) => walk(path.join(X, d)))
  Object.keys(now).forEach((f) => assert.ok(now[f] <= (LEFT[f] || 0), f + ' 自己写了 2 倍或 1365，改用 utils/canvas-scale.js'))
  Object.keys(LEFT).forEach((f) => assert.equal(now[f] || 0, LEFT[f], f + ' 已经换好了，从 left.json 里划掉'))
})
// 开了掷骰那几块画布（core/canvas.js）：真机上连开 50 次题从 3 倍掉到 2 倍
const R = require(path.join(X, 'pages/playrun/core/canvas.js'))
/** 几块画布同一个帧循环：cost(第几格) 毫秒 */
function both(list, n, cost) { let t = 0; for (let i = 0; i < n; i += 1) { list.forEach((p) => p.frame(t)); t += cost(i) } }
test('开一道题顿一下不算跟不上：一下 200 毫秒、几下 100 毫秒，都还是 3 倍', () => {
  wipe(); phone(3, 8192); both([R.pace(() => assert.fail('不该降')), R.pace(() => assert.fail('不该降'))], 900, (i) => (i % 55 === 30 ? 200 : 16.7)); assert.equal(S.moveScale(407, 888), 3); assert.deepEqual(store, {})
  wipe(); phone(3, 8192); both([R.pace(() => assert.fail('不该降'))], 900, (i) => (i % 200 >= 30 && i % 200 < 34 ? 100 : 16.7)); assert.equal(S.moveScale(407, 888), 3)
})
test('两块画布一起量：降一档就够的停在 2.4，不因为各降一次掉到 2；另一块跟着改大小', () => {
  wipe(); phone(3, 8192); let a = 0, b = 0, t = 0; const list = [R.pace(() => { a += 1 }), R.pace(() => { b += 1 })]
  for (let i = 0; i < 900; i += 1) { list.forEach((p) => p.frame(t)); t += S.moveScale(407, 888) > 2.5 ? 26 : 17 }
  assert.deepEqual([S.moveScale(407, 888), a, b], [2.4, 1, 1])
})
test('一直慢的照样降到 2；省电模式锁 30 帧两块画布也回到 3 倍', () => {
  wipe(); phone(3, 8192); both([R.pace(() => {}), R.pace(() => {})], 900, () => (S.moveScale(407, 888) > 2 ? 80 : 17)); assert.equal(S.moveScale(407, 888), 2)
  wipe(); phone(3, 8192); both([R.pace(() => {}), R.pace(() => {})], 1800, () => 33.4); assert.equal(S.moveScale(407, 888), 3); assert.deepEqual(store, {})
})
