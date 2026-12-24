// 星尘那本怎么交给显卡、怎么画一格。摆法从网页 book-stardust.js 的 shoot 搬来，着色器在 stardust-fs.js。不碰 wx。
// 省法：停着的书先画成整图（hold），桌面上的影子也只算一次，之后每格只现算会动的那几块。
const { SEAL, EYE, RAD, clamp, mix, smooth, gridOf, rimOf, pose, fold } = require('./kit.js');
const { VS, FS, STONE, FLATVS, LAY, GROUND, DESK, DUST, SPECK, SHEETVS, SHEET } = require('./stardust-fs.js');
const TONE = require('./skins/passport-stardust.js');

const TP = 8, TC = 5;                 // 厚：纸 8，壳 5
const NONE = [0, 1, 0], OFF = [0, 0];   // 没有影子、没有光
const LIGHT = [-.46, -.62, .636];
const EMPTY = new Float32Array(8);
const TAU = Math.PI * 2;
// 印模的侧影：离底多高 → 半径（印的半径为 1）。每层 [半径, 上一层的半径, 是不是朝上的面, 多高]
const LATHE = (() => {
  const P = [[0, .985], [1.5, 1], [9, 1], [12, .95], [14, .84], [15.5, .82], [16, .40], [19, .31], [30, .24], [40, .25], [46, .33], [50, .39], [57, .40], [60, .37], [62, .30]], L = [];
  const at = (z) => { let i = 1; while (i < P.length - 1 && P[i][0] < z) i += 1; const [a, r] = P[i - 1], [b, q] = P[i]; return mix(r, q, clamp((z - a) / (b - a))); };
  for (let z = 0; z <= 62; z += .8) L.push([z, at(z)]);
  return L.map(([z, r], i) => [r, (L[i + 1] || [0, 0])[1], !L[i + 1] || L[i + 1][1] < r - .012 ? 1 : 0, z]);
})();

// 铺满屏幕的网；六层细尘，每粒四个角
function net(nu, nv) { const A = new Float32Array((nu + 1) * (nv + 1) * 2), I = new Uint16Array(nu * nv * 6); let k = 0, q = 0; for (let j = 0; j <= nv; j += 1) for (let i = 0; i <= nu; i += 1) { A[k] = i / nu * 2 - 1; A[k + 1] = j / nv * 2 - 1; k += 2; } for (let j = 0; j < nv; j += 1) for (let i = 0; i < nu; i += 1) { const a = j * (nu + 1) + i, b = a + nu + 1; I.set([a, a + 1, b, a + 1, b + 1, b], q); q += 6; } return { A, I }; }
function dust() { const A = [], I = []; for (let j = 0; j < 6; j += 1) for (let i = 0; i < 120; i += 1) { const a = A.length / 4; for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) A.push(i, j, x, y); I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } return { A: new Float32Array(A), I: new Uint16Array(I) }; }
// 屏幕上一点（从正中算，页面像素）→ 桌面上哪一点。把镜头那条算式反过来，按列排好给着色器
function ground(M, [, , eye, sc], [cx, cy]) {
  const h = (-TP - TC) * 1.7, a = [0, 1, 2].map((k) => [M[k] * sc, M[3 + k] * sc, M[6 + k] * h * sc]), z = [0, 1, 2].map((i) => (i === 2 ? 1 : 0) - a[2][i] / eye), m = [a[0].map((v, i) => v + cx * z[i]), a[1].map((v, i) => v + cy * z[i]), z];
  const c = (i, j) => { const [p, q] = [0, 1, 2].filter((v) => v !== i), [r, s] = [0, 1, 2].filter((v) => v !== j); return (m[p][r] * m[q][s] - m[p][s] * m[q][r]) * ((i + j) % 2 ? -1 : 1); }, det = m[0][0] * c(0, 0) + m[0][1] * c(0, 1) + m[0][2] * c(0, 2);
  return new Float32Array([0, 1, 2].flatMap((col) => [0, 1, 2].map((row) => c(col, row) / det)));
}

