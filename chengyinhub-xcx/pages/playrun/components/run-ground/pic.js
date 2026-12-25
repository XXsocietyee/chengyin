/* 场景图上面由手机画的几样：脚下踩实的影、顺着主光倒下去的影、湿地上的倒影、各套一样轻轻动的。图本身在 ../scene-pic。
   只收 ctx 和数据。位置都用屏幕像素，和图一起按 fit 对。 */
const { fit, drift, setOf, S0 } = require('../scene-pic/scene.js');
const { yOfD, pxAt, dOfY, EYE } = require('./lens.js');
const { rgba } = require('./themes.js');
const { VX, FC, NUMF, qv, crs } = require('../run-die/engine/geom.js'), { rng } = require('./noise.js');
const { shade } = require('../run-duel/engine/thud.js');
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), WET = 175 / 1400;   // 湿面那张比原图小几倍
/* 雨点落在水里的地方，城里那盏灯，都是原图上的像素 */
const DROPS = [[380, 1470, 1.2], [860, 1560, 1], [620, 1650, 1.3], [1080, 1450, .8]], LAMP = [238, 565, 74], DUST = 16;
const TILE = [360, 180], FADE = 170;   // FADE：压暗的那一层从地平线往下这么多像素才到底，直着切一刀会看见一条横线
function createPic(make) {
  let faces = [], mlow = null, hard = null, lit = [], warm = [], cast = null, mir = null, soft = null, dusk = null, F = null, fk = '';
  /* 倒影不必每帧重画：样子没变就用上一张，变了也隔 ms 毫秒才重画一次；贴在哪每帧照算，跟得上。换画布在手机上最贵。o.at 上次画的时刻（秒） */
  const due = (o, key, t, ms) => !(o && o.key && (o.ok === key || t > o.at && t - o.at < ms / 1000)), done = (o, key, t) => { o.key = '1'; o.ok = key; o.at = t; };
  const cv = (o, w, h) => { w = Math.max(1, Math.ceil(w)); h = Math.max(1, Math.ceil(h)); if (!o) { const c = make(w, h); o = { c, x: c.getContext('2d'), key: '' }; } else if (o.c.width !== w || o.c.height !== h) { o.c.width = w; o.c.height = h; o.key = ''; } return o; };
  const geo = (v) => { const k = v.w + '|' + v.h + '|' + v.hor.toFixed(1); if (k !== fk) { fk = k; F = fit(v.w, v.h, v.hor); } return F; };
  const blob = () => { if (soft) return soft.c; soft = cv(null, 64, 64); const g = soft.x.createRadialGradient(32, 32, 0, 32, 32, 32); [[0, 1], [.3, .8], [.6, .32], [.82, .08], [1, 0]].forEach(([p, a]) => g.addColorStop(p, 'rgba(0,0,0,' + a + ')')); soft.x.fillStyle = g; soft.x.fillRect(0, 0, 64, 64); return soft.c; };
  /* 被骰子照亮的那片路：拿场景图自己的纹理按金光提亮，边上化开，一层一张，跟着那一层错开。只在台上静着的时候做一次。imgs：[中, 近] */
  function gild(v, T, q, imgs) {
    lit.forEach(o => { o.c.width = o.c.height = 1; }); lit = []; const set = setOf(T.look, T.pal), f = geo(v), g = T.sunAt.gold, r = q.r / f.z, bx = (q.x - f.x) / f.z, by = (q.y - f.y) / f.z, x0 = Math.max(0, bx - r * 2.8), x1 = Math.min(1400, bx + r * 4.6), W = x1 - x0;   // 光圈就这么宽，外面全透明，不带着
    imgs.forEach((im, i) => {
      const [ly, lh] = set.layers[i + 1], y0 = Math.max(ly, by - r * .9), H = Math.min(ly + lh, by + r * 8.34) - y0; if (H < 8) return; const k = Math.min(1, 1300 / H), o = cv(null, W * k, H * k), t = cv(null, W * k, H * k), put = s => s.drawImage(im, x0, y0 - ly, W, H, 0, 0, o.c.width, o.c.height);
      put(t.x); t.x.globalCompositeOperation = 'multiply'; t.x.fillStyle = rgba(g, 1); t.x.fillRect(0, 0, o.c.width, o.c.height); t.x.globalCompositeOperation = 'destination-in'; put(t.x);
      put(o.x); o.x.globalCompositeOperation = 'lighter'; o.x.drawImage(t.c, 0, 0); o.x.globalCompositeOperation = 'destination-in'; put(o.x); t.c.width = t.c.height = 1;
      o.x.setTransform(k, 0, 0, k * 1.55, 0, 0); const cx = bx + r * .9 - x0, cy = (by + r * 2.6 - y0) / 1.55, m = o.x.createRadialGradient(cx, cy, 0, cx, cy, r * 3.7); [[0, 1], [.45, .92], [.72, .5], [.9, .12], [1, 0]].forEach(([p, a]) => m.addColorStop(p, 'rgba(0,0,0,' + a + ')')); o.x.fillStyle = m; o.x.fillRect(0, 0, W, H); lit.push({ ...o, i: i + 1, x0, y0, W, H });
    });
  }
  function shine(x, v, T, eye, a) { const f = geo(v), set = setOf(T.look, T.pal); lit.forEach(o => { const g = drift(set, o.i, f, eye); x.globalAlpha = a; x.drawImage(o.c, (f.x + o.x0 * f.z - f.cx) * g.k + f.cx + g.x, (f.y + o.y0 * f.z - f.hor) * g.k + f.hor, o.W * f.z * g.k, o.H * f.z * g.k); }); x.globalAlpha = 1; }
  /* 骰子照出来的光，一种颜色做一次 */
  const lamp = (c, i = 0) => {
    const k = c.join(), o = warm[i]; if (o && o.key === k) return o; const n = warm[i] = cv(o, TILE[0], TILE[1]); n.key = k; const s = n.x, [W, H] = TILE, r = rng(5); s.globalCompositeOperation = 'source-over'; s.clearRect(0, 0, W, H);
    s.save(); s.translate(W / 2, H / 2); s.scale(1, H / W); const g = s.createRadialGradient(0, 0, 0, 0, 0, W / 2); [[0, .5], [.2, .34], [.42, .14], [.65, .035], [.85, .006], [1, 0]].forEach(([p, a]) => g.addColorStop(p, rgba(c, i ? a * .3 : a))); s.fillStyle = g; s.fillRect(-W / 2, -W / 2, W, W); s.restore();
    for (let j = i ? 5200 : 1500; j; j--) { const X = r() * W, Y = r() * H, u = Math.hypot((X / W - .5) * 2, (Y / H - .5) * 2), al = Math.pow(clamp(1 - u, 0, 1), 1.5) * r(); if (al < .04) continue; s.fillStyle = rgba(c.map(n => Math.round(n + (255 - n) * .45)), Math.min(.8, al)); s.fillRect(X, Y, .7 + r() * (i ? 2.6 : 1.5), i ? .4 + r() * .5 : .5 + r() * .6); }
    return n;
  };
  /* 只留湿的地方：o 这块小画布的左上角在屏上 (X, Y)，一格屏幕像素画 k */
  function cut(o, wet, v, T, eye, X, Y, k) { const s = o.x, z = geo(v), g = drift(setOf(T.look, T.pal), 1, z, eye), w = z.z / WET * g.k; s.setTransform(k, 0, 0, k, 0, 0); s.globalAlpha = 1; s.globalCompositeOperation = 'destination-in'; s.drawImage(wet, (z.x - z.cx) * g.k + z.cx + g.x - X, (z.y - z.hor) * g.k + z.hor - Y, wet.width * w, wet.height * w); s.globalCompositeOperation = 'source-over'; }
  /* 粗石砖上的：不像镜子。先缩得很小再竖着拉开，糊成一片颜色，砖缝把它打断，越往下越散 */
  function smear(x, low, src, wet, v, T, eye, X, Y, w, h, t, a) {
    const k = 1; if (src) { low = cv(low, w * k, h * k); const s = low.x; s.setTransform(1, 0, 0, 1, 0, 0); s.globalCompositeOperation = 'source-over'; s.clearRect(0, 0, low.c.width, low.c.height); s.imageSmoothingEnabled = true;
    const n = 26; for (let i = 0; i < n; i++) { const u = i / n, b0 = Math.round(u * low.c.height), b1 = Math.round((i + 1) / n * low.c.height), e = (Math.sin(i * 12.99) * 43758.5 % 1) * w * .05 * (.3 + u) + Math.sin(u * 17 + t * .8) * w * .008; s.globalAlpha = Math.pow(1 - u, .9) * (.72 + .28 * Math.abs(Math.sin(i * 7.3))); s.drawImage(src, 0, u * src.height, src.width, src.height / n, e - w * .04 * u, b0, w * (1 + .08 * u), b1 - b0); }
    if (wet) cut(low, wet, v, T, eye, X, Y, k); } x.globalAlpha = a; x.drawImage(low.c, X, Y, w, h); x.globalAlpha = 1; return low;
  }
  /* 水里那一颗：照它现在的朝向把二十面体倒过来画，亮着的那一面写数；画得小，自己就软了 */
  function glass(x, v, T, q, wet, sc, t, eye, a, id) {
    const r = q.r, S = r * 2.5, h = q.y - q.cy, top = q.y + h - S / 2; if (top > v.h) return; const old = faces[id], key = [q.q.map(n => Math.round(n * 50)), q.n, q.t, q.c, q.ink, Math.round(q.lit * 12), Math.round(r), Math.round(q.x / 2), Math.round(q.y / 2), T.key, wet.width].join(), draw = due(old, key, t, 50);
    if (!draw) { put(old); return; } const k = T.smear ? 7 / r : Math.min(sc, .62), n = Math.ceil(S * k), face = faces[id] = cv(old, n, n), s = face.x; done(face, key, t); const P = VX.map(p => qv(q.q, p)), at = (p) => [S / 2 + p[0] * r * .98, S / 2 + p[1] * r * .98], c = q.c;
    s.setTransform(1, 0, 0, 1, 0, 0); s.globalCompositeOperation = 'source-over'; s.globalAlpha = 1; s.clearRect(0, 0, n, n); s.setTransform(k, 0, 0, k, 0, 0);
    FC.forEach((f) => { const m = qv(q.q, f.n), z = m[2]; if (z < .02) return; const l = 16 + 52 * clamp(m[1] * .7 - m[0] * .25 + z * .25, 0, 1); s.beginPath(); f.v.forEach((i, j) => { const p = at(P[i]); if (j) s.lineTo(p[0], p[1]); else s.moveTo(p[0], p[1]); }); s.closePath(); s.fillStyle = rgba([l, l, l + 3].map(Math.round), 1); s.fill(); s.lineWidth = r * .03; s.strokeStyle = rgba(c.map(n => Math.round(n * .55 + 70)), .3 + .4 * q.lit); s.stroke(); });
    if (q.ink) FC.forEach((f) => { const m = qv(q.q, f.n); if (f.num === q.n || m[2] < .18) return; const u = qv(q.q, f.up), e = crs(u, m), p = at(m.map(n => n * .78)); s.save(); s.transform(e[0], e[1], -u[0], -u[1], p[0], p[1]); s.font = `700 ${Math.round(r * .4)}px sans-serif`; s.textAlign = 'center'; s.textBaseline = 'middle'; s.fillStyle = rgba(q.ink, .75); s.fillText(String(f.num), 0, 0); s.restore(); });
    const f = NUMF[q.n]; if (f && q.lit > .05) { const m = qv(q.q, f.n), u = qv(q.q, f.up), e = crs(u, m), p = at(m.map(n => n * .78)), g = s.createRadialGradient(p[0], p[1], 0, p[0], p[1], r * .7); g.addColorStop(0, rgba(c, .55 * q.lit)); g.addColorStop(1, rgba(c, 0)); s.globalCompositeOperation = 'source-atop'; s.fillStyle = g; s.fillRect(0, 0, S, S); s.save(); s.transform(e[0], e[1], -u[0], -u[1], p[0], p[1]); s.font = `800 ${Math.round(r * .66)}px sans-serif`; s.textAlign = 'center'; s.textBaseline = 'middle'; s.fillStyle = rgba(c.map(n => Math.round(n + (255 - n) * .4)), Math.min(1, q.lit * 1.3)); s.fillText(String(q.t || q.n), 0, 0); s.restore(); }
    if (!T.smear) cut(face, wet, v, T, eye, q.x - S / 2, top, k); put(face, 1);
    function put(face, now) { const n = face.c.width, k = n / S; if (T.smear) { face.low = smear(x, face.low, now && face.c, wet, v, T, eye, q.x - S / 2, top + S * .06, S, S * 1.5, t, a * T.wet * .9 * (.3 + .7 * q.lit) / (1 + q.up * .16)); return; }
    /* 一条一条贴，水面轻轻晃 */
    const N = 18; for (let i = 0; i < N; i++) { const b0 = Math.round(i / N * n), b1 = Math.round((i + 1) / N * n), u = i / N; x.globalAlpha = a * T.wet * (1 - u * .55) / (1 + q.up * .16) * (.55 + .45 * q.lit); x.drawImage(face.c, 0, b0, n, b1 - b0, q.x - S / 2 + (Math.sin(u * 21 + t * 1.6) * u * .035 + Math.sin(i * 2.4 + t * 31) * (q.brk || 0) * .3) * r, top + b0 / k, S, (b1 - b0) / k); } }
  }
  /* 侧光拖出来的长影子：贴着地一头宽一头远，从 (X, y) 往光走的方向倒。R 影子半宽、H 东西多高，都是屏幕像素；c 影子的颜色 */
  const trail = (x, v, T, X, y, R, H, a) => {
    const s = T.sunAt, d = dOfY(v, y), U = pxAt(v, d), len = s.long * H / U, d1 = Math.max(6, d + s.d * len), X1 = v.w / 2 + ((X - v.w / 2) / U + s.x * len) * pxAt(v, d1), y1 = yOfD(v, d1);
    if (!hard || hard.key !== T.key) { hard = cv(hard, 128, 64); hard.key = T.key; const q = hard.x, c = T.light ? T.shade : [0, 0, 0]; q.clearRect(0, 0, 128, 64); q.save(); q.translate(64, 32); q.scale(2, 1); const g = q.createRadialGradient(0, 0, 0, 0, 0, 31); [[0, 1], [.68, .95], [.82, .66], [.93, .2], [1, 0]].forEach(([p, k]) => g.addColorStop(p, rgba(c, k))); q.fillStyle = g; q.fillRect(-32, -32, 64, 64); q.restore(); q.globalCompositeOperation = 'destination-in'; const l = q.createLinearGradient(0, 0, 128, 0); l.addColorStop(0, 'rgba(0,0,0,1)'); l.addColorStop(.6, 'rgba(0,0,0,.95)'); l.addColorStop(1, 'rgba(0,0,0,.62)'); q.fillStyle = l; q.fillRect(0, 0, 128, 64); q.globalCompositeOperation = 'source-over'; }
    const ex = X1 - X, ey = y1 - y, W = R * EYE / d * 1.5; x.save(); x.globalAlpha = a; x.transform(ex, ey, 0, W, X, y); x.drawImage(hard.c, -.2, -1, 1.2, 2); x.restore();
  };
  const spot = (x, X, y, rx, ry, a) => { if (a <= .004) return; x.globalAlpha = a; x.drawImage(blob(), X - rx, y - ry, rx * 2, ry * 2); };
  return {
    /* 先铺照亮的路，影子和倒影再画在它上面 */
    shine(x, v, T, list, eye, a) { const q = lit.length && list.find(d => d.main); if (q) shine(x, v, T, eye, a * Math.min(1, q.lit * 1.35)); },
    gild, get gilt() { return lit.length > 0; },
    /* 宠物踩在地上。p：脚在屏上哪、身高 tall、离地 up（几个身高）；q：地上 {X, d}；m：它这一刻画好的那张 {c, k, w, h, fy, key} */
    tread(x, v, T, p, q, m, a) {
      const sun = T.sunAt, U = pxAt(v, q.d), lift = clamp(1 - p.up * 1.6, 0, 1), t = p.tall;
      /* 顺着光倒下去的那一条：身子的轮廓压黑，越到头越淡。画得小再放大，边自然是软的 */
      if (sun.low) trail(x, v, T, p.x, p.y - t * .02, t * .3, t * .8, a * sun.a * (.35 + .65 * lift));
      else if (m && sun.a) {
        const h = sun.soft, k = h / m.h, w = m.w * k; cast = cv(cast, w, h); const key = m.key + '|' + sun.a; if (cast.key !== key) { cast.key = key; const s = cast.x; s.setTransform(1, 0, 0, 1, 0, 0); s.globalCompositeOperation = 'copy'; s.drawImage(m.c, 0, 0, w, h); s.globalCompositeOperation = 'source-in'; const g = s.createLinearGradient(0, m.fy * k, 0, 0); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(.55, 'rgba(0,0,0,.45)'); g.addColorStop(1, 'rgba(0,0,0,0)'); s.fillStyle = g; s.fillRect(0, 0, w, h); s.globalCompositeOperation = 'source-over'; }
        const len = sun.long * t / U, d1 = Math.max(6, q.d + sun.d * len), ex = v.w / 2 + (q.X + sun.x * len) * pxAt(v, d1) - p.x, ey = yOfD(v, d1) - yOfD(v, q.d);
        x.save(); x.globalAlpha = a * sun.a * (.35 + .65 * lift); x.transform(1, 0, -ex / t, -ey / t, p.x, p.y); x.drawImage(cast.c, -m.w / 2, -m.fy, m.w, m.h); x.restore();
      }
      /* 脚底：一大片淡的，两只脚各一小块实的，贴着脚边一道最黑的 */
      const y = p.y - t * .008; spot(x, p.x, y, t * .56, t * .125, a * .5 * (.3 + .7 * lift)); [-1, 1].forEach(s => spot(x, p.x + s * t * .16, y, t * .2, t * .045, a * .85 * lift)); spot(x, p.x, y, t * .36, t * .036, a * .8 * lift); x.globalAlpha = 1;
    },
    /* 摆着的东西站在地上：q 地上 {X, d}，rx 半宽、h 多高（地面长度）。底边贴着地一道最黑的，外面一圈软的，再顺着主光倒下去一条 */
    stand(x, v, T, q, rx, h, a) {
      const s = T.sunAt, U = pxAt(v, q.d), X = v.w / 2 + q.X * U, y = yOfD(v, q.d), R = rx * U, flat = EYE / q.d, k = Math.min(1, a * 2);
      trail(x, v, T, X, y, R * .8, h * U, k * s.a); spot(x, X + s.x * R * .15, y, R * 1.5, R * flat * .7, k * .55); spot(x, X, y, R * 1.12, R * flat * .32, k * .9); x.globalAlpha = 1;
    },
    /* 湿地上的倒影：越往远越淡，边上轻轻晃，只留在湿的地方。wet：湿面那张，没到就淡一点整块画 */
    mirror(x, v, T, r, up, m, wet, sc, t, eye, a) {
      const f = geo(v), top = Math.min(r.tall * 1.12, v.h - r.y), k = T.smear ? 15 / r.tall : Math.min(sc, 1.25), w = m.w, y0 = r.y + up * r.tall, al0 = a * T.wet * (wet ? 1 : .4), key = [m.key, T.key, !!wet, Math.round(r.tall), Math.round(r.x), Math.round(y0)].join(); if (top < 4) return;
      const put = now => { if (T.smear) mlow = smear(x, mlow, now && mir.c, wet, v, T, eye, r.x - w / 2, y0, w, top * 1.25, t, al0); else { x.globalAlpha = al0; x.drawImage(mir.c, r.x - w / 2, y0, w, top); x.globalAlpha = 1; } };
      if (!due(mir, key, t, 66)) { put(); return; } mir = cv(mir, w * k, top * k); const s = mir.x, n = T.smear ? 15 : 30; s.setTransform(1, 0, 0, 1, 0, 0); s.globalCompositeOperation = 'source-over'; s.globalAlpha = 1; s.clearRect(0, 0, mir.c.width, mir.c.height); s.setTransform(k, 0, 0, k, 0, 0);
      /* 一条一条倒着贴，每条正好落在整像素上，不叠也不留缝；越往下晃得越开 */
      s.setTransform(1, 0, 0, 1, 0, 0); const rows = mir.c.height; for (let i = 0; i < n; i++) { const b0 = Math.round(i / n * rows), b1 = Math.round((i + 1) / n * rows), hh = b1 - b0, u = (b0 + b1) / 2 / k / r.tall, al = Math.pow(clamp(1 - u * .86, 0, 1), 1.25), sy = (m.fy - b1 / k) * m.k, sh = hh / k * m.k; if (al < .01 || hh < 1 || sy < 0) continue; const dx = (Math.sin(u * 44 + t * 1.5) * .009 + Math.sin(u * 91 - t * 1.1) * .004) * u * r.tall * k; s.globalAlpha = al; s.setTransform(1, 0, 0, -1, dx, b1); s.drawImage(m.c, 0, sy, m.w * m.k, sh, 0, 0, w * k, hh); }
      s.setTransform(k, 0, 0, k, 0, 0); s.globalAlpha = .14; s.globalCompositeOperation = 'source-atop'; s.fillStyle = '#000'; s.fillRect(0, 0, w, top);   /* ds-ok 水里比岸上暗 */
      if (wet && !T.smear) cut(mir, wet, v, T, eye, r.x - w / 2, y0, k);
      done(mir, key, t); put(1);
    },
    /* 骰子压在地上。q：{ x, y 贴地那一点在屏上, r 半径, up 离地几个半径, lit 自己多亮 0～1, c 光的颜色, q 朝向, n 亮着的那一面, k 骰子收走时淡到几成，不给是 1 } */
    dice(x, v, T, list, wet, sc, t, eye, all) {
      list.forEach((q, id) => {
        const a = all * (q.k == null ? 1 : q.k); if (a <= 0) return;
        const S = shade(q.up / 2), f = S.core, d = dOfY(v, q.y), flat = EYE / d, r = q.r, s = T.sunAt, low = Math.pow(f, .32);
        /* 光：摊在地上的一片。一层软的打底，一层照在石子尖上的碎亮点，往人这边拖得长一点 */
        if (q.lit > .02) { const w = lamp(q.c), W = r * 6.4, up = r * 1.5 * (.5 + flat), dn = r * 3.4 * (.5 + flat); x.globalAlpha = a * q.lit * (.4 + .6 * low); x.drawImage(w.c, 0, 0, TILE[0], TILE[1] / 2, q.x - W / 2, q.y - up, W, up); x.drawImage(w.c, 0, TILE[1] / 2, TILE[0], TILE[1] / 2, q.x - W / 2, q.y, W, dn);
          /* 湿地、粗石子往人这边反的一大片：宽、长、淡，颜色是主光的，中心往外偏 */
          if (s.far && !lit.length) { const g = lamp(s.gold, 1), R = r * 7.4; x.globalAlpha = a * q.lit * s.far * (.4 + .6 * low); x.drawImage(g.c, 0, 0, TILE[0], TILE[1], q.x + r * 1.3 - R / 2, q.y - r * 1.6, R, r * 9.8); } }
        if (wet && T.wet) glass(x, v, T, q, wet, sc, t, eye, a, id);
        /* 影：顺着主光歪出去一片软的，外面一圈，贴着地那一圈又黑又窄 */
        if (s.low) trail(x, v, T, q.x, q.y - r * .12, r * .82, r * 1.55, a * s.a * low); else spot(x, q.x + s.x * r * .75, q.y - s.d * r * flat * .75, r * 1.45, r * 1.45 * flat * .8, a * s.a * .9 * low); spot(x, q.x, q.y - r * .05, r * 1.12, r * .5 * (.55 + flat), a * .55 * low); spot(x, q.x, q.y - r * .1, r * .74, r * .3 * (.5 + flat), a * .95 * f);
        /* 离了地：跟高度走的那一块，顺着光挪开，越高越大越淡（run-duel/engine/thud.js 的 shade） */
        const K = r * S.size * (1.12 + .35 * S.soft); spot(x, q.x + s.x * r * S.off, q.y - s.d * r * flat * S.off, K, K * flat, a * .8 * Math.pow(S.ink, .4) * (1 - low));
      });
      x.globalAlpha = 1;
    },
    damp(v, T, wet, eye, X, Y) {
      const z = geo(v), g = drift(setOf(T.look, T.pal), 1, z, eye), w = z.z / WET * g.k, px = (X - (z.x - z.cx) * g.k - z.cx - g.x) / w, py = (Y - (z.y - z.hor) * g.k - z.hor) / w; if (px < 0 || py < 0 || px >= wet.width || py >= wet.height) return 0;
      try { const s = make(1, 1).getContext('2d'); s.drawImage(wet, Math.floor(px), Math.floor(py), 1, 1, 0, 0, 1, 1); return s.getImageData(0, 0, 1, 1).data[3] / 255; } catch (e) { return 0; }
    },
    /* 快停的时候灯慢慢收到骰子周围：四边压暗一点。g 0～1，X、Y 骰子脚下 */
    gather(x, v, X, Y, r, g, a) {
      if (g < .01) return; const top = v.hor, h = v.h - top, k = 1 / 6, key = [v.w, v.h, top, X, Y, r].map(Math.round).join(); dusk = cv(dusk, v.w * k, h * k);
      if (dusk.key !== key) {
        dusk.key = key; const s = dusk.x, W = dusk.c.width, D = dusk.c.height, R = Math.max(v.w, v.h) * .75, w = s.createRadialGradient(X, Y - top, r * 1.6, X, Y - top, R), m = s.createLinearGradient(0, 0, 0, FADE);
        w.addColorStop(0, 'rgba(0,0,0,0)'); w.addColorStop(.35, 'rgba(0,0,0,.17)'); w.addColorStop(1, 'rgba(0,0,0,.34)'); [0, .04, .16, .5, .84, .96, 1].forEach((p, i) => m.addColorStop(i / 6, `rgba(0,0,0,${p})`));
        s.setTransform(1, 0, 0, 1, 0, 0); s.clearRect(0, 0, W, D); s.setTransform(W / v.w, 0, 0, D / h, 0, 0); s.globalCompositeOperation = 'source-over'; s.fillStyle = w; s.fillRect(0, 0, v.w, h); s.globalCompositeOperation = 'destination-in'; s.fillStyle = m; s.fillRect(0, 0, v.w, h); s.globalCompositeOperation = 'source-over';
      }
      x.globalAlpha = a * g; x.imageSmoothingEnabled = true; x.drawImage(dusk.c, 0, top, v.w, h); x.globalAlpha = 1;
    },
    /* 每套只留一样动的：末世水里几圈涟漪，城市一盏灯慢慢明暗，星尘贴着地飘的几粒薄尘 */
    live(x, v, T, t, a) {
      const f = geo(v), X = n => f.x + n * f.z, Y = n => f.y + n * f.z;
      if (T.live === 'rain') DROPS.forEach(([dx, dy, k], i) => { const u = (t / 11 + i * .27) % 1 * 4.6; if (u >= 1) return; const y = Y(dy), d = dOfY(v, y), U = pxAt(v, d), al = a * .5 * Math.pow(1 - u, 1.6) * Math.min(1, u * 8); [1, .68, .4].forEach((q, j) => { const R = (.12 + u * .95) * k * q * U; if (R < 1) return; const ry = R * EYE / d; x.lineWidth = Math.max(.5, .9 - u * .4); x.globalAlpha = al * (1 - j * .25); x.strokeStyle = rgba(T.lit, 1); x.beginPath(); x.ellipse(X(dx), y, R, ry, 0, 0, 6.2832); x.stroke(); x.globalAlpha = al * .8; x.strokeStyle = 'rgba(0,0,0,1)'; x.beginPath(); x.ellipse(X(dx), y + .9, R, ry, 0, .1, 3.04); x.stroke(); }); });
      if (T.live === 'lamp') { const [lx, ly, r] = LAMP, R = r * f.z, u = .5 + .5 * Math.sin(t * .9) * Math.sin(t * .37 + 1), g = x.createRadialGradient(X(lx), Y(ly), 0, X(lx), Y(ly), R); g.addColorStop(0, rgba(T.lit, .34)); g.addColorStop(.45, rgba(T.lit, .16)); g.addColorStop(1, rgba(T.lit, 0)); x.globalAlpha = a * u; x.fillStyle = g; x.fillRect(X(lx) - R, Y(ly) - R, R * 2, R * 2); }
      if (T.live === 'dust') { x.fillStyle = rgba(T.lit, 1); for (let i = 0; i < DUST; i++) { const h = i * .618 % 1, k = .35 + h * .65, u = (i * .377 + t * .006 * k) % 1, y = v.hor + (v.h - v.hor) * (.03 + .55 * h * h) + Math.sin(t * .3 + i * 2.1) * 5 * k; x.globalAlpha = a * .3 * k * Math.sin(u * Math.PI) * (.6 + .4 * Math.sin(t * .7 + i)); x.beginPath(); x.arc(u * v.w * 1.1 - v.w * .05, y, .5 + .9 * h, 0, 6.2832); x.fill(); } }
      x.globalAlpha = 1;
    },
    free() { lit.forEach(o => { o.c.width = o.c.height = 1; }); lit = []; warm.forEach(o => { if (o) o.c.width = o.c.height = 1; }); warm = []; faces.concat(faces.map(o => o && o.low)).forEach(o => { if (o) o.c.width = o.c.height = 1; }); faces = []; [cast, mir, soft, dusk, mlow, hard].forEach(o => { if (o) o.c.width = o.c.height = 1; }); cast = mir = soft = dusk = mlow = hard = null; }
  };
}
module.exports = { createPic, S0 };
