// 实心的心、闪电、星：四套材质各是一叠图层，从下往上。画布画成小图、普通视图写成 SVG，用的是同一叠，所以两边一样。
const { SHAPE, FOLD, trace } = require('./glyph.js');
const KS = ['hp', 'sta', 'luck'];
const TINT = { /* ds-ok 三样各自的颜色，照网页 */
  dark: { hp: ['#ff8d7e', '#ffe3dc'], sta: ['#f5c66a', '#fff1cf'], luck: ['#7fdca0', '#e2ffe9'] }, /* ds-ok */
  light: { hp: ['#b23a2e', '#c9503f'], sta: ['#94660a', '#ad7c18'], luck: ['#1d7a45', '#2f9158'] }, /* ds-ok */
};
const BOX = 23, LONG = 14.5, W = '#ffffff', K = '#000000'; /* ds-ok 高光和暗面 */      // 小图是 24 格里的 23 格见方，图形本身长 14.5 格，四边留给光和影子
const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.substr(i, 2), 16) * (1 - t) + parseInt(b.substr(i, 2), 16) * t).toString(16).padStart(2, '0')).join('');
/* 一小块磨掉的漆：斜着的一条，两头尖 */
const chip = (x, y, l) => [['M', x - l, y + l * 0.5], ['L', x + l * 0.2, y - l * 0.35], ['L', x + l, y - l * 0.55], ['L', x - l * 0.1, y + l * 0.15], ['Z']];
/* 一层：c 颜色（to：从上往下渐到这个色），a 多透，w 只用来做外面的光和影子，x y 挪多少，z 缩多少，d 换一条轮廓。图形本身全靠填，不描边 */
const steps = (n, f) => Array.from({ length: n }, (_, i) => f((i + 1) / n));
/* 外面的光、影子：很多层很淡的叠起来，看不出台阶 */
const halo = (c, w, a, n, o) => steps(n, u => ({ c, a: a / n * 1.6, w: w * (1.04 - u * 0.96), ...o }));
/* 整块填满，左上露一道窄窄的亮，右下收暗：底下一张从亮到暗，上面一张小一点、往右下挪一点 */
const body = (a, b, c, d, z) => [{ c: a, to: b }, { c, to: d, z, x: 0.24, y: 0.32 }], half = (a, z) => ({ c: K, a, d: 'fold', z, x: 0.24, y: 0.32 });
const MAKE = {
  /* 磨亮的石头：外面一点光，上亮下沉，切过一面，肩上一片反光 */
  stardust: (c, hi, on) => [...(on ? halo(K, 2.4, 0.2, 5, { x: 0.2, y: 0.8 }) : halo(c, 3.9, 0.3, 7)), ...body(mix(hi, W, 0.6), mix(c, K, 0.45), mix(c, W, 0.26), mix(c, K, 0.18), 0.93), half(0.1, 0.93), { c: W, a: on ? 0.55 : 0.78, d: 'spec' }],
  /* 剪纸：一整块色纸，底下一层影子，折过一道，一半暗一点 */
  paper: (c, hi, on) => { const p = on ? c : mix(c, '#c8402e', 0.12); return [...halo(K, 3, 0.36, 6, { x: 0.5, y: 1.3 }), { c: K, a: 0.3, x: 0.3, y: 0.7 }, ...body(mix(c, '#fff6e2', 0.7), mix(c, K, 0.32), mix(p, W, 0.06), p, 0.945), half(0.19, 0.945)]; }, /* ds-ok 纸边 */
  /* 旧铁皮：压厚的一块，漆磨掉的地方露出亮铁 */
  survival: (c, hi, on) => { const m = mix(c, '#6b5a46', on ? 0.1 : 0.16), F = '#efe6d6'; return [...halo(K, 2, 0.4, 4, { x: 0.3, y: 0.9 }), ...body(mix(m, W, 0.6), mix(m, K, 0.66), mix(m, W, 0.14), mix(m, K, 0.3), 0.89), half(0.16, 0.89), { c: F, a: 0.85, d: chip(9.3, 10.4, 1.7) }, { c: F, a: 0.6, d: chip(13.4, 13.2, 1.2) }, { c: K, a: 0.45, d: chip(11.4, 12.2, 1) }]; }, /* ds-ok 旧金属 */
  /* 灯：整块点亮，越往里越白，光往外晕开 */
  cyber: (c, hi) => [...halo(c, 3.9, 0.8, 8), { c }, ...steps(9, u => ({ c: mix(hi, W, u), a: 0.2, z: 0.98 - u * 0.62 }))],
  /* 落定亮的那一下 */
  lit: (c, hi, on) => [{ c: hi, a: on ? 0 : 0.3, w: 4 }, { c: on ? mix(c, W, 0.6) : mix(hi, W, 0.5) }],
};
/* 肩上的反光 */
const SPEC = {
  hp: [['M', 6.1, 10.6], ['C', 5.9, 8.8, 7, 7.6, 8.6, 7.7], ['C', 7.6, 8.4, 7, 9.2, 6.9, 10.7], ['C', 6.8, 11.2, 6.2, 11.1, 6.1, 10.6], ['Z']],
  sta: [['M', 12.4, 5.5], ['L', 7.4, 12.1], ['L', 8.7, 12.1], ['L', 12.1, 7.6], ['Z']],
  luck: [['M', 11.7, 5.6], ['L', 10.3, 9.4], ['L', 5.9, 9.8], ['L', 10.9, 10.2], ['Z']],
};
const stack = (k, look, light) => { const t = TINT[light ? 'light' : 'dark'][k]; return (MAKE[look] || MAKE.stardust)(t[0], t[1], !!light); };
const path = (k, l) => (l.d === 'fold' ? FOLD[k] : l.d === 'spec' ? SPEC[k] : l.d || SHAPE[k].d), fit = k => LONG / SHAPE[k].s;      // 三样一样大