function link(g, vs, fs, names, what) {
  const p = g.createProgram();
  [[g.VERTEX_SHADER, vs], [g.FRAGMENT_SHADER, fs]].forEach(([type, src]) => {
    const s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s);
    if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(`stardust ${what}: ${g.getShaderInfoLog(s)}`);
    g.attachShader(p, s); g.deleteShader(s);
  });
  names.forEach((n, i) => g.bindAttribLocation(p, i, n)); g.linkProgram(p);
  if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(`stardust ${what}: ${g.getProgramInfoLog(p)}`);
  return p;
}

// B：stardust-paint.js 画好的几张画布，加 Z 尺寸、seed、route 桌面银丝绕着走的点。画布传完就可以放掉
// 一口气别太久：编完两个着色器、传完一张图就 pause() 让一帧。keep 先把放掉的办法交出去，半路停手也放得干净
async function engine(g, B, keep, pause) {
  if (!g.getExtension('OES_standard_derivatives')) throw new Error('stardust: 没有 derivatives');
  const { W, H, E, sw, sh } = B.Z, P = {}, made = { tex: new Set(), buf: [], prog: [] }, size = [g.canvas.width, g.canvas.height];
  const set = (type, l, v) => { if (type === g.FLOAT) g.uniform1f(l, v); else if (type === g.FLOAT_VEC2) g.uniform2fv(l, v); else if (type === g.FLOAT_VEC3) g.uniform3fv(l, v); else if (type === g.FLOAT_VEC4) g.uniform4fv(l, v); else g.uniformMatrix3fv(l, false, v); };
  const ready = (k, vs, fs, names) => {
    const p = link(g, vs, fs, names, k), u = {}; g.useProgram(p); made.prog.push(p);
    for (let i = 0, n = g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i < n; i += 1) { const q = g.getActiveUniform(p, i), m = q.name.replace('[0]', ''), l = g.getUniformLocation(p, q.name); if (q.type === g.SAMPLER_2D) g.uniform1i(l, m === 'uFo' ? 1 : m === 'uCo' ? 7 : 0); else u[m] = [q.type, l]; }
    P[k] = { p, u };
  };
  const off = () => { made.tex.forEach((t) => g.deleteTexture(t)); made.buf.forEach((b) => g.deleteBuffer(b)); made.prog.forEach((p) => g.deleteProgram(p)); made.tex.clear(); made.buf.length = made.prog.length = 0; }; keep({ off });
  for (const k in FS) { ready(k, VS, FS[k], ['aP', 'aN', 'aU']); await pause(); }
  for (const k in DESK) { ready(k, GROUND, DESK[k], ['a']); await pause(); }
  ready('dust', DUST, SPECK, ['aS']); ready('sheet', SHEETVS, SHEET, ['a']);
  const blank = (w, h, data) => {
    const t = g.createTexture(); made.tex.add(t); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, data);
    [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]].forEach(([k, v]) => g.texParameteri(g.TEXTURE_2D, k, v)); return t;
  };
  const drop = (t) => { if (made.tex.delete(t)) g.deleteTexture(t); };
  // 二维画布 → 贴图。透明的地方自己先乘好，不靠显卡的开关
  const tex = (c) => {
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    for (let i = 3; i < d.length; i += 4) { const a = d[i]; if (a === 255) continue; d[i - 3] = d[i - 3] * a / 255; d[i - 2] = d[i - 2] * a / 255; d[i - 1] = d[i - 1] * a / 255; }
    return blank(c.width, c.height, new Uint8Array(d.buffer, d.byteOffset, d.byteLength));
  };
  // 大图分几条传，一条一让
  const texIn = async (c, pause_) => {
    const { width: w, height: h } = c, x = c.getContext('2d'), t = blank(w, h, null), n = Math.ceil(h / 512);
    for (let i = 0; i < n; i += 1) { const y = i * 512, m = Math.min(512, h - y), d = x.getImageData(0, y, w, m).data; g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, t); g.texSubImage2D(g.TEXTURE_2D, 0, 0, y, w, m, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(d.buffer, d.byteOffset, d.byteLength)); if (i < n - 1) await pause_(); }
    return t; // 这几张都是不透明的，不用先乘
  };
  const put = ({ A, I }) => { const m = { v: g.createBuffer(), i: g.createBuffer(), n: I.length }; made.buf.push(m.v, m.i); g.bindBuffer(g.ARRAY_BUFFER, m.v); g.bufferData(g.ARRAY_BUFFER, A, g.STATIC_DRAW); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, m.i); g.bufferData(g.ELEMENT_ARRAY_BUFFER, I, g.STATIC_DRAW); return m; };
  const forget = (m) => [m.v, m.i].forEach((b) => { made.buf.splice(made.buf.indexOf(b), 1); g.deleteBuffer(b); });
  const use = (k, u, t) => { const q = P[k]; g.useProgram(q.p); for (const n in u) { const l = q.u[n]; if (l) set(l[0], l[1], u[n]); } if (t) { g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, t); } };
  // 一个顶点只有 size 个数的那几样：桌面的网、细尘、平贴的一张
  const plain = (k, m, size, u, t) => { use(k, u, t); g.bindBuffer(g.ARRAY_BUFFER, m.v); g.enableVertexAttribArray(0); g.disableVertexAttribArray(1); g.disableVertexAttribArray(2); g.vertexAttribPointer(0, size, g.FLOAT, false, 0, 0); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, m.i); g.drawElements(g.TRIANGLES, m.n, g.UNSIGNED_SHORT, 0); };
  const draw = (k, m, u, t) => {
    use(k, u, t);
    g.bindBuffer(g.ARRAY_BUFFER, m.v); [[3, 0], [3, 12], [2, 24]].forEach(([n, o], i) => { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, n, g.FLOAT, false, 32, o); });
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, m.i); g.drawElements(g.TRIANGLES, m.n, g.UNSIGNED_SHORT, 0);
  };

  /* ---------- 网格 ---------- */
  // 中缝那边陷下去一点，外沿两角翘起来一点
  const bump = (x, v) => { let h = -6 * Math.exp(-v / 12); for (const [s, k] of [[-1, 3.5], [1, 8]]) { const u = clamp(1 - Math.hypot(x - s * W / 2, v - H) / (W * .2)); h += k * u * u; } return h; };
  const flat = (w, v0, v1, h) => put(gridOf(1, 1, (a, b) => [(a - .5) * w, mix(v0, v1, b), h], (a, b) => [a, b])), r = W * .03, R = SEAL.r * W;
  const disc = (a0) => put(gridOf(48, 1, (a, b) => { const q = mix(a0, 1.05, b) * R, t = a * TAU; return [Math.cos(t) * q, -Math.sin(t) * q, 6]; }, (a, b) => { const q = mix(a0, 1.05, b) / 2.1, t = a * TAU; return [Math.cos(t) * q, Math.sin(t) * q]; }));
  const M = {
    net: put(net(Math.ceil(sw / 9), Math.ceil(sh / 9))), one: put(net(1, 1)), dust: put(dust()), under: flat(W, 0, H, 0), plate: flat(W + E * 2, 0, H + E, -TP), front: flat(W + E * 2, 0, H + E, -TP - TC), spine: flat(W + E * 2 - 1, -7, 7, -TP - 1),
    page: put(gridOf(28, 44, (a, b) => { const x = (a - .5) * W, v = b ** 1.8 * H - 1.4 * (1 - b); return [x, v, bump(x, Math.max(0, v))]; }, (a, b) => [a, b])),
    block: put(rimOf(W / 2, H, r, 0, -TP)), shell: put(rimOf(W / 2 + E, H + E, r + E, -TP, -TP - TC)), full: disc(0), rim: disc(.9),
  };
  // 照片只有上边贴着纸，下边自己翘开一点。网格里 y 是离中缝多远，上页要倒过来
  const card = (q, h, down) => put(gridOf(q.print ? 6 : 3, q.print ? 10 : 6, (a, b) => { const x = (a - .5) * q.w, y = (b - .5) * q.h, co = Math.cos(q.r), si = Math.sin(q.r); return [q.x - W / 2 + x * co - y * si, (q.y + x * si + y * co) * (down ? 1 : -1), h(a, b)]; }, (a, b) => [a, b]));
  await pause(); const cards = []; for (const q of B.cards) { cards.push({ id: q.id, print: q.print, x: q.x, y: q.y, w: q.w, h: q.h, r: q.r, t: tex(q.c), m: card(q, q.print ? (a, b) => 1.5 + 5 * b * b + 10 * (a - .5) * (a - .5) * b : () => 6) }); await pause(); }
  // 第二个跨页上的一样。上页的 y 是从上沿往下量的，换成离中缝多远
  const thing = (q, t) => ({ of: q.of, up: q.up, at: q.at, t, roll: q.roll && q.roll.map(tex), m: card(q.up ? { ...q, y: q.y - H } : q, () => 1.2, !q.up) });

  /* ---------- 整张的 ---------- */
  const tri = g.createBuffer(); made.buf.push(tri); g.bindBuffer(g.ARRAY_BUFFER, tri); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
  const cast = () => { g.bindBuffer(g.ARRAY_BUFFER, tri); g.enableVertexAttribArray(0); g.disableVertexAttribArray(1); g.disableVertexAttribArray(2); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0); g.drawArrays(g.TRIANGLES, 0, 3); };
  const lp = link(g, FLATVS, LAY, ['a'], 'lay'), lu = {}; made.prog.push(lp); ['R', 'T', 'uJ', 'uK'].forEach((n) => { lu[n] = g.getUniformLocation(lp, n); });
  // 一整张贴上去。[x, y, 缩多少]：页面像素；绕 c 缩
  let view = size;
  const lay = (t, j, c) => { g.useProgram(lp); g.uniform1i(lu.T, 0); g.uniform2fv(lu.R, view); g.uniform4f(lu.uJ, j ? j[0] / sw : 0, j ? -j[1] / sh : 0, c ? .5 + c[0] / sw : 0, c ? .5 - c[1] / sh : 0); g.uniform1f(lu.uK, j ? 1 - j[2] : 1); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, t); cast(); };
  // 画到一张贴图里，底是透明的
  const target = (w, h, run) => {
    const t = blank(w, h, null), f = g.createFramebuffer(), was = view; g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); g.bindTexture(g.TEXTURE_2D, null);
    view = [w, h]; g.viewport(0, 0, w, h); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); run(); view = was; g.viewport(0, 0, was[0], was[1]); g.bindFramebuffer(g.FRAMEBUFFER, null); g.deleteFramebuffer(f); return t;
  };
  // fine：先按两倍画再缩回来，侧面的细边才不起锯齿
  const into = (run, fine) => {
    if (!fine || Math.max(...size) * 2 > g.getParameter(g.MAX_TEXTURE_SIZE)) return target(size[0], size[1], run);
    const big = target(size[0] * 2, size[1] * 2, run), t = target(size[0], size[1], () => { g.disable(g.BLEND); lay(big); }); drop(big); return t;
  };
  const stone = target(size[0], size[1], () => {
    const p = link(g, FLATVS, STONE, ['a'], 'stone'), u = (n) => g.getUniformLocation(p, n), pt = new Float32Array(32); B.route.slice(0, 16).forEach((q, i) => pt.set(q, i * 2));
    g.disable(g.BLEND); g.useProgram(p); g.uniform2f(u('R'), sw, sh); g.uniform1f(u('D'), size[1] / sh); g.uniform1f(u('N'), Math.min(16, B.route.length)); g.uniform1f(u('Z'), (B.seed % 97) / 97); g.uniform2fv(u('P'), pt); g.uniform3fv(u('C'), TONE.stone); cast(); g.deleteProgram(p);
  });
  const flats = []; for (const c of [B.page, B.clean, B.cover, B.foil]) { flats.push(await texIn(c, pause)); await pause(); }
  const sheets = flats.slice(0, 2), [, , front, foil] = flats;
  // N 前面几个跨页是各站的；last() 清点是第几个；early[s] 第 s 个跨页，各站的和盖章后面得到的、数、路线卡；from 开场翻的第一张当成第几个跨页，它的图用第 0 个的
  return {
    N: B.first, last: B.last, here: B.here, early: [], from: 0, g, draw, plain, lay, into, blank, texIn, target, drop, tex, thing, forget, M, cards, stone, sheets, front, foil, still: {}, level: 0, get view() { return view; },
off,
  };
}

