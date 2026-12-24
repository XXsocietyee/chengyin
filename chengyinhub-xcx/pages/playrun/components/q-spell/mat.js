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
    const { width: cw, height: ch } = st.canvas;
    st.ctx.clearRect(0, 0, cw, ch);
    st.ctx.drawImage(img.canvas, 0, 0, cw, ch);
  };
  return me;
}

// 服务器只给缺口椭圆 0.94 以外的笔画，里面是什么字手机不知道。毛边有的地方缩到椭圆里面，那一条纸上的墨照着已经露出来的那一截顺着往里续：
// 在 EDGE 这一圈（刚好在断口外面）上找出每一笔，往外看几步认它的走向，沿走向续到 DEEP（毛边最深缩到 0.69）。续的是猜的，不是题里带来的
const DEEP = 0.6, RING = 720, FAR = 0.45, WIDE = 60, SLIM = 0.12;
function onward(a, w, h, o, EDGE) {
  const s = a.slice(), cx = w * (0.5 + o[0]), cy = h * (0.5 + o[1]), rx = w * Math.sqrt(0.152), ry = h * Math.sqrt(0.14), turn = 2 * Math.PI / RING;
  const at = (k, e) => { const x = Math.round(cx + Math.cos(k * turn) * rx * e), y = Math.round(cy + Math.sin(k * turn) * ry * e); return x >= 0 && x < w && y >= 0 && y < h ? s[y * w + x] : 0; };
  const pt = (k, e) => [Math.cos(k * turn) * e, Math.sin(k * turn) * e], L = [];
  let k0 = 0;
  while (k0 < RING && at(k0, EDGE) > 0.5) k0 += 1;
  for (let k = k0 + 1, st = -1; k <= k0 + RING; k += 1) {
    const on = at(k, EDGE) > 0.5;
    if (on && st < 0) st = k;
    if (on || st < 0) continue;
    const c = (st + k - 1) / 2, p = pt(c, EDGE), r = { a: st - 1, b: k, d: [-p[0] / EDGE, -p[1] / EDGE] };
    let q = Math.round(c), far = null;
    for (let e = EDGE + 0.02; e < EDGE + 0.15; e += 0.02) {   // 只跟着这一笔走，不把挨着的别的笔算进来
      const near = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6].find((n) => at(q + n, e) > 0.5);
      if (near == null) break;
      let lo = q + near, hi = lo;
      while (hi - lo < 90 && at(lo - 1, e) > 0.5) lo -= 1;
      while (hi - lo < 90 && at(hi + 1, e) > 0.5) hi += 1;
      far = pt((lo + hi) / 2, e); q = Math.round((lo + hi) / 2);
    }
    if (far) { const u = p[0] - far[0], v = p[1] - far[1], n = Math.hypot(u, v) || 1; if ((u * r.d[0] + v * r.d[1]) / n > 0.5) r.d = [u / n, v / n]; }   // 贴着边走的那种认不准，直着往圆心续
    L.push(r); st = -1;
  }
  for (let y = 0, i = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1, i += 1) {
      const X = (x - cx) / rx, Y = (y - cy) / ry, e2 = X * X + Y * Y;
      if (e2 >= EDGE * EDGE) continue;
      a[i] = 0;
      if (e2 < DEEP * DEEP) continue;
      const e = Math.sqrt(e2);
      for (let n = 0; n < L.length && !a[i]; n += 1) {
        const r = L[n], b = X * r.d[0] + Y * r.d[1], t = b + Math.sqrt(b * b - e2 + EDGE * EDGE);   // 逆着走向退回到 EDGE 那一圈
        if (t > FAR || t > (EDGE - e) * 2.5 || (r.b - r.a > WIDE && e < EDGE - SLIM)) continue;
        let k = Math.atan2(Y - t * r.d[1], X - t * r.d[0]) / turn;
        while (k < r.a) k += RING;
        if (k <= r.b) a[i] = at(Math.round(k), EDGE);
      }
    }
  }
  return a;
}
// 残笔的墨形：和 glyph 同一个算法，只是墨多大不用量，用服务器给的 box（千分之一个字）
function stub(s, w, h, st, o) {
  const a = new Float32Array(w * h), m = offscreen(w, h), u = h * 0.9 / 1000, [x0, y0, x1, y1] = s.box, gw = (x1 - x0) * u, gh = (y1 - y0) * u;
  if (!m) return a;
  const k = Math.min(1.25, (w * 0.84) / gw, (h * 0.84) / gh), kx = (st ? Math.min(k * st, (w * 0.88) / gw) : k) * u, ky = (st ? Math.min(k * st, (h * 0.9) / gh) : k) * u, c = m.ctx;
  c.fillStyle = '#fff'; /* ds-ok 只当遮罩用 */
  c.beginPath();
  s.d.forEach((r) => { for (let i = 0; i + 1 < r.length; i += 2) c[i ? 'lineTo' : 'moveTo'](w / 2 + (r[i] - (x0 + x1) / 2) * kx, h / 2 + (r[i + 1] - (y0 + y1) / 2) * ky); c.closePath(); });
  c.fill('evenodd');
  const d = c.getImageData(0, 0, w, h).data;
  for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] / 255;
  m.canvas.width = m.canvas.height = 1;
  return onward(a, w, h, o, st ? 1.03 : 0.96);   // 灯牌的字放大了 1.06 倍，断口跟着往外
}

module.exports = { stub, Mat, glyph: kit.glyph, tube: kit.tube, blur: kit.blur };
