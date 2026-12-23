'use strict';
const parse = (s) => { s = String(s); let m = /^#([0-9a-f]{3,8})$/i.exec(s); if (m) { let h = m[1]; if (h.length < 6) h = [...h].map((c) => c + c).join(''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).concat(h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1); } m = s.match(/[\d.]+/g); return m && m.length >= 3 && /^rgba?\(/.test(s) ? [+m[0], +m[1], +m[2], m[3] == null ? 1 : +m[3]] : null; };
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
const over = (f, b, a) => [0, 1, 2].map((i) => f[i] * a + b[i] * (1 - a));
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
module.exports = { parse, lum, over, ratio };
