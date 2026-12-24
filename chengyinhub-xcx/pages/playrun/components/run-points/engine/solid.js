// 实心的心、闪电、星：四套材质各是一叠图层，从下往上。画布画成小图、普通视图写成 SVG，用的是同一叠，所以两边一样。
const { SHAPE, FOLD, trace } = require('./glyph.js');
const KS = ['hp', 'sta', 'luck'], INK = '#1a1008'; /* ds-ok 描边的墨 */
const TINT = { /* ds-ok 三样各自的颜色，照网页 */
  dark: { hp: ['#ff8d7e', '#ffe3dc'], sta: ['#f5c66a', '#fff1cf'], luck: ['#7fdca0', '#e2ffe9'] }, /* ds-ok */
  light: { hp: ['#b23a2e', '#c9503f'], sta: ['#94660a', '#ad7c18'], luck: ['#1d7a45', '#2f9158'] }, /* ds-ok */
};
const BOX = 23, LONG = 14.5, W = '#ffffff', K = '#000000'; /* ds-ok 高光和暗面 */      // 小图是 24 格里的 23 格见方，图形本身长 14.5 格，四边留给光和影子
const mix = (a, b, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.substr(i, 2), 16) * (1 - t) + parseInt(b.substr(i, 2), 16) * t).toString(16).padStart(2, '0')).join('');
const cut = (...p) => p.reduce((a, q) => a.concat([['M', q[0], q[1]], ['L', q[2], q[3]]]), []);
/* 一层：c 颜色（to：从上往下渐到这个色），a 多透，w 描多粗（不写是填满），x y 挪多少，z 缩多少，d 换一条轮廓 */
const MAKE = {
  /* 亮面：上亮下沉，左上一片反光，边上一道细光 */
  stardust: (c, hi, on) => [...(on ? [{ c: INK, w: 2.6 }] : [{ c, a: 0.16, w: 4.4 }, { c, a: 0.2, w: 2.4 }]), { c: mix(c, W, on ? 0.12 : 0.22), to: mix(c, K, 0.2) }, { c: W, a: on ? 0.2 : 0.34, x: -0.9, y: -1.1, z: 0.62 }, { c: W, a: on ? 0.35 : 0.6, x: -1.2, y: -1.7, z: 0.26 }, { c: on ? mix(c, W, 0.5) : hi, w: 0.9 }],
  /* 剪纸：影子、白纸边、折过一道的色纸 */
  paper: (c, hi, on) => [{ c: K, a: 0.3, w: 3, x: 0.7, y: 1.4 }, { c: K, a: 0.3, x: 0.7, y: 1.4 }, { c: '#f8f0df', w: 3.2 }, { c: on ? c : mix(c, '#c8402e', 0.12) }, { c: K, a: 0.14, d: 'fold' }], /* ds-ok 纸边 */
  /* 旧金属：黑边、压出来的一圈棱、暗的一半、几道划痕 */
  survival: (c, hi, on) => { const m = mix(c, '#6b5a46', on ? 0.22 : 0.34); return [{ c: K, a: 0.4, w: 2, y: 1.1 }, { c: '#1d160f', w: 2.2 }, { c: mix(m, W, 0.2), to: mix(m, K, 0.22) }, { c: K, a: 0.2, d: 'fold' }, { c: K, a: 0.4, w: 0.7, z: 0.72, x: 0.2, y: 0.3 }, { c: W, a: 0.42, w: 0.6, z: 0.72 }, { c: W, a: 0.6, w: 0.45, d: cut([9, 12.6, 13.6, 11], [10.6, 14.4, 13, 13.1]) }, { c: K, a: 0.45, w: 0.5, d: cut([9, 11.4, 11.4, 9.6], [11.6, 12.6, 14.4, 11.4]) }]; }, /* ds-ok 旧金属 */
  /* 灯管：外面晕开，整块点亮，里面一圈更白的灯丝 */
  cyber: (c, hi) => [{ c, a: 0.12, w: 7 }, { c, a: 0.18, w: 4.6 }, { c, a: 0.34, w: 2.4 }, { c }, { c: hi, a: 0.5, z: 0.74 }, { c: W, a: 0.95, w: 1, z: 0.7 }],
  /* 落定亮的那一下 */
  lit: (c, hi, on) => [{ c: hi, a: on ? 0 : 0.3, w: 4 }, { c: on ? mix(c, W, 0.6) : mix(hi, W, 0.5) }],
};
const stack = (k, look, light) => { const t = TINT[light ? 'light' : 'dark'][k]; return (MAKE[look] || MAKE.stardust)(t[0], t[1], !!light); };
const path = (k, l) => (l.d === 'fold' ? FOLD[k] : l.d || SHAPE[k].d);

/** 画一张小图，px 是它的边长（一像素就是一像素）。make(w, h) 要一块小画布 */
function stamp(make, k, look, light, px) {
  const q = make(px, px), c = q.getContext('2d'), S = SHAPE[k], g = px / BOX; c.lineJoin = c.lineCap = 'round';
  stack(k, look, light).forEach(l => {
    const z = l.z || 1; c.setTransform(g * z, 0, 0, g * z, px / 2 + (l.x || 0) * g, px / 2 + (l.y || 0) * g); c.translate(-S.x, -S.y); trace(c, k, path(k, l)); c.globalAlpha = l.a == null ? 1 : l.a;
    let f = l.c; if (l.to) { f = c.createLinearGradient(0, S.y - LONG / 2, 0, S.y + LONG / 2); f.addColorStop(0, l.c); f.addColorStop(1, l.to); }
    if (l.w) { c.strokeStyle = f; c.lineWidth = l.w / z; c.stroke(); } else { c.fillStyle = f; c.fill(); }
  });
  return q;
}
/** 同一叠写成背景图，给普通视图用。不写渐变 */
function css(k, look, light) {
  const S = SHAPE[k], n = v => Math.round(v * 100) / 100, D = d => d.map(q => q[0] + q.slice(1).map(n).join(' ')).join('');
  const body = stack(k, look, light).map(l => { const z = l.z || 1, a = l.a == null ? 1 : l.a, c = l.to ? mix(l.c, l.to, 0.4) : l.c; return `<path d='${D(path(k, l))}' transform='translate(${n(S.x * (1 - z) + (l.x || 0))} ${n(S.y * (1 - z) + (l.y || 0))}) scale(${z})' ${l.w ? `fill='none' stroke='${c}' stroke-width='${n(l.w / z)}' stroke-opacity='${a}'` : `fill='${c}' fill-opacity='${a}'`}/>`; }).join('');
  return `background-image:url("data:image/svg+xml,${`<svg xmlns='http://www.w3.org/2000/svg' viewBox='${n(S.x - BOX / 2)} ${n(S.y - BOX / 2)} ${BOX} ${BOX}' stroke-linejoin='round' stroke-linecap='round'>${body}</svg>`.replace(/</g, '%3C').replace(/>/g, '%3E').replace(/#/g, '%23')}")`;
}
module.exports = { KS, TINT, BOX, LONG, stamp, css };
