// 实心的心、闪电、星：四套材质各是一叠图层，从下往上。画布画成小图、普通视图写成 SVG，用的是同一叠，所以两边一样。
const { SHAPE, trace } = require('./glyph.js');
const KS = ['hp', 'sta', 'luck'];
const TINT = { /* ds-ok 三样各自的颜色，照网页 */
  dark: { hp: ['#ff8d7e', '#ffe3dc'], sta: ['#f5c66a', '#fff1cf'], luck: ['#7fdca0', '#e2ffe9'] }, /* ds-ok */
  light: { hp: ['#b23a2e', '#c9503f'], sta: ['#94660a', '#ad7c18'], luck: ['#1d7a45', '#2f9158'] }, /* ds-ok */
};
const BOX = 23, LONG = 14.5, W = '#ffffff', K = '#000000'; /* ds-ok 高光和暗面 */      // 小图是 24 格里的 23 格见方，图形本身长 14.5 格，四边留给光和影子
const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.substr(i, 2), 16) * (1 - t) + parseInt(b.substr(i, 2), 16) * t).toString(16).padStart(2, '0')).join('');
/* 一小块磨掉的漆：斜着的一条，两头尖 */
const chip = (x, y, l) => [['M', x - l, y + l * 0.5], ['L', x + l * 0.2, y - l * 0.35], ['L', x + l, y - l * 0.55], ['L', x - l * 0.1, y + l * 0.15], ['Z']];
const GEM = { /* ds-ok 图形自己的颜色，比字更亮更纯 */
  hp: ['#ff2f4b', '#ff8f9a'], sta: ['#ffad0a', '#ffe27a'], luck: ['#0fcf74', '#7dffb8'], /* ds-ok */
};
/* 一层：c 颜色（to：渐到这个色；写成 [[位置, 色]…] 就是一路变过去），a 多透，w 只用来做外面的光和影子，x y 挪多少，z 缩多少，d 换一条轮廓。图形本身全靠填，不描边 */
const steps = (n, f) => Array.from({ length: n }, (_, i) => f((i + 1) / n));
/* 外面的光、影子：很多层很淡的叠起来，看不出台阶 */
const halo = (c, w, a, n, o) => steps(n, u => ({ c, a: a / n * 1.6, w: w * (1.04 - u * 0.96), ...o }));
/* 里面的光：同一个形往里一层层缩，往一边挪，越缩越亮 */
const glow = (c, a, n, z0, z1, x, y) => steps(n, u => ({ c, a: a / n * 1.7, z: z0 + (z1 - z0) * u, x: x * u, y: y * u }));
const MAKE = {
  /* 宝石：外沿深，光从右下的里面透出来，上半面一整片亮面 */
  stardust: (c, hi, on, k) => [
    ...(on ? halo(K, 2.2, 0.24, 5, { x: 0.2, y: 0.8 }) : halo(c, 4.2, 0.42, 8)),
    { c: mix(hi, W, 0.5), to: mix(hi, W, 0.1) },
    { c: mix(c, W, 0.1), to: mix(c, K, 0.42), z: 0.95, x: 0.16, y: 0.24 },
    ...glow(hi, 1, 16, 0.84, 0.16, 1.1, 2.3),
    ...glow(W, 0.4, 8, 0.46, 0.1, 1.2, 2.7),
    { c: W, a: 0.92, d: 'spec' }, ...(k === 'hp' ? [{ c: W, a: 0.95, d: 'dot' }] : []),
  ],
  /* 剪纸：一叠色纸，最上面一张干净的纯色，边上看得见厚度 */
  paper: (c, hi, on) => [
    ...halo(K, 3, on ? 0.3 : 0.5, 6, { x: 0.5, y: 1.7 }),
    ...steps(8, u => ({ c: mix(c, K, 0.46 - u * 0.14), x: 0.5 * (1 - u), y: 1.15 * (1 - u) + 0.12 })),
    { c: mix(c, W, 0.42) }, { c: mix(c, W, 0.1), to: mix(c, K, 0.07), z: 0.965, x: 0.1, y: 0.22 },
  ],
  /* 金属：厚厚一块，侧面压在下面；面上天光、地平线、反光三段 */
  survival: (c, hi, on) => { const m = mix(c, '#7a5a3c', 0.1); return [ /* ds-ok 铁 */
    ...halo(K, 2.4, on ? 0.34 : 0.6, 5, { x: 0.4, y: 1.7 }),
    ...steps(12, u => ({ c: mix(m, K, 0.74 - u * 0.2), x: 0.36 * (1 - u), y: 1.5 * (1 - u) + 0.1 })),
    { c: mix(hi, W, 0.75), to: [[0, mix(hi, W, 0.75)], [0.5, m], [1, mix(m, K, 0.55)]] },
    { c: m, to: [[0, mix(m, W, 0.5)], [0.4, mix(m, W, 0.06)], [0.5, mix(m, K, 0.42)], [0.56, mix(m, K, 0.3)], [0.86, mix(m, W, 0.2)], [1, m]], z: 0.88, x: 0.08, y: 0.14 },
    { c: W, a: 0.5, d: chip(9.4, 9.6, 1.5) }, { c: K, a: 0.4, d: chip(14, 14.4, 1.3) }, { c: W, a: 0.34, d: chip(14.1, 14.75, 1.2) },
  ]; },
  /* 灯：整块点亮，越往里越白，光往外晕开 */
  cyber: (c, hi) => [...halo(c, 4.2, 0.95, 8), { c }, ...steps(14, u => ({ c: mix(hi, W, u), a: 0.2, z: 0.96 - u * 0.66 }))],
  /* 落定亮的那一下 */
  lit: (c, hi, on) => [{ c: hi, a: on ? 0 : 0.3, w: 4 }, { c: on ? mix(c, W, 0.6) : mix(hi, W, 0.5) }],
};
/* 上半面的亮面，和旁边一小点 */
const SPEC = {
  hp: [['M', 5.9, 10.9], ['C', 5.5, 8.5, 7, 6.7, 9, 6.9], ['C', 10.6, 7.1, 10.7, 8.2, 9.5, 8.6], ['C', 8.1, 9, 7.4, 9.8, 7.1, 11.1], ['C', 6.9, 11.9, 6.1, 11.8, 5.9, 10.9], ['Z']],
  sta: [['M', 12.7, 4.9], ['L', 6.9, 12.3], ['L', 9.3, 12.3], ['L', 11.7, 9.1], ['Z']],
  luck: [['M', 11.8, 5], ['L', 10, 9.4], ['L', 5.6, 9.75], ['L', 6.9, 10.9], ['L', 11, 10.4], ['Z']],
};
const DOT = [['M', 6.6, 12.6], ['C', 7.2, 12.6, 7.4, 13.5, 7, 13.7], ['C', 6.5, 13.8, 6.1, 12.8, 6.6, 12.6], ['Z']];
const layers = (c, hi, look, light, k) => (MAKE[look] || MAKE.stardust)(c, hi, !!light, k), stack = (k, look, light) => layers(GEM[k][0], GEM[k][1], look, light, k);
/* 三样图形，还有条里的一格、把手：同一叠图层换个轮廓。fit 让三样一样大；fx 把里面的小磨痕按宽窄收一收 */
const FORM = KS.reduce((a, k) => { const S = SHAPE[k]; a[k] = { x: S.x, y: S.y, d: S.d, spec: SPEC[k], dot: DOT, fit: LONG / S.s, fx: 1 }; return a; }, {});
/** 圆角的块，w、h 是几格宽、几格高，r 圆角 */
function block(w, h, r) {
  const l = -w / 2, t = -h / 2, q = r * 0.45, box = (l, t, w, h, r) => [['M', l + r, t], ['L', l + w - r, t], ['C', l + w - q, t, l + w, t + q, l + w, t + r], ['L', l + w, t + h - r], ['C', l + w, t + h - q, l + w - q, t + h, l + w - r, t + h], ['L', l + r, t + h], ['C', l + q, t + h, l, t + h - q, l, t + h - r], ['L', l, t + r], ['C', l, t + q, l + q, t, l + r, t], ['Z']];
  const f = Math.min(1, w / LONG), g = f * 0.6; return { x: 0, y: 0, d: box(l, t, w, h, r), spec: [['M', l + r, t + g], ['L', l + w - r, t + g], ['L', l + w - r - g, t + g * 2.4], ['L', l + r, t + g * 2.4], ['Z']], fit: 1, fx: f, w, h };
}
/* 磨痕写在 24 格里；块的中心是 0，挪过去、收窄 */
const path = (F, l) => (!l.d ? F.d : typeof l.d === 'string' ? F[l.d] : F.x ? l.d : l.d.map(q => [q[0], ...q.slice(1).map(v => (v - 12) * F.fx)]));

