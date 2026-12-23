'use strict';
// 替身：原型 kit/entry.js 原样搬来，签名照公用底子的 enter(kind, ctx, t, story, gait)。q-kit/entry.js 到了就删。
const cl = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), mix = (a, b, t) => a + (b - a) * t;
const eo = (x) => { x = cl(x); return 1 - Math.pow(1 - x, 3); }, ei = (x) => { x = cl(x); return x * x * x; }, io = (x) => { x = cl(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const sg = (t, a, b) => cl((t - a) / (b - a));
function chr(c, q, x, y, o) {
  o = o || {}; if (o.a != null && o.a <= 0.004) return; c.save(); c.globalAlpha *= (o.a == null ? 1 : o.a) * q.a; c.font = q.f; c.fillStyle = o.col || q.col; c.textBaseline = 'alphabetic';
  if (o.r || o.sx != null || o.sy != null) { c.translate(x + q.w / 2, y - q.z * 0.36); if (o.r) c.rotate(o.r); c.scale(o.sx == null ? 1 : o.sx, o.sy == null ? 1 : o.sy); c.fillText(q.c, -q.w / 2, q.z * 0.36); } else c.fillText(q.c, x, y);
  c.restore();
}
function line(c, p, col, w) { c.strokeStyle = col; c.lineWidth = w; c.lineJoin = c.lineCap = 'round'; c.beginPath(); p.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.stroke(); }
const E = {
  spell(c, t, S, Z) {
    const m = S.filter((q) => /[\u4e00-\u9fff]/.test(q.c) && '的了着是在和与'.indexOf(q.c) < 0).pop() || Z.mid, k = io(sg(t, 0.18, 0.85)), a = 1 - sg(t, 0.8, 1.15), y1 = Z.y0 + 200;
    S.forEach((q) => { if (q === m) return; const d = Math.hypot(q.x - m.x, q.y - m.y), u = sg(t, 0.3 + d / 900, 0.62 + d / 900); chr(c, q, q.x + (q.x - m.x) * u * 0.22, q.y + (q.y - m.y) * u * 0.22, { a: 1 - u }); });
    c.save(); c.globalAlpha *= sg(t, 0.12, 0.25) * (1 - sg(t, 0.75, 1)); c.strokeStyle = m.col; c.lineWidth = 1.4; c.strokeRect(m.x - 1, m.y - m.z * 0.95, m.w + 2, m.z * 1.16); c.restore();
    const s = 1 + k * 7; chr(c, m, mix(m.x, Z.w / 2 - m.w / 2, k), mix(m.y, y1, k) - Math.sin(k * 3.14) * 30, { a, sx: s, sy: s }); return t > 1.2 ? 2 : t > 0.85 ? 1 : 0;
  },
  order(c, t, S, Z) {
    const n = Z.last + 1, ys = []; S.forEach((q) => { ys[q.ln] = q; });
    for (let l = 0; l < n; l++) {
      const p = n < 2 ? 0 : (l * 2 + 1) % (n + (n % 2 ? 0 : 1)), k = io(sg(t, 0.16 + l * 0.03, 0.62 + l * 0.03)), out = ei(sg(t, 0.72 + l * 0.035, 1.08 + l * 0.035)), dy = ((ys[p] || ys[l]).y - ys[l].y) * k, dx = Math.sin(k * 3.14) * (l % 2 ? 46 : -46) + out * (l % 2 ? Z.w + 40 : -Z.w - 40);
      c.save(); c.globalAlpha *= 0.13 * sg(t, 0, 0.2); c.fillStyle = Z.ink; c.fillRect(18 + dx, ys[l].t + dy + 1, Z.w - 36, ys[l].h - 2); c.restore(); S.forEach((q) => { if (q.ln === l) chr(c, q, q.x + dx, q.y + dy); });
    }
    return t > 1.3 ? 2 : t > 0.95 ? 1 : 0;
  },
  match(c, t, S, Z) {
    const h = Z.w / 2, y0 = S[0].t - 16, y1 = Z.ly + 20, dn = eo(sg(t, 0, 0.34)), k = io(sg(t, 0.34, 0.95)), z = (y) => h + (Math.floor(y / 13) % 2 ? 7 : -7) + Math.sin(y * 0.37) * 5, p = [];
    for (let y = y0; y <= mix(y0, y1, dn); y += 6.5) p.push([z(y), y]);
    [-1, 1].forEach((s) => { c.save(); c.globalAlpha *= 1 - sg(t, 0.75, 1.05); c.translate(h + s * k * 190, 500); c.rotate(s * k * 0.05); c.translate(-h, -500); S.forEach((q) => { if ((q.x + q.w / 2 < z(q.y)) === (s < 0)) chr(c, q, q.x, q.y); }); if (p.length > 1) line(c, p, Z.ink, 1.3); c.restore(); });
    return t > 1.1 ? 2 : t > 0.78 ? 1 : 0;
  },
  sorting(c, t, S, Z) {
    const h = Z.w / 2, cy = Z.ly - 24, k = eo(sg(t, 0.04, 0.5)), s = io(sg(t, 0.58, 1.05)), p = [], N = 80;
    S.forEach((q) => { const L = q.x < h ? -1 : 1, g = Math.abs(q.y - cy) < 50, u = g ? s : sg(t, 0.1, 0.45); chr(c, q, q.x + (g ? L * s * 26 : 0), q.y - (g ? 0 : u * 10), { a: g ? 1 - sg(t, 0.7, 1.05) : 1 - u }); });
    for (let i = 0; i <= N * k; i++) { const a = i / N * 6.283 - 1.2, x = Math.cos(a), y = Math.sin(a), pin = 1 - s * 0.96 * Math.exp(-x * x * 9); p.push([h + x * (h - 17), cy + y * 56 * pin]); }
    c.save(); c.globalAlpha *= 1 - sg(t, 0.95, 1.2); if (p.length > 1) line(c, p, Z.ink, 2.4); c.restore(); return t > 1.25 ? 2 : t > 0.92 ? 1 : 0;
  },
  story(c, t, S, Z) {
    const k = io(sg(t, 0.1, 0.7)), go = ei(sg(t, 0.72, 1.1)), x = mix(Z.x0, Z.x1, k), p = [[mix(Z.x0, Z.x1, go), Z.ly + 7], [x, Z.ly + 7]];
    S.forEach((q) => { const e = q.ln === Z.last, d = (Z.last - q.ln) * 0.04, u = sg(t, 0.04 + d, 0.34 + d), w = e ? sg(x, q.x - 6, q.x + 16) : 0; chr(c, q, q.x, q.y - (e ? Math.sin(w * 3.14) * 5 : u * 12), { a: e ? (0.55 + 0.45 * w) * (1 - sg(t, 0.8, 1.05)) : 1 - u }); });
    if (go > 0) { p.push([Z.x1 + go * 20, Z.ly + 7 + go * 60]); p.push([mix(Z.x1, 60, go), Z.ly + 7 + go * 210]); }
    c.save(); c.globalAlpha *= 1 - sg(t, 1, 1.2); line(c, p, Z.ink, 2.6); c.restore(); return t > 1.25 ? 2 : t > 0.95 ? 1 : 0;
  },
  choice(c, t, S, Z) {
    const n = Z.last + 1, cy = mix(Z.y0, Z.h - 40, 0.5);
    S.forEach((q) => { const k = ei(sg(t, 0.02 + Math.abs(q.ln - n / 2) * 0.02, 0.46)), g = io(sg(t, 0.4, 0.82)); let y = q.y - q.z * 0.36; y = mix(y, cy + (q.ln - (n - 1) / 2) * 5, Math.max(k * 0.5, g)); chr(c, q, mix(q.x, 24 + (q.x - 24) * 1.02, k), y + q.z * 0.36, { sy: Math.max(0.05, 1 - k * 0.95), sx: 1 + k * 0.12, a: 1 - sg(t, 0.84, 0.98) }); });
    return t > 1 ? 2 : t > 0.8 ? 1 : 0;
  },
  image(c, t, S, Z) {
    const a = io(sg(t, 0.05, 0.72)), big = ei(sg(t, 0.7, 1.12)), x = mix(60, 250, a), y = Z.ly - 70 + Math.sin(a * 5) * 34, r = eo(sg(t, 0, 0.2)) * 62 + big * 620, m = 1.75 + big * 3;
    c.save(); c.beginPath(); c.rect(0, 0, Z.w, Z.h); c.arc(x, y, r, 0, 7, true); c.clip(); S.forEach((q) => chr(c, q, q.x, q.y, { a: mix(1, 0.35, sg(t, 0, 0.3)) })); c.restore();
    c.save(); c.beginPath(); c.arc(x, y, r, 0, 7); c.clip(); c.globalAlpha *= 1 - big; c.translate(x, y); c.scale(m, m); c.translate(-x, -y); S.forEach((q) => { if (Math.hypot(q.x - x, q.y - y) < 80) chr(c, q, q.x, q.y); }); c.restore();
    c.save(); c.globalAlpha *= 1 - big; c.strokeStyle = Z.ink; c.lineWidth = 3; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); c.restore(); return t > 1.2 ? 2 : t > 0.9 ? 1 : 0;
  },
};
E['choice-dot'] = E.choice;
/** 主题的动法：星尘顺滑，纸本一格一格，末世带震，城市会闪。o：C 颜色、W H、y0 题面底边、reduced */
const gait = (look, o) => Object.assign({ W: 390, H: 844, y0: 155 }, o, { look });
/** 行 {text,x,y,w,h,z,lh,f,weight,col,a} → 字 {c,x,w,y,t,h,z,f,col,a,ln}；y 是基线，t 是行顶 */
function chars(ctx, from, C) {
  const o = []; let ln = -1;
  from.forEach((l) => {
    const z = l.z || 17, h = l.lh || l.h || z * 1.8, f = l.f || (l.weight || 400) + ' ' + z + 'px sans-serif', g = Array.from(String(l.text || '')); let x = l.x || 0; ctx.font = f; if (!g.length) return; ln += 1;
    g.forEach((c) => { const w = ctx.measureText(c).width; if (c.trim() && o.length < 500) o.push({ c, x, w, t: l.y, y: l.y + h / 2 + z * 0.36, h, z, f, col: l.col || C.ink, a: l.a == null ? 1 : l.a, ln }); x += w; });
  });
  return o;
}
function enter(kind, c, t0, story, g) {
  if (g.reduced || !story.length) return 2;
  const t = g.look === 'paper' ? Math.floor(t0 * 15) / 15 : t0, last = story.reduce((m, q) => Math.max(m, q.ln), 0), end = story.filter((q) => q.ln === last), mid = end[end.length >> 1];
  const Z = { w: g.W, h: g.H, y0: g.y0, ink: g.C.ink, acc: g.C.acc, last, end, mid, ly: mid.y, x0: end[0].x, x1: end[end.length - 1].x + end[end.length - 1].w };
  c.save(); c.globalAlpha = g.look === 'cyber' && t > 0.08 && Math.sin(t * 91) > 0.82 ? 0.45 : 1;
  if (g.look === 'survival') { const k = 3 * Math.max(0, 1 - Math.abs(t - 0.3) * 5); c.translate((Math.random() - 0.5) * k, (Math.random() - 0.5) * k); }
  if (g.look === 'cyber') { c.shadowColor = Z.acc; c.shadowBlur = 14; }
  const r = E[kind](c, t, story, Z); c.restore(); return r;
}
module.exports = { enter, gait, chars };
