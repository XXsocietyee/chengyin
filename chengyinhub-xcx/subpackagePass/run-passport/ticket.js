// 合上以后升上来的那张票：位置照小程序现在这一页票夹（subpackageMember/signup 的 .deck、.wc、.gbg、.signup-scrim），那边改了这里要跟。不碰 wx
const { stillScale } = require('./lib/core/canvas.js');
const { device } = require('./print-gl.js');
const { face } = require('./stardust-ticket.js');
const { ticket: slot, wallAt } = require('./stardust-move.js');

// 票夹的背景：封面铺满，糊开 120rpx，颜色浓一点，再压暗。小程序画布不一定有模糊滤镜，在一张小图上自己算
function mist(make, im, sw, sh) {
  const k = 48 / sw, w = 48, h = Math.round(sh * k), c = make(w, h), x = c.getContext('2d'), u = sw / 750, W = (sw + 154 * u) * 1.15 * k, H = (sh + 154 * u) * 1.15 * k, z = Math.max(W / im.width, H / im.height), M = Math.ceil((W - w) / 2), N = Math.ceil((H - h) / 2);
  const d = make(w + 2 * M, h + 2 * N), y = d.getContext('2d'), a = d.width, b = d.height; y.drawImage(im, (a - im.width * z) / 2, (b - im.height * z) / 2, im.width * z, im.height * z);
  let P = Float32Array.from(y.getImageData(0, 0, a, b).data); const s = 120 * u * 1.15 * k, r = Math.ceil(s * 2.6), G = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * s * s))), sum = G.reduce((q, v) => q + v, 0);
  for (const [st, n, o, m] of [[4, a, a * 4, b], [a * 4, b, 4, a]]) { const Q = new Float32Array(P.length); for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) for (let v = 0; v < 4; v++) { let q = 0; for (let e = Math.max(-r, -i); e <= Math.min(r, n - 1 - i); e++) q += P[j * o + (i + e) * st + v] * G[e + r]; Q[j * o + i * st + v] = q / sum; } P = Q; }
  const out = x.createImageData(w, h), D = out.data;
  for (let j = 0; j < h; j++) { const v = (j + .5) / h, dark = v < .62 ? .3 : .3 + .25 * (v - .62) / .38; for (let i = 0; i < w; i++) { const q = ((j + N) * a + i + M) * 4, p = (j * w + i) * 4, g = P[q] * .213 + P[q + 1] * .715 + P[q + 2] * .072, al = P[q + 3] / 255; for (let n = 0; n < 3; n++) D[p + n] = ((g + (P[q + n] - g) * 1.2) + 5 * (1 - al)) * (1 - dark); D[p + 3] = 255; } }
  x.putImageData(out, 0, 0); d.width = d.height = 1; return c;
}
// 票夹停稳时左右各露出来的那一截：进来以前从票夹上剪下来的一张长条（subpackagePass/enter/sides.js），左半贴左边、右半贴右边，里侧和上下是淡的
const SIDE = { over: 12, more: 24 };
function sides(x, near, k, sw, D) { const w = near.width / 2, y = (k.y - SIDE.over) * D, h = (k.h + SIDE.more) * D; x.drawImage(near, 0, 0, w, near.height, 0, y, k.x * D, h); x.drawImage(near, w, 0, w, near.height, (sw - k.x) * D, y, k.x * D, h); }
// 糊好的底铺满整屏，加上左右两张
function dress(make, base, near, sw, sh, D) { const c = make(sw * D, sh * D), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(base, 0, 0, c.width, c.height); if (near) sides(x, near, slot(sw, sh), sw, D); base.width = base.height = 1; return c; }
// 票夹停稳的那一格画成一张：换过去的时候盖在真票夹上，等它的画布、左右两张都好了再淡掉。base 是哪一套的底
function poster(make, t, sw, sh, D, base = mist) { const k = slot(sw, sh), f = face(make, t, k, D), c = dress(make, base(make, t.image, sw, sh), t.near, sw, sh, D); c.getContext('2d').drawImage(f, k.x * D, k.y * D, k.w * D, k.h * D); f.width = f.height = 1; return c; }
const VS = 'attribute vec2 a;uniform vec2 uR;uniform vec4 uQ4;uniform vec2 uCS;varying vec2 v;void main(){v=a;vec2 q=(a-.5)*uQ4.zw,p=(uQ4.xy+vec2(uCS.x*q.x-uCS.y*q.y,uCS.y*q.x+uCS.x*q.y))/uR*2.-1.;gl_Position=vec4(p.x,-p.y,0.,1.);}';
const FS = 'precision highp float;varying vec2 v;uniform sampler2D uT;uniform float uAl;void main(){gl_FragColor=texture2D(uT,v)*uAl;}';
// 票夹那张票和它的底，纸本、城市、末世三套共用（星尘自己画在书的着色器里）。t：{image 封面, title, sub, tag}，没有就回 null。没有封面的，票夹的底就是黑的，照样从桌面慢慢过去
// draw({y 往下多少, rz 歪几度, s 大小, bg 底多亮}, al 整个看得见几成)；veil(几成) 盖一层黑
function lifter(gl, { sw, sh }, make, t, dpr) {
  if (!t) return null;
  const E = device(gl), k = slot(sw, sh), P = E.program(VS, FS, ['a'], 'ticket'), c = E.tex(face(make, t, k, Math.min(dpr, stillScale(sw, sh)))), ink = E.blank(1, 1, new Uint8Array([5, 5, 5, 255])), m = t.image ? E.tex(t.near ? dress(make, mist(make, t.image, sw, sh), t.near, sw, sh, Math.min(dpr, 1.5)) : mist(make, t.image, sw, sh)) : ink; gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  const put = (q, x, y, w, h, rz, al) => { const a = rz * Math.PI / 180; E.bind(0, q); E.set(P, { uR: [sw, sh], uQ4: [x, y, w, h], uCS: [Math.cos(a), Math.sin(a)], uAl: al }); E.plain(); }, ready = () => { E.over(); gl.disable(gl.CULL_FACE); };
  return {
    // 底先慢慢盖住桌面，票再压在上面；票还没来就只有底
    wall(t, al = 1) { const a = wallAt(t) * al; if (a > 0) { ready(); put(m, sw / 2, sh / 2, sw, sh, 0, a); } },
    draw(r, al = 1) { ready(); put(c, k.x + k.w / 2, k.y + k.h / 2 + r.y, k.w * r.s, k.h * r.s, r.rz, al); },
    veil(al) { ready(); put(ink, sw / 2, sh / 2, sw, sh, 0, al); }, off: E.off,
  };
}

module.exports = { slot, lifter, dress, poster };