/* 横竖各缩多少。块是长的，按比例缩会一头厚一头薄，所以四边收进去一样多 */
const thin = (F, l) => { const z = l.z || 1; return F.w ? [F.w, F.h].map(v => 1 - LONG * (1 - z) * 0.5 * F.fx / v) : [z * F.fit, z * F.fit]; };
/** 画一张小图：F 轮廓，list 图层，w、h 多少像素，g 一格几像素。make(w, h) 要一块小画布 */
function print(make, F, list, w, h, g) {
  const q = make(w, h), c = q.getContext('2d'); c.lineJoin = c.lineCap = 'round';
  list.forEach(l => {
    const [z, zy] = thin(F, l); c.setTransform(g * z, 0, 0, g * zy, w / 2 + (l.x || 0) * F.fx * g, h / 2 + (l.y || 0) * g); c.translate(-F.x, -F.y); trace(c, path(F, l)); c.globalAlpha = l.a == null ? 1 : l.a;
    let f = l.c; if (l.to) { f = c.createLinearGradient(0, F.y - LONG / 2, 0, F.y + LONG / 2); (Array.isArray(l.to) ? l.to : [[0, l.c], [1, l.to]]).forEach(v => f.addColorStop(v[0], v[1])); }
    if (l.w) { c.strokeStyle = f; c.lineWidth = l.w / z; c.stroke(); } else { c.fillStyle = f; c.fill(); }
  });
  return q;
}
/** 同一叠写成背景图，给普通视图用。不写渐变。w、h 是框几格宽、几格高 */
function svg(F, list, w, h) {
  const n = v => Math.round(v * 100) / 100, D = d => d.map(q => q[0] + q.slice(1).map(n).join(' ')).join('');
  const body = list.map(l => { const [z, zy] = thin(F, l).map(n), a = n(l.a == null ? 1 : l.a), c = !l.to ? l.c : Array.isArray(l.to) ? l.to[1][1] : mix(l.c, l.to, 0.4); return `<path d='${D(path(F, l))}' transform='translate(${n(F.x * (1 - z) + (l.x || 0) * F.fx)} ${n(F.y * (1 - zy) + (l.y || 0))}) scale(${z} ${zy})' ${l.w ? `fill='none' stroke='${c}' stroke-width='${n(l.w / z)}' stroke-opacity='${a}'` : `fill='${c}' fill-opacity='${a}'`}/>`; }).join('');
  return `background-image:url("data:image/svg+xml,${`<svg xmlns='http://www.w3.org/2000/svg' viewBox='${n(F.x - w / 2)} ${n(F.y - h / 2)} ${n(w)} ${n(h)}' preserveAspectRatio='none' stroke-linejoin='round' stroke-linecap='round'>${body}</svg>`.replace(/</g, '%3C').replace(/>/g, '%3E').replace(/#/g, '%23')}")`;
}
const stamp = (make, k, look, light, px) => print(make, FORM[k], stack(k, look, light), px, px, px / BOX);
const css = (k, look, light) => svg(FORM[k], stack(k, look, light), BOX, BOX);
module.exports = { KS, TINT, BOX, LONG, mix, stamp, css, stack, layers, block, print, svg };
