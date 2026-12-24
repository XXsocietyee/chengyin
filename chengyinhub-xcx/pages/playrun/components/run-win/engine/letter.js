/* 输赢两个大字的材质：纸本是金箔和干墨，末世是暖铁和冷铁，城市是绿霓虹和断了一截的红霓虹。照网页 proto/run/src/letter.js，数一个没改；星尘照旧用字，不走这里。
   draw({look, ok, light, text, px, make(w, h)}) → {canvas, W, H, free()}，W H 是 css 像素，字在正中。只画，不碰 wx。light：纸本那几张亮底 */
'use strict';
const { mix } = require('../../../skins/index.js');
const PAD = 26, D = 2, N = 16, FONT = px => `800 ${px}px sans-serif`;
/* 小画布用完还回来再用，一张字从头到尾不过七八张 */
function kit(make, text, px, sp) {
  const all = [], idle = []; let W = 8, H = 8, seed = 23;   // 23：网页的种子，划痕、水珠落在同样的地方
  const cv = () => { let q = idle.pop(); if (!q) { const c = make(W * D, H * D), x = c.getContext('2d'); q = { c, x }; all.push(q); } const x = q.x; x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.clearRect(0, 0, W * D, H * D); x.setTransform(D, 0, 0, D, 0, 0); x.lineJoin = x.lineCap = 'round'; return q; };
  const m = cv(); m.x.font = FONT(px); let w = 0; const at = [...text].map(c => { const x = w; w += m.x.measureText(c).width + sp; return [c, x]; }); w -= sp;
  W = Math.ceil(w + PAD * 2); H = Math.ceil(px * 1.1 + PAD * 2); m.c.width = W * D; m.c.height = H * D; idle.push(m); if (!(w > px)) throw new Error('量不到字');
  const r = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const wear = (q, op, f) => { q.x.save(); q.x.globalCompositeOperation = op; f(q.x); q.x.restore(); return q; };
  const put = (q, s, dx = 0, dy = 0, a = 1) => { q.x.save(); q.x.globalAlpha = a; q.x.drawImage(s.c, dx, dy, W, H); q.x.restore(); return q; }, drop = s => idle.push(s), stamp = (q, s, dx, dy, a) => { put(q, s, dx, dy, a); drop(s); };
  const base = cv(); base.x.font = FONT(px); at.forEach(([c, x]) => base.x.fillText(c, PAD + x, PAD + px * 0.92));
  /* d>0 放粗，d<0 收细：往一圈的方向各挪一点，取并、取交 */
  const form = d => { const q = put(cv(), base); if (d) { q.x.globalCompositeOperation = d < 0 ? 'destination-in' : 'source-over'; for (let i = 0; i < N; i++) q.x.drawImage(base.c, Math.cos(i / N * 6.2832) * Math.abs(d), Math.sin(i / N * 6.2832) * Math.abs(d), W, H); q.x.globalCompositeOperation = 'source-over'; } return q; };
  const dye = (q, c) => wear(q, 'source-in', x => { x.fillStyle = c; x.fillRect(0, 0, W, H); }), on = (q, f) => wear(q, 'source-atop', f), cut = (q, f) => wear(q, 'destination-out', f);
  const edge = (dx, dy, c) => dye(cut(form(0), x => x.drawImage(base.c, dx, dy, W, H)), c);   // 朝 (-dx, -dy) 那边的一道边
  const fall = (st, x2 = 0) => { const g = base.x.createLinearGradient(0, PAD, x2, PAD + px * 1.02); st.forEach(([p, c]) => g.addColorStop(p, c)); return g; };
  return { get W() { return W; }, get H() { return H; }, r, px, cv, put, stamp, drop, form, dye, on, cut, edge, fall, free(but) { all.forEach(q => { if (q.c !== but) q.c.width = q.c.height = 1; }); } };
}
/* ds-ok 下面都是材料本色，照网页 */
const ART = {
  /* 赢：浓墨压进纸里，面上烫金。输：同一方墨，没有金，干笔扫过去的 */
  paper(k, ok, light) {
    const { W, H, r, px } = k, o = k.cv(), s = (d, c, x, y, a) => k.stamp(o, k.dye(k.form(d), c), x, y, a);
    if (ok || !light) { s(3.4, light ? '#ffffff' : '#ffe9bd', .5, 1.3, light ? .8 : .3); s(3, '#1a110a'); }   /* ds-ok */
    const f = k.dye(k.form(0), ok ? k.fall([[0, '#fff0b4'], [.2, '#f3cd68'], [.44, '#dba23a'], [.54, '#fff3c4'], [.62, '#f0c659'], [.84, '#d2962f'], [1, '#f6da86']], W * .22) : light ? '#2b2018' : '#cdbb9b');   /* ds-ok */
    if (ok) {
      k.on(f, q => { for (let i = 0; i < 220; i++) { q.fillStyle = r() < .5 ? '#fff6d0' : '#a86f1c'; q.globalAlpha = .1 + r() * .16; q.fillRect(r() * W, r() * H, 1 + r() * 5, .5 + r() * .7); } });   /* ds-ok */
      k.cut(f, q => { for (let i = 0; i < 46; i++) { q.globalAlpha = .8; q.beginPath(); q.arc(r() * W, r() * H, .3 + r() * .55, 0, 7); q.fill(); } });
      k.stamp(o, f); k.stamp(o, k.edge(1, 1.3, '#4c2a06'), 0, 0, .62); k.stamp(o, k.edge(-.8, -1, '#fffbe6'), 0, 0, .9);   /* ds-ok */
    } else {
      k.cut(f, q => { q.strokeStyle = '#000'; for (let i = 0; i < (light ? 60 : 70); i++) { const y = PAD + r() * px * 1.05, x = PAD + r() * r() * -40 + r() * (W - PAD), L = 14 + r() * 46; q.globalAlpha = (light ? .3 : .34) * (.35 + .65 * r()); q.lineWidth = .35 + r() * .8; q.beginPath(); q.moveTo(x, y); q.quadraticCurveTo(x + L * .5, y - 1.5 - r(), x + L, y - 2 - r() * 2); q.stroke(); } });   /* ds-ok */
      k.stamp(o, f); if (light) k.stamp(o, k.edge(1, 1.2, '#1c120a'), 0, 0, .5);   /* ds-ok */
    }
    return o;
  },
  /* 赢：铁字，火光从上面照下来，棱上最亮，面上有划痕、有锈。输：冷下来的铁，淋着雨，面上一道天光 */
  survival(k, ok) {
    const { W, r, px } = k, o = k.cv(), side = ok ? ['#120804', '#4a2210'] : ['#05080c', '#1f2a36'], s = (d, c, y, a) => k.stamp(o, k.dye(k.form(d), c), 0, y, a);   /* ds-ok */
    s(2.4, '#04060a', 4.2, .8); const b = k.form(1.9); for (let i = 5; i >= 0; i--) k.put(o, k.dye(b, i > 4 ? side[0] : i > 2 ? mix(side[0], side[1], .5) : side[1]), 0, i * .8); k.stamp(o, k.dye(b, side[0]));   /* ds-ok */
    const f = k.dye(k.form(0), k.fall(ok ? [[0, '#fff2d2'], [.2, '#ffd08a'], [.46, '#f29a4c'], [.56, '#d9803c'], [.8, '#e79a5c'], [1, '#ffc27a']] : [[0, '#eef5fb'], [.24, '#b9c6d2'], [.47, '#93a2b1'], [.52, '#dfe9f1'], [.57, '#8494a4'], [.82, '#8c9bab'], [1, '#b7c5d1']]));   /* ds-ok */
    k.on(f, q => {
      for (let i = 0; i < 900; i++) { q.fillStyle = r() < .5 ? '#fff' : ok ? '#5a2408' : '#142030'; q.globalAlpha = .05 + r() * .1; q.fillRect(r() * W, PAD + r() * px * 1.1, .6 + r() * 1.6, .5 + r()); }   /* ds-ok */
      q.globalAlpha = .5; for (let i = 0; i < 26; i++) { const x = r() * W, y = PAD + r() * px, L = 5 + r() * 20; q.lineWidth = .5 + r() * .5; [[ok ? '#6b2e0c' : '#33424f', 0], ['#fff', .8]].forEach(([c, d]) => { q.strokeStyle = c; q.beginPath(); q.moveTo(x, y + d); q.lineTo(x + L, y - L * .45 + d); q.stroke(); }); }   /* ds-ok */
      q.globalAlpha = .62; q.fillStyle = ok ? '#7a3510' : '#4a5a68'; for (let i = 0; i < 15; i++) { const x = PAD + r() * (W - PAD * 2), y = PAD + (.25 + r() * .8) * px, z = 1.2 + r() * 2.6; q.beginPath(); for (let a = 0; a < 7; a++) q.lineTo(x + Math.cos(a * .9) * z * (.6 + r() * .8), y + Math.sin(a * .9) * z * (.5 + r() * .6)); q.fill(); }   /* ds-ok */
      if (!ok) for (let i = 0; i < 34; i++) { const x = PAD + r() * (W - PAD * 2), y = PAD + r() * px * .8, L = 3 + r() * 13; q.globalAlpha = .75; q.strokeStyle = '#f4faff'; q.lineWidth = .7 + r() * .6; q.beginPath(); q.moveTo(x, y); q.lineTo(x, y + L); q.stroke(); q.fillStyle = '#fff'; q.globalAlpha = .95; q.beginPath(); q.arc(x, y + L, .9 + r() * .5, 0, 7); q.fill(); }   /* ds-ok */
    });
    k.stamp(o, f); k.stamp(o, k.edge(.5, 1.5, ok ? '#fffaf0' : '#ffffff'), 0, 0, .95); k.stamp(o, k.edge(-.6, -1.5, ok ? '#7c3410' : '#2b3946'), 0, 0, .7); return o;   /* ds-ok */
  },
  /* 赢：灯管通着电，芯是白的，光晕在外面。输：左边一半还剩一点暗红，右边一半已经断了，看得见玻璃管 */
  cyber(k, ok) {
    const { W, H } = k, o = k.cv(), neon = (q, c, b, a) => { const s = k.dye(k.form(.6), c); q.x.save(); q.x.globalAlpha = a; q.x.shadowColor = c; q.x.shadowBlur = b * D; q.x.drawImage(s.c, 0, 0, W, H); q.x.restore(); k.drop(s); };
    const tube = list => { const q = k.cv(); list.forEach(([d, c]) => k.stamp(q, k.dye(k.form(d), c))); return q; };
    if (ok) { neon(o, '#1fe98a', 24, .9); neon(o, '#46ffa0', 9, .9); k.stamp(o, k.dye(k.form(2.6), '#02190f'), 0, 0, .94); k.stamp(o, tube([[.5, '#19c877'], [-.5, '#46ffa0'], [-1.1, '#a4ffd2'], [-1.8, '#f2fff9']])); return o; }   /* ds-ok */
    const half = (q, l) => k.cut(q, x => { x.fillStyle = '#000'; x.fillRect(l ? W * .5 : 0, 0, W * .5, H); }), g = k.cv(); neon(g, '#d8281f', 13, .75); k.stamp(o, half(g, 1)); k.stamp(o, k.dye(k.form(1.9), '#0d0304'), 0, 0, .95);   /* ds-ok */
    k.stamp(o, half(tube([[.5, '#b32620'], [-.5, '#f04a3e'], [-1.4, '#ff8a78']]), 1)); const d = tube([[.5, '#7c2c2b'], [-.5, '#b9504c'], [-1.6, '#8d3c3a']]); k.stamp(d, k.edge(.6, 1, '#f3b3aa'), 0, 0, .75); k.stamp(o, half(d, 0)); return o;   /* ds-ok */
  }
};
function draw(o) {
  if (!ART[o.look]) return null; const k = kit(o.make, o.text, o.px, o.px * 0.02); let q = null;
  try { q = ART[o.look](k, !!o.ok, !!o.light); } catch (e) { k.free(); throw e; } k.free(q.c); return { canvas: q.c, W: k.W, H: k.H, free() { q.c.width = q.c.height = 1; } };
}
module.exports = { draw, has: look => !!ART[look], PAD };
