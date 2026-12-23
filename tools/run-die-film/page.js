/* 在无头浏览器里跑的那一半：用小程序同一份 run-die/engine 的着色器，一格一格摆好、画、读回来。
   一格画面 = 骰子在原地滚：跳动、影子、地上的光、数字都在图里，播放的人只管左右前后挪整张图。 */
window.film = o => {
  const {geom: G, body: {body, FLAT}, scene: {createScene}} = RD, {clamp, ease, VX, qm, qn, qi, qv, qa, ang, nrm, pose, capPose} = G;
  const {cell, half, fps, LOOP, LAND} = o, SS = 2, D = 19.5, EYE = 9.6;
  const canvas = document.createElement('canvas'), big = cell * SS;
  const S = createScene({canvas, W: big, H: big, dpr: 1, look: o.look, pal: o.pal, reduced: true, canvas2d: (w, h) => Object.assign(document.createElement('canvas'), {width: w, height: h}), clock: {now: () => 0, raf: () => 0, caf() {}}});
  const layers = [], add = S.add; S.add = l => { layers.push(l); return add(l); };
  const V = S.view, B = body(S, 2.05, 20), [FLOOR, SKIN] = layers, R = B.R, FL = FLAT(R), k = B.k, U = B.U, gl = S.gl;
  if (!gl) throw new Error('没有 WebGL');
  /* 镜头：高度和远近照骰子停下时的样子，只把画面挪到骰子身上。half = 半格宽是骰子半径的几倍 */
  const dist = Math.hypot(D, EYE - R); V.f = big / 2 / (half * R) * dist; V.hz = big * o.cy - (EYE - FL) * V.f / D;

  /* ---------- 怎么滚 ---------- */
  const TAU = Math.PI * 2, A1 = nrm([-1, .12, -.25]), A2 = nrm([.15, .2, 1]);
  const M = u => qm(qa(A1, TAU * 2 * u), qa(A2, TAU * u)), Q0 = pose(20, .7);
  const low = q => { let m = 0; for (const v of VX) m = Math.min(m, qv(q, v)[1]); return -m * R; };
  const slerp = (a, b, u) => { let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = 1; if (d < 0) { d = -d; s = -1; } const t = Math.acos(Math.min(1, d)); if (t < 1e-5) return b.slice(); const x = Math.sin((1 - u) * t) / Math.sin(t), y = Math.sin(u * t) / Math.sin(t) * s; return qn(a.map((v, i) => v * x + b[i] * y)); };
  const HOPS = 3, arc = (x, h) => 4 * h * R * x * (1 - x), hitGlow = s => .3 * Math.exp(-5.5 * s) * .55;   // s：离上一次磕地几秒
  const loopAt = i => { const u = i / LOOP, x = u * HOPS % 1; return {q: qm(M(u), Q0), y: arc(x, .42), t: 20 + .25 * Math.sin(TAU * u), heat: .4 + hitGlow(x * LOOP / HOPS / fps), sm: .12, dimN: 0, lit: 0, fill: 0}; };
  /* 落定：第 0 格就是循环的第 0 格。转速从循环的转速慢慢收到 0；差的那一点角度一路摊进去，不换号、不硬扭 */
  const REST = {heat: .34, sm: .55, lit: 1, fill: .8, dimN: .85}, plan = {};
  const planOf = n => plan[n] = plan[n] || (() => { const to = pose(n, 0); let b = null; for (let e = .24; e <= .46; e += .005) { const C = qm(qi(M(e)), to), a = ang(Q0, C); if (!b || a < b.a) b = {e, C, a}; } return {...b, to}; })();
  /* 最后一格已经停稳、数字已经朝人，只是灯还没亮：亮灯由播放的人从这一格淡到 face（或 face-ok / face-no / face-luckN） */
  const STILL = {heat: .3, sm: .3, lit: 0, fill: .2, dimN: .4};
  const landAt = (n, i) => {
    const p = planOf(n), x = i / (LAND - 1), s = x, T = (LAND - 1) / LOOP;   // T：照循环的转速，这段时间能走多远
    /* 起步斜率和循环一样，停的时候是 0 */
    const g = T / p.e, u = p.e * clamp(g * s + (3 - 2 * g) * s * s + (g - 2) * s * s * s, 0, 1), q = s >= 1 ? p.to : qm(M(u), slerp(Q0, p.C, ease(clamp(s / .9, 0, 1))));
    const h1 = .40, h2 = .66, y = s < h1 ? arc(s / h1, .34) : s < h2 ? arc((s - h1) / (h2 - h1), .10) : 0, since = (s < h1 ? s : s < h2 ? s - h1 : s - h2) * (LAND - 1) / fps, l = ease(clamp((x - .5) / .5, 0, 1)), z = {...loopAt(0), heat: .4}, mix = a => z[a] + (STILL[a] - z[a]) * l;
    return {q, y, t: 20 + i / fps * (1 - x), heat: mix('heat') + hitGlow(since) * (1 - l), sm: mix('sm'), dimN: mix('dimN'), lit: mix('lit'), fill: mix('fill')};
  };
  const faceAt = (n, kind, luck) => {
    const z = {q: pose(n, 0), y: 0, t: 20, ...REST, luck: luck || 0};
    if (kind === 'ok') return n === 20 ? {...z, tint: k.crit, gold: 1, gild: 1, fill: .9, sm: .7} : {...z, tint: k.ok, gild: .1, fill: .9, sm: .7};
    if (kind === 'no') return {...z, tint: k.no, gild: .1, fill: .45, heat: .12, sm: .28};
    if (kind === 'luck') return {...z, tint: k.lglow, gold: 1, lw: 1, gild: 1, fill: 1, heat: .32, sm: .6};
    if (kind === 'wait') return {...z, q: luck === 5 ? capPose(0) : pose(luck || 20, 0), heat: .12, sm: 0, lit: 0, fill: 0, dimN: 0};
    return z;
  };

  /* ---------- 画一格，读回来 ---------- */
  const dieBuf = new Uint8Array(big * big * 4), landBuf = new Uint8Array(big * big * 4);
  const only = (a, b, buf) => { S.remove(b); add(a); S.draw(); gl.readPixels(0, 0, big, big, gl.RGBA, gl.UNSIGNED_BYTE, buf); };
  function shoot(z, n, ground) {
    if (z.luck !== undefined || B.luck) B.setLuck(z.luck || 0, {ms: 0});
    B.face(n || 20); if (!n) U.face = -9;   /* 还在滚：没有哪一面比别的亮 */
    B.tint(z.tint || null); if (z.tint) U.front = 2.5;
    B.q = z.q; B.p = [0, low(z.q) + z.y, -D]; if (z.y === 0 && low(z.q) < FL + .01) B.p[1] = FL;
    Object.assign(U, {t: z.t, heat: z.heat, sm: z.sm, lit: z.lit, fill: z.fill, dimN: z.dimN, gold: z.gold || 0, lw: z.lw || 0, gild: z.gild == null ? 1 : z.gild, ash: 0, burn: 0, mx: 0});
    ground ? only(FLOOR, SKIN, landBuf) : only(SKIN, FLOOR, dieBuf);
  }
  /* 骰子和地面分两层存：地上的影子和光是大片渐变，跟每一格骰子存在一起又大又起色带；分开只要七格。
     画布里是「颜色已乘透明度」，地上的光只加亮、不带透明度，图片存不了，所以光有多亮就给多少透明度，颜色再除回来：边上不会发黑 */
  function put(out, W, col, row, ground) {
    const src = ground ? landBuf : dieBuf;
    for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) {
      let r = 0, g = 0, b = 0, a = 0, w = 1;
      for (let j = 0; j < SS; j++) for (let i = 0; i < SS; i++) { const p = ((big - 1 - y * SS - j) * big + x * SS + i) * 4; r += src[p]; g += src[p + 1]; b += src[p + 2]; a += src[p + 3]; }
      const m = SS * SS * 255; r /= m; g /= m; b /= m; a = Math.max(a / m, r, g, b);
      if (ground) { const u = (x + .5) / cell * 2 - 1, v = ((y + .5) / cell - .68) / (y / cell > .68 ? .32 : .5); w = ease(clamp((1 - u * u - v * v) / .75, 0, 1)); }   // 光散得很远，照椭圆收干净，不留方框
      if (a * w < 1 / 255) continue;
      const q = ((row * cell + y) * W + col * cell + x) * 4; out[q] = Math.round(clamp(r / a, 0, 1) * 255); out[q + 1] = Math.round(clamp(g / a, 0, 1) * 255); out[q + 2] = Math.round(clamp(b / a, 0, 1) * 255); out[q + 3] = Math.round(Math.min(1, a) * w * 255);
    }
  }
  /* 和引擎里的 facing() 无关，自己再算一遍朝人的是哪一面 */
  const front = q => { const e = [0, Math.sin(.36), Math.cos(.36)]; let b = -9, n = 0; for (const f of G.FC) { const v = qv(q, f.n), d = v[0] * e[0] + v[1] * e[1] + v[2] * e[2]; if (d > b) { b = d; n = f.num; } } return n; };
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
  return {
    /* 骰子在格子里多大、中心在哪：fill 是外接圆半径占半格的几成（和 body.screen() 同一个算法），cy 是中心在格子高的几成，横着在正中 */
    fit: {fill: +(V.f * R / Math.hypot(D, EYE - FL) / (big / 2)).toFixed(4), cy: o.cy},
    /* list：[{z, n}]；画成一张或几张大图 */
    sheet(list, cols, ground) {
      const W = cell * Math.min(cols, list.length), rows = Math.ceil(list.length / cols), out = new Uint8ClampedArray(W * rows * cell * 4);
      list.forEach((c, i) => { shoot(c.z, c.n, ground); put(out, W, i % cols, Math.floor(i / cols), ground); });
      return {w: W, h: rows * cell, data: b64(out), front: list.map(c => front(c.z.q))};
    },
    loop: () => Array.from({length: LOOP}, (_, i) => ({z: loopAt(i)})),
    land: n => Array.from({length: LAND}, (_, i) => ({z: landAt(n, i), n})),
    face: (n, kind, luck) => ({z: faceAt(n, kind, luck), n}),
    /* 地面七格；滚的时候骰子跳得越高影子越淡，淡多少按格给 */
    ground: () => ({cells: [{z: {...loopAt(0), y: 0, q: pose(20, 0)}}, {z: faceAt(1), n: 1}, {z: faceAt(1, 'ok'), n: 1}, {z: faceAt(1, 'no'), n: 1}, {z: faceAt(20, 'ok'), n: 20}, {z: faceAt(1, 'luck', 1), n: 1}, {z: faceAt(20, 'wait', 0), n: 20}], names: ['roll', 'face', 'face-ok', 'face-no', 'crit', 'luck', 'wait'],
      loop: Array.from({length: LOOP}, (_, i) => +Math.pow(1 + loopAt(i).y / R / 2, -2).toFixed(2)), land: Array.from({length: LAND}, (_, i) => +Math.pow(1 + landAt(1, i).y / R / 2, -2).toFixed(2))}),
    /* 对图用：正面那个三角在格子里的投影。(u,v) 是面上的坐标，和着色器里的 q 一样 */
    quad(n) { const f = G.NUMF[n], q = pose(n, 0), rt = G.crs(f.up, f.n); return [[-.32, .4], [.32, .4], [.32, -.4], [-.32, -.4]].map(([u, v]) => { const p = qv(q, [0, 1, 2].map(j => f.n[j] * G.INR + rt[j] * u + f.up[j] * v)), s = V.proj(p[0] * R, p[1] * R + FL, p[2] * R - D); return [s.x / big, s.y / big]; }); },
    /* 数字的样子（距离图），给对图的脚本当模板 */
    glyphs() { const c = RD.glyph; return c.dump(S, k.kind); },
    seams() { return Array.from({length: 20}, (_, i) => { const n = i + 1; let m = 0; for (let j = 1; j < LAND; j++) m = Math.max(m, ang(landAt(n, j - 1).q, landAt(n, j).q)); return {n, join: ang(landAt(n, 0).q, loopAt(0).q), max: m, first: ang(landAt(n, 0).q, landAt(n, 1).q), end: ang(landAt(n, LAND - 1).q, pose(n, 0))}; }).concat({loop: ang(loopAt(0).q, loopAt(1).q), wrap: ang(loopAt(LOOP - 1).q, loopAt(LOOP).q)}); },
    free() { S.free(); const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }
  };
};
