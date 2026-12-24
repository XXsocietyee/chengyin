// 合并重复函数以后，和合并前逐位一样。旧写法原样抄在这里当对照。
const test = require('node:test');
const assert = require('node:assert/strict');
const DIR = '../../../pages/playrun/';
const C = DIR + 'components/';
const bits = (v) => { const f = new Float64Array([v]); return Buffer.from(f.buffer).toString('hex'); };
const same = (a, b, m) => { assert.equal(a.length, b.length, m); a.forEach((v, i) => assert.equal(bits(v), bits(b[i]), `${m} [${i}] ${v} ≠ ${b[i]}`)); };

test('随机数：四种旧写法、各种种子，一串串都一样', () => {
  const old = {
    raw: (s) => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; },
    geom: (s) => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; },
    noise(seed) { let s = seed >>> 0 || 1; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; },
    ball(a) { a = (a >>> 0) || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; },
  };
  const now = {
    raw: require(DIR + 'core/rng.js'), geom: require(C + 'run-die/engine/geom.js').rng, noise: require(C + 'run-ground/noise.js').rng,
    ball: (a) => require(DIR + 'core/rng.js')((a >>> 0) || 1),
  };
  assert.equal(require(C + 'run-win/engine/flat/bits.js').rng, now.raw);
  for (const k of Object.keys(old)) for (const seed of [undefined, NaN, 0, 1, 7, 20.7, -3, -0.5, 2 ** 31, 2 ** 32 + 5, 1e12, 0.3]) {
    const a = old[k](seed), b = now[k](seed), A = [], B = [];
    for (let i = 0; i < 500; i += 1) { A.push(a()); B.push(b()); }
    same(B, A, `${k} ${seed}`);
  }
});

test('飞的路线：run-duel 原来自己那份和 run-open 的逐位一样', () => {
  const P = {
    stardust: (t, dx, dy) => { const e = t * t * (3 - 2 * t), a = Math.sin(e * Math.PI) * 46 * (dx < 0 ? 1 : -1); return [dx * e + a * 0.9, dy * e + a * 0.35, e * 200]; },
    paper: (t, dx, dy) => { const e = 1 - Math.pow(1 - t, 1.6); return [dx * e + Math.sin(t * 9) * 17 * (1 - t), dy * e - Math.sin(t * Math.PI) * 34, Math.sin(t * 9 + 1) * 34 * (1 - t)]; },
    survival: (t, dx, dy) => { const s = Math.min(3, Math.floor(t * 3 + 1e-6)), u = Math.min(1, (t * 3 - s) * 2.1), e = Math.min(1, (s + u * u * (3 - 2 * u)) / 3); return [dx * e, dy * e - Math.sin(Math.min(1, u) * Math.PI) * 26, 0]; },
    cyber: (t, dx, dy) => { const L = Math.abs(dx) + Math.abs(dy) || 1, k = Math.abs(dy) * 0.55 / L, m = k + Math.abs(dx) / L, e = t * t * 0.4 + t * 0.6; return e < k ? [0, dy * 0.55 * e / k, 0] : e < m ? [dx * (e - k) / (m - k), dy * 0.55, 0] : [dx, dy * (0.55 + 0.45 * (e - m) / (1 - m || 1)), 0]; },
  };
  const { path } = require(C + 'run-open/engine/path.js');
  for (const look of [...Object.keys(P), 'nobody']) for (const dx of [-300, -7.5, 0, 1e-9, 60, 390]) for (const dy of [-500, -1, 0, 33.3, 844]) for (let i = 0; i <= 40; i += 1) {
    same(path(look)(i / 40, dx, dy), (P[look] || P.stardust)(i / 40, dx, dy), `${look} ${i} ${dx} ${dy}`);
  }
});