/* ---------- 一格 ----------
   o：v 镜头（0 合着的样子，1 摊开的样子）、a 上片几度、sweep shine 灯走到哪多亮、up back jolt 整本怎么挪、
   inked 盖上了没有、flash 压下去那一下多亮、die [印模离页多高, 影子在不在]、tool 印模、cards 每张照片 [x, y, 高, 转, 在不在]、
   leaves 半空和已经翻过去的纸、low 下页是第几张、cast shade 纸投下来的影子、lay 清点的东西、hide 拿在手里的那样、
   cam mv dark fall 出现和合上用 */
function setup(E_, B, F, o) {
  E_.from = o.from || 0;
  const { W, H, E, sw, sh } = B.Z, P = o.cam || pose(o.v, 0, B.Z), tr = P.tr || [0, 0, 0], mv = o.mv || { x: 0, y: 0, k: 1 }, off = o.cards || [], J = o.jolt || [0, 0, 0], up = o.up || 0, a = o.a * RAD;
  const uA = new Float32Array(8), uQ = new Float32Array(4), uS = [0, 0], n0 = P.R.map((r) => r[2]);
  B.cards.filter((c) => c.print).forEach((c, i) => { const f = off[i] || [0, 0, 0, 0, 1]; if (!f[4] || o.hide === c.id) return; uA.set([c.x - W / 2 + f[0] * W, c.y - f[1] * W, c.w / 2, c.h / 2], i * 4); uQ.set([Math.cos(c.r - f[3]), Math.sin(c.r - f[3])], i * 2); uS[i] = f[2]; });
  const sc = (P.s || mix(F.s0, F.s, o.v)) * mv.k * (1 + .030 * up) * (1 - .125 * (o.back || 0)) * (1 - J[2]);
  const uC = [(P.c ? P.c[0] : mix(F.shut[0], F.open[0], o.v)) + J[0] + mv.x, (P.c ? P.c[1] : mix(F.shut[1], F.open[1], o.v)) - 15 * up + J[1] + mv.y];
  const lo = {
    uM: P.M, uTr: [...tr, 0], uSd: 1, uTw: 0, uGr: 0, uLs: NONE, uDk: o.dark || 0, uFa: o.fall || [0, 0, 0, 0], uDm: 1, uV: [sw / 2, sh / 2, EYE, sc], uC, uR: B.rect, uBg: o.bg || [-1, -1, 0, 0], uBr: [sw, sh], uP: [o.inked, o.flash || 0, o.die ? o.die[0] : 0, o.die ? o.die[1] : 0],
    uSe: [SEAL.x * W - W / 2, SEAL.y * H, SEAL.r * W], uB: [W / 2, H, E, W * .03], uA, uQ, uS, uG: [0, H], uD: [0, 0, 0, 0], uE: [0, 0], uO: [Math.cos(a), Math.sin(a), 1, 1 - smooth(20, 9, o.a)], uW: [o.sweep, o.shine, 0, 9], uZ: E_.view,
    uGw: o.glow == null ? OFF : [mix(1.1, -1.1, o.glow), Math.sin(Math.PI * o.glow)], uK: [n0[0] * LIGHT[0] + n0[1] * LIGHT[1] + n0[2] * LIGHT[2], 26 * up, E_.level > 0 ? 1 : 0, 0], uF: [1, 1, 0], uF_low: 1,
  };
  const hi = { ...lo, uF: [-1, Math.cos(a), Math.sin(a)], uF_low: 0 };
  // 看得见上片的里面，还是看得见封面
  const w = (v) => P.R.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]), wc = w(fold(0, H / 2, 0, a)).map((v, i) => (v - tr[i]) * sc), wn = w([0, Math.sin(a), Math.cos(a)]);
  return { o, lo, hi, off, J, W, H, R: P.R, a: o.a, inside: -wn[0] * wc[0] - wn[1] * wc[1] + wn[2] * (EYE - wc[2]) > 0 };
}

