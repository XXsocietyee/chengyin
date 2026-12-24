'use strict';
// 证据表怎么画。纸本是手画格子的一张纸；末世是凿在石板上的表；星尘是一张印在相纸上的表；城市是一块屏幕。
// 坐标都是页面像素；o = {ctx, make2d, dpr, look, pal, W, y0 画布从屏幕哪一行起, H 画布多高}
const { clamp, mix, smooth, mixHex, fb, wn, lum } = require('../../q-kit/u.js');
const { colors } = require('../../q-kit/colors.js');
const { pack } = require('../../q-kit/pack.js');
const pen = require('../../q-kit/pen.js');
const { PAD } = require('./layout.js');

const MARGIN = 18;     // 成品图四周多带一点影子
/** 每套主题的用色：plate 底、ink 字、rule 线、mark 选中、bad 错 */
function palette(look, pal, dice) {
  const c = colors(look, pal, dice);
  if (look === 'paper') return Object.assign(c, { plate: c.lt ? mixHex(c.bg, '#fffdf4', 0.62) : mixHex(c.bg, '#ffffff', 0.1), mark: c.lt && lum(c.acc) < 0.2 ? '#A8321F' : Math.abs(lum(c.acc) - lum(c.bg)) < 0.16 ? c.gold : c.acc, on: c.k });   /* ds-ok 太深的色笔换成红的，和选图一样 */
  if (look === 'survival') { const S = pack(c, look, 1); return Object.assign(c, { face: S.ff, plate: c.lt ? mixHex(c.bg, '#ffffff', 0.26) : mixHex(c.bg, '#8b9390', 0.2), mark: S.hot, on: '#141819' }); }   /* ds-ok 画布里的材料色 */
  if (look === 'cyber') return Object.assign(c, { plate: '#0a0c14', k: '#dfe9f5', mark: c.neon, on: '#ffffff', wire: '#7fd4ff', rim: '#2b303c' });   /* ds-ok 一块关了灯的屏 */
  return Object.assign(c, { plate: '#0f1113', k: '#eef0ee', mark: '#f4f5f2', on: '#0f1113', rim: '#f1f0ea' });   /* ds-ok 相纸：白边、黑底 */
}
const fontOf = (c) => (z, bold) => `${bold ? 700 : c.mat === 'survival' ? 600 : 500} ${z}px ${c.face}`;