test('两颗骰子共用的手感：吊着走、发热、示范、弹回来，和两份旧写法逐位一样', () => {
  const H = require(C + 'run-die/engine/hand.js');
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const rnd = require(DIR + 'core/rng.js')(11);
  // die.js 的旧写法
  function pullA(B, V, D, FL, vel, p, dt) {
    const s = clamp((p.x - V.W / 2) * D / V.f, -(V.W / 2 - 45) * D / V.f, (V.W / 2 - 45) * D / V.f), h = clamp(9.6 - (p.y - V.hz) * D / V.f, FL, 9), to = [V.dx + s, h, -V.dz - D], K = 190, Q = 19, N = Math.max(1, Math.ceil(dt / .008)), e = dt / N;
    for (let i = 0; i < N; i++) for (let j = 0; j < 3; j++) { vel[j] += ((to[j] - B.p[j]) * K - vel[j] * Q) * e; B.p[j] += vel[j] * e; }
    if (B.p[1] < FL) { B.p[1] = FL; vel[1] = Math.max(0, vel[1]); }
  }
  // film.js 的旧写法
  function pullB(B, V, D, FL, vel, p, dt) {
    const m = (V.W / 2 - 45) * D / V.f, to = [V.dx + clamp((p.x - V.W / 2) * D / V.f, -m, m), clamp(9.6 - (p.y - V.hz) * D / V.f, FL, 9), -V.dz - D], N = Math.max(1, Math.ceil(dt / .008)), e = dt / N;
    for (let i = 0; i < N; i++) for (let j = 0; j < 3; j++) { vel[j] += ((to[j] - B.p[j]) * 190 - vel[j] * 19) * e; B.p[j] += vel[j] * e; }
    if (B.p[1] < FL) { B.p[1] = FL; vel[1] = Math.max(0, vel[1]); }
  }
  for (let k = 0; k < 400; k += 1) {
    const V = { W: 320 + rnd() * 110, f: 430 + rnd() * 200, hz: 200 + rnd() * 80, dx: rnd() * 4 - 2, dz: rnd() * 3 - 1 }, D = 8 + rnd() * 10, p0 = [rnd() * 9 - 4, rnd() * 9, -rnd() * 20], v0 = [rnd() * 40 - 20, rnd() * 40 - 20, rnd() * 40 - 20];
    const S = [pullA, pullB, H.reel].map((f) => ({ f, B: { p: p0.slice() }, v: v0.slice() }));
    for (let i = 0; i < 12; i += 1) { const p = { x: rnd() * 430, y: rnd() * 900 }, dt = .001 + rnd() * .04; S.forEach((s) => s.f(s.B, V, D, 1.6, s.v, p, dt)); }
    for (const s of S.slice(0, 2)) { same(S[2].B.p, s.B.p, 'p'); same(S[2].v, s.v, 'v'); }
    let hot = rnd(); const held = rnd() * 4, dt = rnd() * .04, was = hot;
    hot += (clamp(.62 * (1 - Math.exp(-held / 1.1)) + clamp(Math.hypot(...v0) / 34, 0, 1) * .55, 0, 1) - hot) * (1 - Math.exp(-dt * 7));
    same([H.warm(was, held, v0, dt)], [hot], 'hot');
    const b = { a: p0, to: v0 }, u = rnd(), A = {}, Z = {};
    A.p = [0, 1, 2].map((j) => b.a[j] + (b.to[j] - b.a[j]) * u); A.p[1] += Math.sin(Math.PI * u) * 2.2;
    H.arc(Z, b.a, b.to, u); same(Z.p, A.p, 'arc');
  }
  // 示范：随便走，位置、晃、回答都一样
  const mk = () => { const s = { hint: null, log: [] }; s.B = { p: [1, 2, 3], kick: (v) => s.log.push(v) }; return s; };
  const a = mk(), b = mk();
  const old = (s, p) => {
    const { B } = s;
    if (!(p > 0)) { if (s.hint) { B.p = s.hint; s.hint = null; B.kick(.3); } return true; } if (!s.hint) { if (p > .15) return false; s.hint = B.p.slice(); B.kick(.7); }
    B.p = [s.hint[0], s.hint[1] + 1.5 * Math.sin(Math.PI * p), s.hint[2] - 2.4 * Math.sin(Math.PI * Math.pow(p, 1.5))]; return true;
  };
  for (let i = 0; i < 3000; i += 1) {
    const p = [0, undefined, NaN, rnd(), rnd() * .15, rnd(), 1][Math.floor(rnd() * 7)], r = H.nudge(b.B, b.hint, p); b.hint = r[1];
    assert.equal(r[0], old(a, p)); same(b.B.p, a.B.p, 'hint'); assert.deepEqual(b.hint, a.hint); assert.deepEqual(b.log, a.log);
  }
  // 两套骰子各记各的，同一套里同一个场景是同一份
  const one = H.crowd(), two = H.crowd(), S = {};
  assert.equal(one(S), one(S)); assert.notEqual(one(S), two(S));
});