const begin = ({ g, view }) => { g.viewport(0, 0, view[0], view[1]); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.disable(g.DEPTH_TEST); g.disable(g.CULL_FACE); };
// calm：书摊稳了，影子用烘好的
const desk = ({ g, plain, M, stone, still }, { lo, J, o }, how = 'desk') => {
  const uM = o.fall ? o.flat : lo.uM, uC = [lo.uC[0] - J[0], lo.uC[1] - J[1]], u = { ...lo, uM, uC, uO: [lo.uO[0], lo.uO[1], 1, 1], uH: ground(uM, lo.uV, uC) };
  if (how === 'calm') { g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, still.shade); }
  plain(how, M.net, 2, u, stone); if (how !== 'shade' && u.uBg[3] && u.uBg[1] > 0 && u.uBg[1] < 2.1) plain('dust', M.dust, 4, u);
};
const half = ({ draw, M }, k) => { draw('side', M.shell, { ...k, uI: TONE.shell }); draw('plate', M.plate, k); draw('side', M.block, { ...k, uI: TONE.edge }); draw('under', M.under, k); };
// 平放在页上的小东西。turned：它那一面正朝下翻过去
const bits = ({ draw, last }, { o }, s, up, u, turned) => { if (s === last()) (o.lay || []).forEach((q) => { if (!!q.up === up && q.on > 0 && q.of !== o.hide) draw('card', q.m, { ...u, uE: [1e-3, 0], uD: turned ? [0, 0, -2.4, 0] : [0, -q.lift * .1, q.lift * .42, 0], uA1: q.on, uI1: .10 }, q.t); }); };
// 照片：钉在有章那一跨页的上页。看各站的时候它跟着自己那张纸
const pinned = ({ draw, cards }, { o, off, W }, u) => cards.forEach((q, i) => { const f = off[i] || [0, 0, 0, 0, 1]; if (f[4] && o.hide !== q.id) draw('card', q.m, { ...u, uD: [f[0] * W, f[1] * W, f[2], f[3]], uE: [q.x - W / 2, -q.y], uA1: f[4], uI1: o.shine * (q.print ? .26 : .14) }, q.t); });
// 第 s 个跨页的上页、下页用哪张图。站的图还没备好就是一张空纸
const page = (E_, s, up, u) => {
  const { draw, M, g, foil, N, early, sheets, from } = E_, own = s === N && !E_.here, t = own ? sheets[0] : (s < N ? early[s === from ? 0 : s] : early[s]) || sheets[1];
  g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, foil); draw('page', M.page, { ...u, ...(!own && { uA: EMPTY, uP: [0, 0, 0, 0] }) }, t);
};
const under = ({ N }, o) => (o.low == null ? N : o.low);
const lower = (E_, S) => { const { o, lo } = S, one = o.leaves && o.leaves.length === 1 && !o.hand ? 1 - .42 * smooth(150, 20, o.leaves[0].t) : 1; page(E_, under(E_, o), false, { ...lo, uA: EMPTY, uLs: o.cast || NONE, uDm: one }); };
// 上片：看得见里面，先画壳再画那一页和照片；看得见封面，只有封面。o.board：里头贴着第几个跨页的上页，不给就是有照片的那页
function upper(E_, S) {
  const { draw, M, g, front, N } = E_, { o, hi, inside } = S, b = o.board == null ? N : o.board;
  if (!inside) { draw('side', M.block, { ...hi, uI: TONE.edge }); draw('side', M.shell, { ...hi, uI: TONE.shell }); draw('front', M.front, hi, front); return; }
  // 已经有一张翻过来盖在上面：底下那页看不见，照片伸出去的那一截还在
  const on = o.leaves && o.leaves.length ? o.leaves[0] : null, hid = on && (on.rest || (!o.hand && Math.abs(180 - on.t - S.a) < 1)); half(E_, b === N ? hi : { ...hi, uA: EMPTY }); if (!hid) { g.enable(g.CULL_FACE); g.cullFace(g.BACK); draw('leaf', M.page, { ...hi, uI1: .84 });
  g.cullFace(g.FRONT); page(E_, b, true, hi); g.disable(g.CULL_FACE); }
  if (b === N) pinned(E_, S, hi);
}
// 每一张纸两面都印着东西，跟着纸一起弯。外沿走在前面时背面盖着正面，落在后面时反过来
function leaf(E_, S, L) {
  const { g, N } = E_, { o, lo, H, W } = S, a = (180 - L.t) * RAD, u = { ...lo, uF: [-1, Math.cos(a), Math.sin(a)], uG: [-L.k * H, H], uTw: (L.tw || 0) / (W / 2), uF_low: 0 }, sh = L.rest && o.shade ? o.shade : NONE;
  const cull = (f) => { g.enable(g.CULL_FACE); g.cullFace(f); };
  const face = () => { if (L.rest) return; cull(g.BACK); page(E_, L.i, false, { ...u, uA: EMPTY, uSd: -1 }); if (o.hand) bits(E_, S, L.i, false, { ...u, uSd: -1 }, true); g.disable(g.CULL_FACE); };
  const back = () => {
    cull(g.FRONT); page(E_, L.i + 1, true, { ...u, uP: [0, 0, 0, 0], uDm: L.rest ? 1 : 1 - .3 * Math.sin(clamp(L.t / 180) * Math.PI), uLs: sh }); if (o.hand) cull(g.BACK); else g.disable(g.CULL_FACE); bits(E_, S, L.i + 1, true, { ...u, uLs: sh });
    if (L.i + 1 === N) pinned(E_, S, { ...u, uLs: sh }); g.disable(g.CULL_FACE);
  };
  if (L.k >= 0) { face(); back(); } else { back(); face(); }
}
// 印模：每层只画露出来的那一圈，朝上的面才画整片
function stamp({ draw, M }, { lo, W, H }, T) {
  if (!T || !T.on) return; const at = [SEAL.x * W - W / 2, -SEAL.y * H];
  LATHE.forEach((q, i) => { const [r, , top, z] = q, u = { uRd: q, uGr: r, uD: [T.x * W, T.y * W, T.h - 6 + z * W / 360, 0] }; draw('turn', top ? M.full : M.rim, i ? u : { ...lo, uF: [-1, 1, 0], uE: at, uI1: T.hot, uA1: T.on, ...u }); });
}
function flying(E_, S) { const { o, inside, a } = S, L = o.leaves || []; if (!inside || !L.length) return; L.forEach((q) => leaf(E_, S, q)); if (a <= 20 && !o.hand) bits(E_, S, under(E_, o), false, S.lo); }
function book(E_, S) {
  const { o, lo } = S; E_.draw('plate', E_.M.spine, lo);
  if (S.a >= 180 && !S.inside) { E_.draw('side', E_.M.shell, { ...lo, uI: TONE.shell }); E_.draw('side', E_.M.block, { ...lo, uI: TONE.edge }); upper(E_, S); return; } // 合严了，里头不用画
  half(E_, lo); lower(E_, S); if (o.hand || (o.leaves && S.a > 20)) bits(E_, S, under(E_, o), false, { ...lo, uLs: o.cast || NONE }); // 合到一半，下页的东西先画
  upper(E_, S); flying(E_, S);
}
// 从头画一格
function shoot(E_, B, F, o) { const S = setup(E_, B, F, o); begin(E_); desk(E_, S); book(E_, S); stamp(E_, S, o.tool); }

