/* 假画布：不出像素，只记下「画了哪张图的哪一格、落在哪、多透明」。
   画到离屏画布再搬过来也认得（内容跟着走）。 */
const PET = /(?:^|[\/_-])(idle|walkf|walkb|walks|walkq|walkr|walk|sniff|cheer|sad|sleep|talk|poke)(?=[@._-]|$)/, WHO = /(peng|douya|gudu|mashu|mian)/;
const N = { idle: 32, walk: 16, walkr: 16, walkf: 16, walkb: 16, walks: 16, walkq: 16, sniff: 24, cheer: 14, sad: 16, sleep: 16, talk: 24, poke: 20 };
const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
const at = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
class FakeImage {
  constructor(env) { this._e = env; this._s = ''; this.onload = null; this.onerror = null; this.complete = false; this.width = this.height = this.naturalWidth = this.naturalHeight = 0; env.images.add(this); }
  get src() { return this._s; }
  set src(v) {
    v = v == null ? '' : String(v); this._s = v; this.complete = false; this.width = this.height = this.naturalWidth = this.naturalHeight = 0; const t = this._t = (this._t || 0) + 1, e = this._e;
    if (!v) return; const m = v.match(PET); this.act = m && m[1]; this.who = (v.match(WHO) || [])[1]; e.requests.push({ url: v, act: this.act, who: this.who, t: e.clock.now }); e.peak();
    const r = e.net(v, e.requests.filter(q => q.url === v).length, this); if (r.never) return;
    e.clock.own(() => { if (this._t !== t) return; if (r.fail) { this.onerror && this.onerror({ errMsg: 'fail' }); return; }
      const small = /small|240/.test(v), W = this.act ? (small ? 240 : 360) * 8 : 240, H = this.act ? (small ? 254 : 381) * Math.ceil(N[this.act] / 8) : 240;
      this.width = this.naturalWidth = W; this.height = this.naturalHeight = H; this.complete = true; this.onload && this.onload({}); }, r.ms);
  }
  addEventListener(n, f) { this['on' + n] = f; }
}
const NOOP = new Set(['beginPath', 'closePath', 'moveTo', 'lineTo', 'arc', 'arcTo', 'ellipse', 'rect', 'roundRect', 'quadraticCurveTo', 'bezierCurveTo', 'clip', 'stroke', 'fillText', 'strokeText', 'strokeRect', 'setLineDash', 'putImageData']);
function ctx2d(cv) {
  let m = [1, 0, 0, 1, 0, 0], st = { globalAlpha: 1, globalCompositeOperation: 'source-over' }; const stack = [];
  const op = () => { cv.ops++; };
  const grad = () => ({ addColorStop() {} });
  const base = {
    canvas: cv, save() { stack.push([m.slice(), { ...st }]); }, restore() { const s = stack.pop(); if (s) [m, st] = s; }, reset() { m = [1, 0, 0, 1, 0, 0]; cv.content = []; },
    scale(x, y) { m = mul(m, [x, 0, 0, y, 0, 0]); }, translate(x, y) { m = mul(m, [1, 0, 0, 1, x, y]); }, rotate(a) { const c = Math.cos(a), s = Math.sin(a); m = mul(m, [c, s, -s, c, 0, 0]); },
    transform(...a) { m = mul(m, a); }, setTransform(...a) { m = typeof a[0] === 'object' ? [a[0].a, a[0].b, a[0].c, a[0].d, a[0].e, a[0].f] : a.slice(0, 6); }, resetTransform() { m = [1, 0, 0, 1, 0, 0]; },
    getTransform() { return { a: m[0], b: m[1], c: m[2], d: m[3], e: m[4], f: m[5] }; },
    clearRect(x, y, w, h) { op(); cv.clears++; const a = at(m, x, y), b = at(m, x + w, y + h), l = Math.min(a[0], b[0]), r = Math.max(a[0], b[0]), t = Math.min(a[1], b[1]), d = Math.max(a[1], b[1]); cv.content = cv.content.filter(c => !(c.x0 >= l - 1 && c.x1 <= r + 1 && c.y0 >= t - 1 && c.y1 <= d + 1) && !(l <= 0 && t <= 0 && r >= cv.width - 1 && d >= cv.height - 1)); },
    fillRect(x, y, w, h) { op(); if (st.globalCompositeOperation === 'source-over' && st.globalAlpha === 1 && !/rgba?\([^)]*,\s*0?\.\d+\)|gradient/.test(String(st.fillStyle))) { const a = at(m, x, y), b = at(m, x + w, y + h); if (a[0] <= 0 && a[1] <= 0 && b[0] >= cv.width - 1 && b[1] >= cv.height - 1) cv.content = []; } },
    fill() { op(); cv.fills++; }, createLinearGradient: grad, createRadialGradient: grad, createConicGradient: grad, createPattern: () => ({ setTransform() {} }), measureText: t => ({ width: String(t).length * 14 }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    drawImage(im, ...a) {
      op(); let sx = 0, sy = 0, sw = im && im.width, sh = im && im.height, dx, dy, dw, dh; if (a.length >= 8) [sx, sy, sw, sh, dx, dy, dw, dh] = a; else if (a.length >= 4) [dx, dy, dw, dh] = a; else { [dx, dy] = a; dw = sw; dh = sh; }
      if ([sx, sy, sw, sh, dx, dy, dw, dh].some(v => !Number.isFinite(v))) throw new Error('drawImage 收到不是数字的参数：' + a.join(','));
      if (st.globalAlpha <= 0) return; const cvIn = im instanceof FakeCanvas; if (!cvIn && !(im && im.complete && im.width)) { cv.env.blankDraws++; return; }
      const box = (x, y, w, h) => { const p = [at(m, x, y), at(m, x + w, y), at(m, x + w, y + h), at(m, x, y + h)], X = p.map(q => q[0]), Y = p.map(q => q[1]); return { x0: Math.min(...X), x1: Math.max(...X), y0: Math.min(...Y), y1: Math.max(...Y), foot: at(m, x + w / 2, y + h), head: at(m, x + w / 2, y), mirror: m[0] * m[3] - m[1] * m[2] < 0 }; };
      const solid = !/destination|lighter|source-atop|source-in/.test(st.globalCompositeOperation || '');
      if (cvIn) { for (const c of im.content) { const kx = dw / sw, ky = dh / sh, b = box(dx + (c.x0 - sx) * kx, dy + (c.y0 - sy) * ky, (c.x1 - c.x0) * kx, (c.y1 - c.y0) * ky); if (solid) cv.content.push({ ...c, ...b, mirror: c.mirror !== b.mirror, alpha: c.alpha * st.globalAlpha }); } return; }
      if (dw <= 1 && dh <= 1) return; /* 先解图：画一个点 */ if (!im.act) { cv.content.push({ ...box(dx, dy, dw, dh), thing: im.src, alpha: st.globalAlpha }); return; }
      const cw = im.width / 8, chh = im.height / Math.ceil(N[im.act] / 8), f = Math.round(sx / cw) + 8 * Math.round(sy / chh);
      if (Math.abs(sw - cw) > 1 || Math.abs(sh - chh) > 1 || sx + sw > im.width + 1 || sy + sh > im.height + 1 || sx < -1 || sy < -1) cv.env.outside.push(im.act + ' ' + [sx, sy, sw, sh]);
      if (solid) cv.content.push({ ...box(dx, dy, dw, dh), act: im.act, who: im.who, frame: f, alpha: st.globalAlpha, src: im.src });
    }
  };
  return new Proxy(base, { get(t, k) { if (k in t) return t[k]; if (k in st) return st[k]; if (NOOP.has(k)) return () => op(); return undefined; }, set(t, k, v) { st[k] = v; if (k === 'globalCompositeOperation' && v !== 'source-over') cv.env.blend.add(v); return true; } });
}
class FakeCanvas {
  constructor(env, w = 300, h = 150, off) { this.env = env; this._w = w; this._h = h; this.off = !!off; this.content = []; this.ops = this.clears = this.fills = 0; env.canvases.push(this); }
  get width() { return this._w; } set width(v) { this._w = v; this.content = []; this.env.maxSide = Math.max(this.env.maxSide, v); }
  get height() { return this._h; } set height(v) { this._h = v; this.content = []; this.env.maxSide = Math.max(this.env.maxSide, v); }
  getContext(k) { if (k !== '2d') this.env.kinds.add(k); return this._c || (this._c = ctx2d(this)); }
  createImage() { return new FakeImage(this.env); }
  requestAnimationFrame(f) { return this.env.G.requestAnimationFrame(f); } cancelAnimationFrame(i) { this.env.G.cancelAnimationFrame(i); }
  createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  toDataURL() { return ''; } createPath2D() { return new Proxy({}, { get: () => () => {} }); }
}
/* 画面上的宠物：一张画布里属于它的那几层 */
const petOf = cv => cv.content.filter(c => c.act), solidity = l => 1 - l.reduce((a, c) => a * (1 - Math.min(1, c.alpha)), 1);
module.exports = { FakeImage, FakeCanvas, petOf, solidity };
