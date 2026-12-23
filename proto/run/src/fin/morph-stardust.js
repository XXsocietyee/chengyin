/* 星尘。进：票从左下角碎成星尘，被一股风带成一条星河，再收拢成故事的第一行字；最后一格就是故事页的底和那行字。
   出：护照一合上就碎，星尘直接落成票夹里那张盖过章的票，散和聚叠着走，中间不停。【F5b】 */
/* 故事页打开时的样子，星尘和末世都接到它上面：底用故事页自己的 World 画一帧，字用故事页自己的排版量。
   → {bg 一屏大的底, el 第一行字（真的 DOM，默认看不见）, cs 每个字 {c,x,y,w,h}（y 是基线）, font, px 字号, light} */
MORPH.page = async (root, c) => {
  const W = c.W, H = c.H, D = Math.min(2, 1365 / H), ch = (S.route && S.route[0]) || S.g.chapters[0], b = (ch.blocks || []).find(q => (q.k === 'text' || q.k === 'optional') && String(q.text).trim()), txt = b ? String(b.text).split(/\n+/).map(t => t.trim()).filter(Boolean)[0] : S.g.name;
  const w = new World(h('canvas'), S.fam, {img: ch.img || S.g.cover, mode: 'read', chapter: 0}), bg = h('canvas', {width: Math.round(W * D), height: Math.round(H * D)}), x = bg.getContext('2d'), light = !!(PAL_LIGHT[S.fam] || {})[S.pal];
  /* 不要流星、不打闪：先画一次把天气建好，再画打开那一刻的 */
  w.nextShoot = 1e9; w.dt = .001; w.t = 0; w.draw(); w.flashAt = w.glowAt = 1e9; w.t = performance.now() / 1000 + 3; w.draw(); x.drawImage(w.cv, 0, 0, bg.width, bg.height);
  if (S.fam === 'stardust') { const r = rng(13), kx = W / 390, ky = H / 844; x.setTransform(D * kx, 0, 0, D * ky, 0, 0); for (let i = 0; i < 14; i++) { const z = .2 + r() * .8, X = r() * 390, Y = r() * 844; r(); r(); r(); r(); const s = dotSprite(.7 + z * 1.9, light ? '70,72,96' : '255,248,232'), a = s.width / 2; x.globalAlpha = .35 + z * .5; x.drawImage(s, X - a / 2, Y - a / 2, a, a); } x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; }
  const ln = h('p', {class: 'ln'}); if (b && b.who) ln.append(h('span', {class: 'who', text: b.who})); const tn = document.createTextNode(txt); ln.append(tn);
  const el = h('div', {class: 'mo-pg', 'aria-hidden': 'true'}, h('div', {class: 'rd'}, h('div', {class: 'rd__in'}, h('div', {class: 'chh'}, h('div', {class: 'chh__k', text: '第' + chapterNo(0) + '章 · ' + S.g.name}), h('div', {class: 'chh__t', text: ch.name})), h('div', {class: 'grp'}, ln)))); root.append(el);
  const cs = getComputedStyle(ln), font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; try { await document.fonts.load(font, txt); await document.fonts.load('28px Rub', txt); } catch (_) {}
  /* 只取排出来的第一行；同一段后面的行和页上别的东西一起出来 */
  const P0 = ph().getBoundingClientRect(), z = P0.width / ph().offsetWidth, g = document.createRange(), m = h('canvas').getContext('2d'), out = []; m.font = font; const fm = m.measureText('国'), as = fm.fontBoundingBoxAscent / (fm.fontBoundingBoxAscent + fm.fontBoundingBoxDescent); let top = null, n = 0;
  for (let i = 0; i < txt.length; i++) { g.setStart(tn, i); g.setEnd(tn, i + 1); const q = g.getBoundingClientRect(), y = (q.top - P0.top) / z, hh = q.height / z; if (top == null) top = y; if (y > top + hh * .6) break; n = i + 1; if (txt[i].trim()) out.push({c: txt[i], x: (q.left - P0.left) / z, y: y + hh * as, w: q.width / z, h: hh}); }
  if (n < txt.length) { const rest = tn.splitText(n), s = h('span', {class: 'rest'}); rest.replaceWith(s); s.append(rest); }
  /* 星尘的故事页，靠下的行本来就淡一点、低一点（矮屏才碰得到） */
  if (S.fam === 'stardust' && out.length) { const mid = top + out[0].h / 2, t = clamp((mid - H * .56) / (H * .36), 0, 1); if (t > 0) { ln.style.transform = `translate3d(0,${(t * 34).toFixed(1)}px,0) scale(${(1 - t * .1).toFixed(3)})`; el.style.setProperty('--o', 1 - t * t); el._o = 1 - t * t; out.forEach(q => { q.y += t * 34; }); } }
  el.style.opacity = 0; return {bg, el, cs: out, font, px: parseFloat(cs.fontSize), color: cs.color, light, D, show(v) { el.style.opacity = (v * (el._o || 1)).toFixed(3); }};
};
MORPH.of.stardust = {ms: 2900, hold: .5,
  /* 票切成小格，每格一颗星；src 是另一张图（护照），格子一一对应 */
  async grid(root, T, c, done, wl, src, R0) {
    const D = Math.min(2, 1365 / c.H), k = c.hand.ticket, Z = 7, nx = Math.ceil(k.w / Z), ny = Math.ceil(k.h / Z), r = rng(T.seed + 77), light = !done && !!(PAL_LIGHT.stardust || {})[T.pal], cv = h('canvas', {class: 'mo-cv', width: Math.round(c.W * D), height: Math.round(c.H * D)}), x = cv.getContext('2d'), face = await MORPH.face(T, k.w, k.h, D, done, wl);
    const tiny = im => { const s = h('canvas', {width: nx, height: ny}), y = s.getContext('2d', {willReadFrequently: true}); y.imageSmoothingQuality = 'high'; y.drawImage(im, 0, 0, nx, ny); return y.getImageData(0, 0, nx, ny).data; }, a = tiny(face), b = src && tiny(src);
    /* 颜色归成几档，画的时候少换笔 */
    const col = (d, q, z) => { let [R, G, B] = [d[q], d[q + 1], d[q + 2]]; const up = (130 + 125 * z) / Math.max(R, G, B, 46), f = v => (Math.round(v / 24) * 24) | 0; return light ? `rgb(${f(R * .5)},${f(G * .5)},${f(B * .58)})` : `rgb(${Math.min(255, f(R * up * .72 + 66))},${Math.min(255, f(G * up * .72 + 68))},${Math.min(255, f(B * up * .72 + 78))})`; };
    const P = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = (j * nx + i) * 4, z = r(), e = {i, j, x: k.x + (i + .5) * Z, y: k.y + (j + .5) * Z, f: (1 - j / ny) * .62 + i / nx * .38, z, n: r(), a: r() * 6.283, g: (r() + r() + r()) / 1.5 - 1, col: col(a, q, z), col2: b && col(b, q, z), on: 0}; if (R0) { e.bx = R0.x + (i + .5) / nx * R0.w; e.by = R0.y + (j + .5) / ny * R0.h; } P.push(e); }
    const glow = (() => { const g = h('canvas', {width: 48, height: 48}), y = g.getContext('2d'), q = y.createRadialGradient(24, 24, 0, 24, 24, 24), w = light ? '20,24,36' : '255,250,240'; q.addColorStop(0, `rgba(${w},1)`); q.addColorStop(.1, `rgba(${w},.7)`); q.addColorStop(.35, `rgba(${w},.14)`); q.addColorStop(1, `rgba(${w},0)`); y.fillStyle = q; y.fillRect(0, 0, 48, 48); return g; })();
    /* 还没碎（或已经落好）的格子，一行一行连着贴原图 */
    const tiles = (im, X, Y, w, hh, rad, on) => { const cw = w / (k.w / Z), chh = hh / (k.h / Z), sx = im.width / w, sy = im.height / hh; x.save(); rrect(x, X, Y, w, hh, rad); x.clip(); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { if (!on(P[j * nx + i])) continue; let n = i; while (n + 1 < nx && on(P[j * nx + n + 1])) n++; const a = i * cw, q = Math.min(w, (n + 1) * cw) - a, b = j * chh, e = Math.min(hh, b + chh) - b; if (q > 0 && e > 0) x.drawImage(im, a * sx, b * sy, q * sx, e * sy, X + a, Y + b, q + .4, e + .4); i = n; } x.restore(); };
    const dot = (X, Y, z, a, f) => { x.globalAlpha = a; if (x._f !== f) x.fillStyle = x._f = f; if (z < 2.2) x.fillRect(X - z / 2, Y - z / 2, z, z); else { x.beginPath(); x.arc(X, Y, z / 2, 0, 6.3); x.fill(); } };
    return {cv, x, D, k, Z, P, face, glow, tiles, dot, light, r};
  },
  async build(root, T, c, w) {
    const {seg, mix, E} = FIN, W = c.W, H = c.H, pg = await MORPH.page(root, c), m = await this.grid(root, T, c, false, w), {x, D, P, k, Z, r} = m; root.insertBefore(m.cv, pg.el);
    /* 字的落点：把那行字放大描一遍，挑出有墨的点 */
    const Q = 4, x0 = Math.min(...pg.cs.map(q => q.x)), x1 = Math.max(...pg.cs.map(q => q.x + q.w)), y0 = pg.cs[0].y - pg.px * 1.1, tw = x1 - x0, tc = h('canvas', {width: Math.ceil(tw * Q) + 8, height: Math.ceil(pg.px * 1.6 * Q)}), y = tc.getContext('2d', {willReadFrequently: true}); y.scale(Q, Q); y.font = pg.font; pg.cs.forEach(q => y.fillText(q.c, q.x - x0, q.y - y0)); const im = y.getImageData(0, 0, tc.width, tc.height).data, ink = []; for (let b = 1; b < tc.height; b += 3) for (let a = 1; a < tc.width; a += 3) if (im[(b * tc.width + a) * 4 + 3] > 110) ink.push([x0 + a / Q, y0 + b / Q]);
    for (let i = ink.length - 1; i > 0; i--) { const j = r() * (i + 1) | 0; [ink[i], ink[j]] = [ink[j], ink[i]]; }
    /* 星河：从左下弯到右上。一半的星尘进星河，其余在路上熄掉 */
    const mid = s => H * (.80 - .56 * s) + Math.sin(s * 6.0 + .6) * H * .045, live = P.filter(p => p.n < .6), far = P.filter(p => p.n >= .6), nt = Math.min(ink.length, Math.round(live.length * .86));
    P.forEach(p => { const s = p.q = clamp(p.f * .8 + r() * .5 - .12, -.08, 1.08), wd = H * (.04 + .105 * Math.sin(clamp(s, 0, 1) * Math.PI)) * (r() < .25 ? 2.4 : 1); p.s0 = s; p.o = p.g * wd; p.s = p.f * .62 + r() * r() * .12; p.sz = .9 + p.z * p.z * 2.1; p.big = 0; p.cx = (r() - .3) * 120; p.cy = -40 - r() * 130; });
    live.forEach((p, i) => { p.t = i < nt ? ink[i % ink.length] : null; p.late = p.t ? (p.t[0] - x0) / Math.max(1, tw) * .42 + r() * .2 : 0; p.sw = (r() - .5) * 190; if (!p.t || r() < .06) p.big = 1; });
    /* 星河里的雾光：和星尘同色，提前糊好 */
    const hz = (() => { const n = 6, a = h('canvas', {width: Math.ceil(W / n), height: Math.ceil(H / n)}), q = a.getContext('2d'); P.forEach((p, i) => { if (i % 4) return; const X = p.s0 * W / n, Y = (mid(p.s0) + p.o * .5) / n, R = 7 + p.z * 8, g = q.createRadialGradient(X, Y, 0, X, Y, R), cc = p.col.slice(4, -1); g.addColorStop(0, `rgba(${cc},${m.light ? .1 : .13})`); g.addColorStop(1, `rgba(${cc},0)`); q.fillStyle = g; q.fillRect(X - R, Y - R, R * 2, R * 2); }); /* 缩小再放大两回，边就化开了 */ const b = h('canvas', {width: 13, height: 28}), y = b.getContext('2d'), o = h('canvas', {width: a.width, height: a.height}), e = o.getContext('2d'); y.imageSmoothingQuality = e.imageSmoothingQuality = 'high'; y.drawImage(a, 0, 0, 13, 28); e.drawImage(b, 0, 0, o.width, o.height); e.globalAlpha = .35; e.drawImage(a, 0, 0); return o; })();
    const txt = w.card.querySelector('.wlt-ct') || h('i'); let dr = 0, l = 0;
    return {frame(u) {
      txt.style.opacity = 1 - seg(u, 0, .1); w.card.style.opacity = u > .03 ? 0 : 1; pg.show(seg(u, .85, .95, E.io)); x.setTransform(D, 0, 0, D, 0, 0); x.clearRect(0, 0, W, H); if (u <= .03) return; x._f = '';
      const v = seg(u, .03, .5), base = seg(u, .1, .46, E.io), ga = seg(u, .5, .93), tm = dr + u * 1.6; if (base > 0) { x.globalAlpha = base; x.drawImage(pg.bg, 0, 0, W, H); }
      const hv = seg(v, .3, 1, E.io), hg = seg(ga, .05, .75, E.io); if (hv > 0 && hg < 1) { x.globalAlpha = hv * (1 - hg) * (m.light ? .2 : .3); const ky = mix(1, .25, hg), cy = mix(H * .52, pg.cs[0].y, hg); x.drawImage(hz, Math.sin(tm * .7) * 6 - 8, cy - H * .52 * ky, W + 16, H * ky); }
      x.globalAlpha = 1; if (v < .8) m.tiles(m.face, k.x, k.y, k.w, k.h, k.r, p => v < p.s);
      if (ga >= 1 && u >= 1) return;
      const fade = 1 - seg(u, .87, .96), sd = tm * .022;
      for (const p of P) { const a = seg(v, p.s, p.s + .3); if (a <= 0) continue; const lv = p.n < .6, die = lv ? 1 : 1 - seg(a, .45, 1); if (die <= .01) continue;
        const t = E.io(a), arc = Math.sin(a * Math.PI), s = p.s0 + sd * (.4 + p.z), X1 = s * W + p.cx * .1, Y1 = mid(s) + p.o + Math.sin(tm * 1.1 + p.a) * 3; let X = mix(p.x, X1, t) + p.cx * arc * .5, Y = mix(p.y, Y1, t) + p.cy * arc * .5, z = mix(a < .3 ? mix(Z, 2.4, E.out2(a / .3)) : 2.4, p.sz, seg(a, .3, .8)), al = die * (.55 + .45 * Math.sin(p.a + tm * 2.6)) * a + die * (1 - a);
        if (ga > 0) { if (p.t) { const b = seg(ga, p.late * .62, p.late * .62 + .56), e = E.io(b), q = Math.sin(b * Math.PI) * p.sw; X = mix(X, p.t[0], e) + q * .35; Y = mix(Y, p.t[1], e) - q * .5; z = mix(z, .85, e); al = mix(al, 1, e); } else al *= 1 - seg(ga, .2 + p.z * .3, .6 + p.z * .4); }
        al *= fade; if (al <= .01) continue; if (p.big && a > .5) { const g = (p.t ? 6 : 7 + p.z * 9) * (1 - (p.t ? seg(ga, .4, .9) : 0)); if (g > .5) { x.globalAlpha = al * seg(a, .5, 1) * .9; x.drawImage(m.glow, X - g, Y - g, g * 2, g * 2); } }
        m.dot(X, Y, z, al, ga > 0 && p.t && ga > p.late * .62 + .42 ? pg.color : p.col); }
      x.globalAlpha = 1; }, wait(n) { if (l) dr += Math.min(50, n - l) / 1000 * .8; l = n; }};
  },
  async out(root, T, c, w) {
    const {seg, mix, E} = FIN, b = c.hand.book, R0 = {x: b.x - b.w / 2, y: b.y - b.h / 2, w: b.w, h: b.h}, bk = BOOK.closed(T).querySelector('canvas'), m = await this.grid(root, T, c, true, w, bk, R0), {x, D, P, k, Z, r} = m, a0 = MORPH.shut(); root.append(m.cv);
    P.forEach(p => { p.s = (1 - p.f) * .42 + r() * r() * .1; p.d = .34 + r() * .12; p.cx = (r() - .5) * 150; p.cy = -30 - r() * 110; });
    return {frame(u) {
      const v = seg(u, a0 - .05, .95), on = u >= .955; w.card.style.opacity = on ? 1 : 0; x.setTransform(D, 0, 0, D, 0, 0); x.globalAlpha = 1; x.clearRect(0, 0, c.W, c.H); if (on) return; x._f = '';
      if (v < .55) m.tiles(bk, R0.x, R0.y, R0.w, R0.h, 10, p => v < p.s); m.tiles(m.face, k.x, k.y, k.w, k.h, k.r, p => v >= p.s + p.d);
      for (const p of P) { const a = seg(v, p.s, p.s + p.d); if (a <= 0 || a >= 1) continue; const t = E.io(a), arc = Math.sin(a * Math.PI), sw = arc * (p.z - .3), X = mix(p.bx, p.x, t) + p.cx * arc * .6 + sw * 26, Y = mix(p.by, p.y, t) + p.cy * arc * .6, z = mix(1.3 + p.z * 1.9, Z + .3, Math.pow(Math.abs(a * 2 - 1), 3)); if (p.n > .93) { const g = 12 * arc; x.globalAlpha = arc; x.drawImage(m.glow, X - g, Y - g, g * 2, g * 2); } m.dot(X, Y, z, 1, a < .5 ? p.col2 : p.col); }
      x.globalAlpha = 1; }};
  }};
/* 出游戏：护照在 home 的第几分之几合上（合上以前由 pass 盖在上面画） */
MORPH.shut = () => clamp(((typeof BOOK !== 'undefined' && BOOK.CLOSE || 260) - 200) / 1600, 0, .3);
function rrect(x, a, b, w, hh, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + hh, r); x.arcTo(a + w, b + hh, a, b + hh, r); x.arcTo(a, b + hh, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