function createDraw(o) {
  const { ctx: c, look } = o;
  const C = palette(look, o.pal, o.dice);
  const font = fontOf(C);
  const stone = look === 'survival';
  const paper = look === 'paper';
  const photo = look === 'stardust';
  const neon = look === 'cyber';
  let grain = null;

  // 底纹只算一次：纸的纤维、石头的麻面、相纸的银粒
  function texture() {
    const made = o.make2d(256, 256);
    if (!made) return null;
    const im = made.ctx.createImageData(256, 256);
    for (let y = 0; y < 256; y += 1) {
      for (let x = 0; x < 256; x += 1) {
        const n = wn(x * 3, y * 3) - 0.5;
        const f = fb(x * 2, y * 2) - 0.5;
        const v = stone ? f * 0.75 + n * 0.45 : paper ? (fb(x * 2, y * 10) - 0.5) * 0.45 + n * 0.12 : n * 0.42;
        const i = (y * 256 + x) * 4;
        const w = v > 0 ? 255 : 0;
        im.data[i] = w; im.data[i + 1] = w; im.data[i + 2] = w;
        im.data[i + 3] = Math.min(255, Math.abs(v) * (stone ? 105 : paper ? 78 : 70));
      }
    }
    made.ctx.putImageData(im, 0, 0);
    return made.canvas;
  }
  const rough = (s, a) => (fb(s * 1.7 + a * 37, a * 91) - 0.5);
  // 板子的外形：纸是毛边，石头崩了角，相纸和屏幕是直的
  function outline(x, y, w, h, off) {
    c.beginPath();
    if (!paper && !stone) { const r = neon ? 9 : 2; c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); return; }
    const k = stone ? 5 : 3.4;
    const s = stone ? 13 : 5;
    for (let i = 0; i <= w; i += s) c.lineTo(x + i, y + rough(i, 1 + off) * k);
    for (let i = 0; i <= h; i += s) c.lineTo(x + w + rough(i, 2 + off) * k, y + i);
    for (let i = w; i >= 0; i -= s) c.lineTo(x + i, y + h + rough(i, 3 + off) * k);
    for (let i = h; i >= 0; i -= s) c.lineTo(x + rough(i, 4 + off) * k, y + i);
    c.closePath();
  }
  function plate(x, y, w, h) {
    const b = photo ? 7 : neon ? 5 : 0;     // 相纸的白边、屏幕的框
    c.save();
    c.shadowColor = 'rgba(0,0,0,.42)';
    c.shadowBlur = 15 * o.dpr;
    c.shadowOffsetY = 6 * o.dpr;
    c.fillStyle = b ? C.rim : C.plate;
    outline(x - b, y - b, w + b * 2, h + b * 2, 0);
    c.fill();
    c.restore();
    if (neon) { c.save(); c.strokeStyle = 'rgba(255,255,255,.2)'; c.lineWidth = 1; outline(x - b + 0.5, y - b + 0.5, w + b * 2 - 1, h + b * 2 - 1, 0); c.stroke(); c.restore(); }   /* ds-ok 框边的反光 */
    c.save();
    outline(x, y, w, h, 0);
    c.clip();
    if (b) { c.fillStyle = C.plate; c.fillRect(x, y, w, h); }
    if (photo || neon) { const q = c.createLinearGradient(x, y, x + w * 0.7, y + h); q.addColorStop(0, photo ? 'rgba(255,255,255,.16)' : 'rgba(127,212,255,.12)'); q.addColorStop(0.55, 'rgba(255,255,255,.02)'); q.addColorStop(1, 'rgba(0,0,0,.25)'); c.fillStyle = q; c.fillRect(x, y, w, h); }
    if (grain === null) grain = texture() || false;
    if (grain) { if (neon) c.globalAlpha = 0.4; for (let v = y; v < y + h; v += 256) for (let u = x; u < x + w; u += 256) c.drawImage(grain, u, v, 256, 256); c.globalAlpha = 1; }
    if (neon) { c.fillStyle = 'rgba(0,0,0,.2)'; for (let v = y; v < y + h; v += 3) c.fillRect(x, v, w, 1); }
    if (paper || stone) { outline(x, y, w, h, 0); c.strokeStyle = paper ? 'rgba(255,255,255,.55)' : 'rgba(255,255,255,.3)'; c.lineWidth = 2.4; c.stroke(); }
    c.restore();
  }
  // 一条格线
  function ruled(x0, x1, y, k, heavy) {
    if (k <= 0) return;
    const x2 = mix(x0, x1, k);
    const go = (dy) => { c.beginPath(); if (paper || stone) for (let x = x0; x <= x2; x += 9) c.lineTo(x, y + dy + rough(x, y) * (paper ? 1.7 : 1.2)); else { c.moveTo(x0, y + dy); c.lineTo(x2, y + dy); } c.stroke(); };
    c.save();
    c.lineCap = 'round';
    c.lineWidth = heavy ? 1.8 : 1;
    if (stone) { c.lineWidth = heavy ? 2.4 : 1.5; c.strokeStyle = 'rgba(255,255,255,.32)'; go(1.3); c.strokeStyle = 'rgba(0,0,0,.5)'; go(0); } else {
      c.globalAlpha *= heavy ? 0.75 : paper ? 0.34 : 0.26;
      c.strokeStyle = neon ? C.wire : C.k;
      go(0);
    }
    c.restore();
  }
  function word(t, x, y, z, bold, col, a) {
    const f = font(z, bold);
    c.save();
    c.globalAlpha *= a;
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    if (stone && col === C.k) { c.fillStyle = C.lt ? 'rgba(255,255,255,.75)' : 'rgba(0,0,0,.7)'; pen.fill(c, t, x + 0.8, y + 1, f); }   // 凿出来的字，下沿有一道亮（暗底上是一道暗）
    if (neon && a > 0.6) { c.shadowColor = col === C.k ? C.wire : col; c.shadowBlur = 5 * o.dpr; }
    c.fillStyle = col;
    pen.fill(c, t, x, y, f);
    c.restore();
  }
  function cells(L, list, y, h, bold, col, a) {
    const z = bold ? L.hz : L.z;
    const lh = bold ? L.hlh : L.lh;
    list.forEach((lines, i) => lines.forEach((t, k) => word(t, L.cx[i], y + h / 2 + (k - (lines.length - 1) / 2) * lh, z, bold, col, a)));
  }
  // 选中：纸上用色笔圈，石头上填漆，相纸显影，屏幕点亮
  function chosen(x, y, w, h, r, u, now, wait) {
    if (u <= 0.005) return;
    const k = 1 - wait * (0.22 + 0.22 * Math.sin(now * 7));
    c.save();
    if (paper) {
      const P = [];
      const cx = x + w / 2; const cy = y + h / 2;
      for (let i = 0; i <= 72 * u * 1.06; i += 1) { const a = -2.6 + (i / 72) * Math.PI * 2; const q = Math.cos(a); const s = Math.sin(a); const e = 1 + rough(i * 6, 9) * 0.05 - i * 0.0002; P.push([cx + Math.sign(q) * Math.abs(q) ** 0.34 * (w / 2 - 1) * e, cy + Math.sign(s) * Math.abs(s) ** 0.5 * (h / 2 - 2) * e]); }
      c.strokeStyle = C.mark; c.lineCap = 'round'; c.lineJoin = 'round'; c.globalAlpha *= 0.9 * k; c.lineWidth = 2.8;
      c.beginPath(); P.forEach((p) => c.lineTo(p[0], p[1])); c.stroke();
      c.globalAlpha *= 0.12; c.fillStyle = C.mark; c.fillRect(x + 6, y + 3, w - 12, h - 6);
    } else {
      const R = u * Math.max(r.sx - x, x + w - r.sx) + 2;
      const x0 = Math.max(x, r.sx - R); const x1 = Math.min(x + w, r.sx + R);
      c.globalAlpha *= k;
      c.fillStyle = C.mark;
      if (stone) { c.beginPath(); for (let i = 0; i <= x1 - x0; i += 11) c.lineTo(x0 + i, y + 2 + rough(i, 5) * 4); for (let i = x1 - x0; i >= 0; i -= 11) c.lineTo(x0 + i, y + h - 2 + rough(i, 6) * 4); c.closePath(); c.fill(); } else if (neon) {
        c.globalAlpha *= 0.3; c.fillRect(x0, y + 1, x1 - x0, h - 2); c.globalAlpha /= 0.3;
        c.shadowColor = C.mark; c.shadowBlur = 12 * o.dpr; c.fillRect(x0, y + 1, x1 - x0, 2); c.fillRect(x0, y + h - 3, x1 - x0, 2); if (x0 <= x + 1) c.fillRect(x, y + 1, 4, h - 2);
      } else c.fillRect(x0, y + 1, x1 - x0, h - 2);
    }
    c.restore();
  }
  // 划掉的那一道。k 划到哪；错的那一行用主题的错色划两道
  function gash(x, y, w, h, k, dir, bad) {
    if (k <= 0.01) return;
    const X = (u) => (dir < 0 ? x + w - 8 - u * (w - 16) : x + 8 + u * (w - 16));
    const run = (dy, tilt, lw, col, a) => { c.save(); c.globalAlpha *= a; c.strokeStyle = col; c.lineWidth = lw; c.lineCap = stone ? 'butt' : 'round'; c.beginPath(); const n = Math.max(2, Math.ceil(k * 34)); for (let i = 0; i <= n; i += 1) { const u = k * i / n; c.lineTo(X(u), y + h / 2 + dy + (u - 0.5) * tilt * dir + (neon ? 0 : rough(u * 300, 7 + y * 0.01) * (stone ? 5 : 3))); } c.stroke(); c.restore(); };
    const col = bad ? (photo ? '#e5482d' : C.mark) : photo ? '#f4f5f2' : neon ? C.wire : C.k;   /* ds-ok 相纸上的红蜡笔、白刮痕 */
    if (stone) { run(1.6, -5, 3, C.lt ? 'rgba(255,255,255,.7)' : 'rgba(255,255,255,.3)', 1); run(0, -5, 3.6, bad ? C.mark : 'rgba(0,0,0,.75)', 1); } else run(0, -5, bad ? 2.8 : photo ? 1.6 : 2.2, col, 0.88);
    if (bad || photo) run(photo ? 2.6 : 5, photo ? -4 : 6, bad ? 2.4 : 0.8, col, bad ? 0.88 : 0.6);
  }

  function rules(m, a) {
    const { g } = m;
    if (a <= 0) return;
    const { L } = g;
    const list = L.rules.map((r, i) => i).sort((p, q) => g.rules[p].open - g.rules[q].open);
    list.forEach((i) => {
      const r = L.rules[i];
      const s = g.rules[i];
      let y = m.rule(i) - o.y0;
      const on = clamp((g.shown - i * 0.05) * 4) * a;
      const col = s.hot > 0.5 ? (photo ? '#e5482d' : C.mark) : photo || neon ? C.ink : C.k;   /* ds-ok 红蜡笔 */
      if (L.chip) {                          // 一排编号；点开的那条接在下面
        c.save();
        c.globalAlpha = on;
        c.fillStyle = col;
        c.textBaseline = 'middle';
        c.textAlign = 'center';
        pen.fill(c, r.k, r.x + r.w / 2, y + 13, `700 ${L.rz + 1}px ${C.face}`);
        if (s.open > 0.05 || s.hot > 0.05) c.fillRect(r.x + r.w / 2 - 14, y + 26, 28 * Math.max(s.open, s.hot), 2);
        c.restore();
        if (s.open < 0.02) return;
        y += 38;
      }
      const wide = L.chip || s.open > 0.5 || !L.fold;
      const lines = wide ? r.full : [r.short];
      if (L.fold && s.open > 0.01) { c.save(); c.globalAlpha = a * s.open; c.fillStyle = C.bg; c.shadowColor = 'rgba(0,0,0,.4)'; c.shadowBlur = 8 * o.dpr; c.fillRect(L.x - 2, y - 3, L.w + 4, mix(1, r.full.length, s.open) * L.rlh + 7 + (L.chip ? 3 : 0)); c.restore(); }
      const put = (t, x, v, b) => { c.save(); c.globalAlpha = L.chip ? on * s.open : on; c.fillStyle = col; c.textBaseline = 'middle'; c.textAlign = 'left'; pen.fill(c, t, x, v, `${b || s.hot > 0.5 ? 700 : 500} ${L.rz}px ${C.face}`); c.restore(); };
      put(r.k, L.x + 4, y + L.rlh / 2, true);
      lines.forEach((t, k) => put(t, L.x + 4 + L.kw, y + (k + 0.5) * L.rlh));
      if (s.hot > 0.02) lines.forEach((t, k) => { const f = `500 ${L.rz}px ${C.face}`; const w = pen.width(c, t, f) * s.hot; c.save(); c.globalAlpha = a; c.strokeStyle = photo ? '#e5482d' : C.mark; c.lineWidth = 2; c.lineCap = 'round'; c.beginPath(); for (let x = 0; x <= w; x += 7) c.lineTo(L.x + 4 + L.kw + x, y + (k + 1) * L.rlh - 1 + (neon ? 0 : rough(x, i + k) * 2.4)); c.stroke(); c.restore(); });   /* ds-ok 红蜡笔 */
    });
  }

  /** 答对以后表收成表头加那一行；这里算每一行现在在哪、多高 */
  function boxes(g) {
    const { L } = g;
    const u = g.win;
    const total = L.headH + L.view;
    const last = g.sel >= 0 ? L.rows[g.sel].h + 8 : 0;
    const h = mix(total, L.headH + last, u) + 6;
    const y0 = mix(L.y0, L.y0 + (total - L.headH - last) * 0.36, u);
    let y = y0 + L.headH - g.y * (1 - u);
    const rows = L.rows.map((r, i) => { const k = i === g.sel ? mix(r.h, last, u) : r.h * (1 - u); const b = { y, h: k }; y += k; return b; });
    return { y0, h, rows };
  }
  function paint(m, bare) {
    const { g } = m;
    const { L } = g;
    const B = boxes(g);
    const sh = g.shown;
    c.setTransform(o.dpr, 0, 0, o.dpr, 0, 0);
    c.clearRect(0, 0, o.W, o.H);
    c.save();
    c.globalAlpha = smooth(0, 0.3, sh);
    const y0 = B.y0 - o.y0;
    plate(L.x, y0, L.w, B.h);
    outline(L.x, y0, L.w, B.h, 0);
    c.clip();
    cells(L, L.head, y0 + 2, L.headH, true, stone || paper ? C.k : photo ? '#b9bdb9' : C.wire, clamp(sh * 3 - 0.4));   /* ds-ok 相纸上的灰字 */
    ruled(L.x + 8, L.x + L.w - 8, y0 + L.headH, smooth(0.1, 0.6, sh), true);
    c.beginPath();
    c.rect(L.x, y0 + L.headH, L.w, B.h - L.headH);
    c.clip();
    L.rows.forEach((r, i) => {
      const b = B.rows[i];
      const s = g.rows[i];
      const y = b.y - o.y0;
      if (b.h < 1 || y > y0 + B.h || y + b.h < y0 + L.headH) return;
      const u = clamp(sh * 2.4 - 0.5 - i * 0.09);
      const gone = i === g.sel ? 1 : 1 - smooth(0, 0.6, g.win);
      const jig = g.who === i && g.shake ? Math.sin(g.now * 60) * 7 * g.shake : 0;
      c.save();
      c.globalAlpha *= gone;
      c.translate(jig, 0);
      chosen(L.x + 3, y + 1, L.w - 6, b.h - 1, s, s.on, g.now, g.wait);
      const inked = s.on > 0.55 && !paper ? C.on : C.k;
      const dim = 1 - 0.58 * Math.max(s.cut * (s.struck ? 1 : 0.4), s.b * 0.8);
      cells(L, r.cells, y, b.h, false, inked, u * dim);
      gash(L.x, y, L.w, b.h, s.cut, s.dir, false);
      gash(L.x, y, L.w, b.h, s.b, 1, true);
      if (i < L.rows.length - 1) ruled(L.x + PAD - 4, L.x + L.w - PAD + 4, y + b.h, u * (1 - smooth(0, 0.4, g.win)), false);
      c.restore();
    });
    // 下面、上面还有：边上压暗一点
    if (L.max > 0 && g.win < 0.01) {
      const edge = (y, h, a) => { if (a <= 0) return; const q = c.createLinearGradient(0, y, 0, y + h); const col = C.plate; q.addColorStop(0, `${col}00`); q.addColorStop(1, col); c.save(); c.globalAlpha *= a; c.fillStyle = q; c.fillRect(L.x, Math.min(y, y + h), L.w, Math.abs(h)); c.restore(); };
      edge(y0 + B.h - 34, 34, clamp((L.max - g.y) / 24));
      edge(y0 + L.headH + 26, -26, clamp(g.y / 24));
      const bar = Math.max(24, L.view * L.view / L.sum);
      c.save(); c.globalAlpha *= 0.45; c.fillStyle = neon ? C.wire : C.k; c.fillRect(L.x + L.w - 5, y0 + L.headH + (L.view - bar) * (g.y / L.max), 2.5, bar); c.restore();
    }
    c.restore();
    if (!bare) rules(m, 1 - smooth(0, 0.5, g.win));   // 最后画：展开的那条盖在表上
  }
  return {
    colors: C, font, paint, boxes,
    /** 成品在屏幕上的位置，连着影子 */
    box(m) { const B = boxes(m.g); const y = Math.max(o.y0, B.y0 - MARGIN); return { x: 0, y, w: o.W, h: Math.min(o.y0 + o.H, B.y0 + B.h + MARGIN + 6) - y }; },
    free() { if (grain) { grain.width = 1; grain.height = 1; } grain = false; },
  };
}

module.exports = { createDraw, palette, fontOf };
