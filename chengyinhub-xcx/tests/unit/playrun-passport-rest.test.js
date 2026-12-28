'use strict';
// 停着等人的时候：每格都画、桌面满分辨率、和动着的是同一条算式；路线图的倒影从接缝起是连着的
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const DIR = path.join(__dirname, '../../subpackagePass/run-passport'), read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');
const { createFilm } = require(path.join(DIR, 'film.js')), { createCalm, STEPS } = require(path.join(DIR, 'calm.js')), T = require(path.join(DIR, 'times.js')), { measure, fit, FOOT } = require(path.join(DIR, 'kit.js'));

// 什么都答应的假显卡，记下每次叫了什么
function fake(w = 780, h = 1688) {
  const log = [], g = new Proxy({ canvas: { width: w, height: h } }, { get: (o, k) => { if (k in o) return o[k]; if (/^[A-Z0-9_]+$/.test(k)) return k; return (...a) => { log.push([k, ...a]); return /^(get(Shader|Program)Parameter|create|getUniformLocation)/.test(k) ? { k } : k === 'getError' ? 0 : ''; }; } });
  return { g, log };
}

test('停着等「盖章」：每一格都画，不再三格一次', () => {
  const Z = measure(390, 844); let raf = null, nap = null, now = 0; const calls = [];
  const book = { Z, F: fit(Z, FOOT), ms: T.long('cyber', false), sheets: 0, scene() {}, shot() {}, pace() {}, calm: (paint, clk) => { if (paint) calls.push(clk); } };
  const film = createFilm({ book, clock: { now: () => now, raf: (f) => { raf = f; return 1; }, caf() {}, later: (f, ms) => { nap = { f, at: now + ms }; return 1; }, unlater() { nap = null; } }, on: { frame() {}, button() {}, title() {}, wallet() {}, feel() {}, done() {}, time() {} } });
  const beat = (n) => { for (let i = 0; i < n; i += 1) { now += 16; if (nap && now >= nap.at) { const g = nap.f; nap = null; g(); } const f = raf; raf = null; if (f) { asks += 1; f(); } } }; let asks = 0;
  film.run(); beat(Math.ceil(T.pass.ms / 16) + 5); calls.length = 0; beat(60);
  assert.equal(calls.length, 60); calls.forEach((c, i) => { if (i) assert.equal(c - calls[i - 1], 16); });
  // 没人碰满 6 秒：桌面还在动，画得慢一些，手机不一直发烫
  beat(400); calls.length = 0; asks = 0; beat(60); assert.ok(calls.length >= 14 && calls.length <= 22, `${calls.length}`);
  assert.ok(asks <= calls.length + 1, `歇着的时候不能每格都向画布要：${asks}`);
  // 半分钟没人碰：停住，什么都不要；手一碰马上接着动，又是满速
  beat(2500); asks = 0; beat(60); assert.equal(asks, 0); film.down(10, 10, now); film.up(10, now, true); beat(300); calls.length = 0; beat(60); assert.ok(calls.length >= 50, `${calls.length}`);
  film.off();
});

test('停稳后头几格：每格照原样画满屏，另外只多描一条；做好了书不再描，每格只叫桌面', () => {
  const { g, log } = fake(), size = [780, 1688], K = STEPS / 2, desks = []; let paints = 0, thin = 0; const cuts = [];
  const calm = createCalm(g, { size, desk: (clk, coat) => { assert.ok(coat); desks.push(clk); return true; } }), paint = () => { if (calm.skip) thin += 1; else paints += 1; };
  for (let i = 0; i < STEPS + 11; i += 1) {
    const from = log.length, was = [paints, thin]; calm.frame(paint, i * 16); const now = log.slice(from), cut = now.filter(([k]) => k === 'scissor');
    if (i > STEPS) { assert.deepEqual([paints, thin], was); assert.equal(cut.length, 0); continue; }
    assert.deepEqual([paints - was[0], thin - was[1]], [1, i ? 1 : 0], `第 ${i + 1} 格`); assert.equal(cut.length, i ? 1 : 0); if (!i) continue;
    cuts.push(cut[0].slice(1)); assert.ok(cut[0][4] <= Math.ceil(size[1] / K)); now.filter(([k]) => k === 'copyTexSubImage2D').forEach((c) => assert.deepEqual([c[6], c[8]], [cut[0][2], cut[0][4]]));
    assert.equal(now.filter(([k, v]) => k === 'enable' && v === 'SCISSOR_TEST').length, 1); assert.equal(now.filter(([k, v]) => k === 'disable' && v === 'SCISSOR_TEST').length, 1);
  }
  for (const half of [cuts.slice(0, K), cuts.slice(K)]) { let y = 0; half.forEach((c) => { assert.deepEqual([c[0], c[1], c[2]], [0, y, 780]); y += c[3]; }); assert.equal(y, size[1], '一条挨一条，铺满'); }
  assert.deepEqual(desks, Array.from({ length: 10 }, (_, i) => (STEPS + 1 + i) * 16), '接着的钟一格不停');
  log.filter(([k]) => k === 'viewport').forEach((v) => assert.deepEqual(v.slice(1), [0, 0, ...size]));
  calm.frame(null); calm.frame(paint, 999); assert.equal(paints, STEPS + 2, '又动过就重描'); calm.off();
  assert.equal(log.filter(([k]) => k === 'createTexture').length, log.filter(([k]) => k === 'deleteTexture').length);
});

