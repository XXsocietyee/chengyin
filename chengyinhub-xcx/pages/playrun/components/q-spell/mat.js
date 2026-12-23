'use strict';
// 材质用 q-kit/mat.js。这里只补选字自己要的：直接算摸过、断网暗回去，和没有 webgl 时的简单画法。
const { mix, hex, smooth, fb } = require('../q-kit/u.js');
const { offscreen } = require('../q-kit/stage.js');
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
  let n = 7;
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
  // 开场就显出来：far(x, y) 是离该显的地方多远（像素，里面是负的）。边上毛一点，不露方框
  me.show = (far) => {
    for (let y = 0; y < gh; y++) for (let q = 0; q < gw; q++) { const i = y * gw + q, a = 1 - smooth(-4, 14, far(q * 4 + 2, y * 4 + 2) + (fb(q * 2.6, y * 2.6) - 0.5) * 22); if (a > me.R[i]) me.R[i] = a; }
    me.dirty = true;
  };
  // 缺口外圈抹淡淡一道：ring(x, y) 回 0～1
  me.rim = (ring) => {
    for (let y = 0; y < gh; y++) for (let q = 0; q < gw; q++) { const i = y * gw + q, a = ring(q * 4 + 2, y * 4 + 2); if (a > me.R[i]) me.R[i] = a; }
    me.dirty = true;
  };
  // 断网没交上：那几条线路暗下来，再摸一遍就是再交一次
  me.dark = (t) => { me.co.forEach((c) => { if (t(c, hw)) Object.assign(c, { t0: -1, die: -1, spent: false }); }); me.dirty = true; };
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

// 残笔的墨形：和 glyph 同一个算法，只是墨多大不用量，用服务器给的 box（千分之一个字）。hole 给了就把缺口里先填满：
// 灯管要收成中线，断口直接收会缩短、开叉；连着缺口一起收，线就一直走到缺口边上，里面那截画的时候反正抹掉
function stub(s, w, h, st, hole) {
  const a = new Float32Array(w * h), m = offscreen(w, h), u = h * 0.9 / 1000, [x0, y0, x1, y1] = s.box, gw = (x1 - x0) * u, gh = (y1 - y0) * u;
  if (!m) return a;
  const k = Math.min(1.25, (w * 0.84) / gw, (h * 0.84) / gh), kx = (st ? Math.min(k * st, (w * 0.88) / gw) : k) * u, ky = (st ? Math.min(k * st, (h * 0.9) / gh) : k) * u, c = m.ctx;
  c.fillStyle = '#fff'; /* ds-ok 只当遮罩用 */
  c.beginPath();
  s.d.forEach((r) => { for (let i = 0; i + 1 < r.length; i += 2) c[i ? 'lineTo' : 'moveTo'](w / 2 + (r[i] - (x0 + x1) / 2) * kx, h / 2 + (r[i + 1] - (y0 + y1) / 2) * ky); c.closePath(); });
  c.fill('evenodd');
  const d = c.getImageData(0, 0, w, h).data;
  for (let i = 0; i < a.length; i++) a[i] = hole && hole(i % w, i / w | 0) ? 1 : d[i * 4 + 3] / 255;
  m.canvas.width = m.canvas.height = 1;
  return a;
}

module.exports = { stub, Mat, glyph: kit.glyph, tube: kit.tube, blur: kit.blur };