test('颜色：纪念卡用 skins/color.js 的，和自己原来那几个逐位一样', () => {
  const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const lum = (c) => { const q = rgb(c).map((v) => { const n = v / 255; return n <= 0.04 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4); }); return 0.2126 * q[0] + 0.7152 * q[1] + 0.0722 * q[2]; };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const T = require(C + 'run-card/tint.js'), hex = (n) => '#' + n.toString(16).padStart(6, '0');
  for (let v = 0; v < 256; v += 1) { const c = hex(v * 0x010101); same(T.rgb(c), rgb(c), c); same([T.lum(c)], [lum(c)], c); }
  for (let n = 0; n < 0xffffff; n += 7919) { const c = hex(n), d = hex(0xffffff - n); same([T.lum(c), T.contrast(c, d)], [lum(c), contrast(c, d)], c); }
});

test('着色器：编译、报错、贴图设置，发给 gl 的每一下和原来两份一样', () => {
  const { link, smooth } = require(DIR + 'core/gl.js');
  const fake = (bad) => {
    const log = [], K = { VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, COMPILE_STATUS: 3, LINK_STATUS: 4, TEXTURE_2D: 5, TEXTURE_MIN_FILTER: 6, TEXTURE_MAG_FILTER: 7, TEXTURE_WRAP_S: 8, TEXTURE_WRAP_T: 9, LINEAR: 10, CLAMP_TO_EDGE: 11 };
    let id = 0; const back = { createShader: () => 's' + (id += 1), createProgram: () => 'p' + (id += 1), getShaderParameter: () => bad !== 'shader', getProgramParameter: () => bad !== 'program', getShaderInfoLog: () => 'why', getProgramInfoLog: () => 'why', isContextLost: () => false };
    return { log, gl: new Proxy(K, { get: (o, k) => (k in o ? o[k] : (...a) => { log.push([k, ...a]); return back[k] && back[k](...a); }) }) };
  };
  const old = (gl, vs, fs, A, B) => {
    const sh = (k, src) => { const s = gl.createShader(k); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) { const m = gl.getShaderInfoLog(s); gl.deleteShader(s); throw new Error(A + m); } return s; };
    const v = sh(gl.VERTEX_SHADER, vs), f = sh(gl.FRAGMENT_SHADER, fs), id = gl.createProgram();
    gl.attachShader(id, v); gl.attachShader(id, f); gl.linkProgram(id); gl.deleteShader(v); gl.deleteShader(f);
    if (!gl.getProgramParameter(id, gl.LINK_STATUS) && !gl.isContextLost()) { const m = gl.getProgramInfoLog(id); gl.deleteProgram(id); throw new Error(B + m); }
    return id;
  };
  for (const bad of ['', 'shader', 'program']) {
    const a = fake(bad), b = fake(bad), run = (f, g) => { try { return f(g, 'vs', 'fs', '着色器：', '程序：'); } catch (e) { return e.message; } };
    assert.equal(run(link, b.gl), run(old, a.gl)); assert.deepEqual(b.log, a.log);
  }
  const a = fake(), b = fake(), { gl } = a; smooth(b.gl);
  [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
  assert.deepEqual(b.log, a.log);
});
