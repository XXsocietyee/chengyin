'use strict';
// 材质用 q-kit/mat.js。这里只补选字自己要的：直接算摸过、断网暗回去、答错整块坏一下，和没有 webgl 时的简单画法。
const { mix, hex, fb } = require('../q-kit/u.js');
const kit = require('../q-kit/mat.js');

// 没有 webgl：给 q-kit 一个什么都不做的 gl，手感和灯管线路照旧用它的，只把画换掉
function blankGl(keep) {
  const gl = { LINK_STATUS: 1, ACTIVE_UNIFORMS: 0, LUMINANCE: 'L', RGBA: 'RGBA' };
  ['shaderSource', 'compileShader', 'deleteShader', 'attachShader', 'bindAttribLocation', 'linkProgram', 'useProgram', 'deleteProgram', 'createBuffer', 'bindBuffer', 'bufferData', 'enableVertexAttribArray', 'vertexAttribPointer', 'drawArrays', 'deleteBuffer', 'activeTexture', 'bindTexture', 'pixelStorei', 'texParameteri', 'deleteTexture', 'viewport', 'clearColor', 'clear'].forEach((k) => { gl[k] = () => {}; });
  gl.createShader = gl.createProgram = gl.createTexture = () => ({});
  gl.getShaderParameter = () => true;
  gl.getProgramParameter = (p, k) => k;
  gl.texImage2D = (t, l, fmt, w, h, b, f2, ty, data) => { if (fmt === 'L' && w > 1) keep.lit = data; };
  return gl;
}

function Mat(st, o) {
  const { w, h, C, now, board, sheet } = o, cy = C.mat === 'cyber', hw = w >> 1, hh = h >> 1, keep = { lit: null };
  let n = 7, R0 = null;
  // 灯管熄灭的先后有点乱，但每次一样
  const rand = () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
  const me = kit.Mat({ C, now, rand }, { gl: st.gl || blankGl(keep), w, h, board, sheet, bad: o.bad });
  const { gw, gh } = me;
  const each = (t, fn) => { for (let y = 0; y < gh; y++) for (let q = 0; q < gw; q++) if (t(q * 4 + 2, y * 4 + 2)) fn(y * gw + q); };

  // 直接算摸过。灯管按一条线路算
  me.soak = (t) => {
    each(t, (i) => { me.R[i] = 1; });
    me.co.forEach((c) => { if (c.px.some((p) => t((p % hw) * 2, (p / hw | 0) * 2))) Object.assign(c, { bad: false, die: -1, arr: null, t0: Math.max(0, now() - 9) }); });
    me.dirty = true;
  };
  // 断网没交上：那几条线路暗下来，再摸一遍就是再交一次
  me.dark = (t) => { me.co.forEach((c) => { if (t(c, hw)) Object.assign(c, { t0: -1, die: -1, spent: false }); }); me.dirty = true; };
  // 答错：k 1 最坏，0 复原。墨和显影褪掉一片又回来
  me.hurt = (k) => {
    if (cy || (!R0 && k <= 0)) return;
    if (!R0) R0 = me.R.slice();
    for (let i = 0; i < R0.length; i++) me.R[i] = R0[i] * (1 - k * Math.min(1, 0.35 + fb((i % gw) * 5.2 + 40, (i / gw | 0) * 5.2) * 0.9));
    if (k <= 0) R0 = null;
    me.dirty = true;
  };
  if (st.gl) return me;

  // 一半大小，一格一格算。看得清字、缺口、摸没摸过、补没补上
  const img = st.make2d(hw, hh), P = hex(me.colors.sheet), bare = C.mat === 'survival', s = bare ? [0, 0, w, h] : sheet;
  const ink = hex(cy ? C.neon : C.mat === 'stardust' ? '#141414' /* ds-ok */ : C.k), gold = hex(cy ? '#7fd4ff' /* ds-ok */ : C.gold);
  me.draw = () => {
    me.dirty = false;
    const im = img.ctx.createImageData(hw, hh), d = im.data;
    for (let y = 0; y < hh; y++) {
      for (let X = 0; X < hw; X++) {
        const px = X * 2, py = y * 2, i = py * w + px, j = (y * hw + X) * 4;
        const R = cy ? 0.16 + 0.84 * (keep.lit ? keep.lit[y * hw + X] : 0) / 255 : me.R[(py >> 2) * gw + (px >> 2)];
        const hole = me.v[i] < 0 && !me.f[i];
        let a = px >= s[0] && px < s[0] + s[2] && py >= s[1] && py < s[1] + s[3] ? 1 : 0, c = P, t = Math.max(me.g[i], me.l[i] * 0.3) * R;
        if (hole) { t = 0; a *= 0.35; }
        if (bare) { c = ink; a = Math.max(t, hole ? 0.1 : 0.05 * R); t = 0; }
        if (Math.abs(me.v[i]) < 2.5) { c = me.W > 0 ? gold : ink; a = Math.max(a, 0.6); t = 0; }
        for (let k = 0; k < 3; k++) d[j + k] = mix(c[k], ink[k], t);
        d[j + 3] = 255 * a * me.I;
      }
    }
    img.ctx.putImageData(im, 0, 0);
    st.ctx.setTransform(1, 0, 0, 1, 0, 0);
    st.ctx.clearRect(0, 0, w, h);
    st.ctx.drawImage(img.canvas, 0, 0, w, h);
  };
  return me;
}

module.exports = { Mat, glyph: kit.glyph, tube: kit.tube, blur: kit.blur };