/** 画一张小图，px 是它的边长（一像素就是一像素）。make(w, h) 要一块小画布 */
function stamp(make, k, look, light, px) {
  const q = make(px, px), c = q.getContext('2d'), S = SHAPE[k], g = px / BOX; c.lineJoin = c.lineCap = 'round';
  stack(k, look, light).forEach(l => {
    const z = (l.z || 1) * fit(k); c.setTransform(g * z, 0, 0, g * z, px / 2 + (l.x || 0) * g, px / 2 + (l.y || 0) * g); c.translate(-S.x, -S.y); trace(c, k, path(k, l)); c.globalAlpha = l.a == null ? 1 : l.a;
    let f = l.c; if (l.to) { f = c.createLinearGradient(0, S.y - LONG / 2, 0, S.y + LONG / 2); f.addColorStop(0, l.c); f.addColorStop(1, l.to); }
    if (l.w) { c.strokeStyle = f; c.lineWidth = l.w / z; c.stroke(); } else { c.fillStyle = f; c.fill(); }
  });
  return q;
}
/** 同一叠写成背景图，给普通视图用。不写渐变 */
function css(k, look, light) {
  const S = SHAPE[k], n = v => Math.round(v * 100) / 100, D = d => d.map(q => q[0] + q.slice(1).map(n).join(' ')).join('');
  const body = stack(k, look, light).map(l => { const z = n((l.z || 1) * fit(k)), a = l.a == null ? 1 : l.a, c = l.to ? mix(l.c, l.to, 0.4) : l.c; return `<path d='${D(path(k, l))}' transform='translate(${n(S.x * (1 - z) + (l.x || 0))} ${n(S.y * (1 - z) + (l.y || 0))}) scale(${z})' ${l.w ? `fill='none' stroke='${c}' stroke-width='${n(l.w / z)}' stroke-opacity='${a}'` : `fill='${c}' fill-opacity='${a}'`}/>`; }).join('');
  return `background-image:url("data:image/svg+xml,${`<svg xmlns='http://www.w3.org/2000/svg' viewBox='${n(S.x - BOX / 2)} ${n(S.y - BOX / 2)} ${BOX} ${BOX}' stroke-linejoin='round' stroke-linecap='round'>${body}</svg>`.replace(/</g, '%3C').replace(/>/g, '%3E').replace(/#/g, '%23')}")`;
}
module.exports = { KS, TINT, BOX, LONG, stamp, css };