test('描轮廓画坏了：开关都放回去', () => {
  const { g, log } = fake(), calm = createCalm(g, { size: [8, 8], desk: () => true }); calm.frame(() => {}, 0);
  assert.throws(() => calm.frame(() => { throw new Error('坏了'); }, 16)); assert.equal(calm.skip, false); assert.deepEqual(log.filter(([k, v]) => v === 'SCISSOR_TEST').map(([k]) => k), ['enable', 'disable']);
});

test('停着的桌面和动着的是同一条算式：数对不上就红', () => {
  const same = (a, b, list) => { const x = read(a), y = read(b); list.forEach((s) => [x, y].forEach((t, i) => assert.ok(t.includes(s), `${[a, b][i]} 里没有 ${s}`))); };
  same('city-bg.js', 'city-rest.js', ['bn(vec2(x.x*.018,x.y*.013-T*.42))*.75+bn(vec2(x.x*.05+9.,x.y*.045-T*1.1))*.45', 'bn(vec2(x.x*.011+x.y*.004,x.y*.014-T*.50))', 'smoothstep(.035,.16,max(sat(c', 'smoothstep(.006,.030,', 'mix(vec3(.78,.86,.16),vec3(.10,.82,.90),smoothstep(.18,.55,']);
  same('paper-bg.js', 'paper-rest.js', ['bn(x*vec2(.9,.16))*.5+bn(x*vec2(.23,1.1)+7.)*.5', 'exp(-b*b/.045)*(.22+.20*', 'dot(q,vec2(.82,.40))']); assert.ok(read('paper-gl.js').includes('mix(vec3(1.),vec3(.20,.10,.22),k)') && read('paper-rest.js').includes('mix(vec3(1.),vec3(.20,.10,.22),'));
  same('survival-bg.js', 'survival-rest.js', ['T*(.22+.34*h)', '.16*sin(v', '(n-.76)*1.3', '.075+.060*fract(n*17.)', 'T*1.25,49.,8.)', '74.,3.)']);
  const S = require(path.join(DIR, 'stardust-fs.js')).DESK; ['vec3(.62,.72,.98)', 'smoothstep(.17,.36,', 'mix(vec3(1.),vec3(.10,.10,.19)', 'float pool=exp(-dot(e,e)*2.6)'].forEach((s) => ['calm', 'rest'].forEach((k) => assert.ok(S[k].includes(s), k)));
});

test('路线图垫的远景：倒影从接缝处和上面一样，往下才换成错开的那张、慢慢暗', () => {
  const src = fs.readFileSync(path.join(__dirname, '../../pages/playkit/components/run-map/gl.js'), 'utf8'), [, dark, a, b, c, e] = src.match(/abs\(b\.x-\.2\)\),1\.-d\/1\.35\);f=mix\(f,texture2D\(Y,o\)\.rgb\*mix\(1\.,([\d.]+),smoothstep\(([\d.]+),([\d.]+),d\)\),smoothstep\(([\d.]+),([\d.]+),d\)\)/).map(Number);
  const step = (p, q, d) => { const u = Math.max(0, Math.min(1, (d - p) / (q - p))); return u * u * (3 - 2 * u); }, light = (d) => { const w = step(c, e, d); return 1 - w + w * (1 - (1 - dark) * step(a, b, d)); };
  assert.equal(light(0), 1); assert.ok(Math.abs(light(1) - .45) < 1e-9); for (let d = 0; d < 1; d += .002) { assert.ok(light(d) - light(d + .002) < .01); assert.ok(light(d + .002) <= light(d)); }
});

test('站点脚下那团光：有真底图照旧 0.52，代码画的底上只剩 0.2', () => {
  assert.ok(fs.readFileSync(path.join(__dirname, '../../pages/playkit/components/run-map/film.js'), 'utf8').includes("(real ? .52 : .2) * fl * (look === 'paper' ? 0 : look === 'survival' ? (real ? .5 : 0) : 1)"));
});