/* ---------- 停着的先画成整图 ---------- */
// 等着盖章的书、盖好的书、摊在第二个跨页的书各一张，底是透明的，震的时候挪它就行；桌面只烘影子，半张大就够
async function hold(E_, B, F, { wait, rest, turned }, pause) {
  const one = (o) => E_.into(() => { const S = setup(E_, B, F, o); begin(E_); book(E_, S); }, true), { still, view } = E_;
  still.shade = E_.target(Math.ceil(view[0] / 2), Math.ceil(view[1] / 2), () => { const S = setup(E_, B, F, rest); begin(E_); desk(E_, S, 'shade'); }); await pause();
  still.wait = one(wait); await pause(); still.first = one(rest); await pause(); still.second = one({ ...rest, ...turned }); await pause();
}
// 书没换姿势：桌面照样在动，书贴整图，再现算 o 里说的那几样
function quick(E_, B, F, o, which) { const S = setup(E_, B, F, o); begin(E_); desk(E_, S, 'calm'); E_.lay(E_.still[which], S.J, F.open); return S; }
// 翻开以后灯还在走、纸还在翻：桌面的影子不用再算
function lit(E_, B, F, o) { const S = setup(E_, B, F, o); begin(E_); desk(E_, S, 'calm'); book(E_, S); }

// 平贴一张在屏幕上：正中在哪、多宽多高、转多少弧度、看得见几成
const flatly = ({ plain, M }, t, { x, y, w, h, r = 0, on = 1 }, { sw, sh }) => plain('sheet', M.one, 2, { uQ: [x, y, w / 2, h / 2], uS: [Math.cos(r), Math.sin(r), on], uBr: [sw, sh] }, t);

module.exports = { ground, begin, flatly, engine, shoot, hold, quick, lit, lower, flying, bits, stamp, LATHE };
