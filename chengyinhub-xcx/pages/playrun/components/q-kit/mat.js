// 四种材料，同一套输入：底图（字、线、缺口）+ 手摸过的痕迹。石头沾墨、纸洇水、相纸显影、灯管通电。
// 照搬原型 kit/mat.js，只换了画布从哪来。着色器在 mat-glsl.js。
const { clamp, mix, hex, mixHex, noise } = require('./u.js');
const { program, quad, tex, uniforms } = require('./gl.js');
const { offscreen } = require('./stage.js');
const pen = require('./pen.js');
const { NEON } = require('./colors.js');
const { VS, COM, FS } = require('./mat-glsl-packed.js');

const FONT = 'CyMaShan,STKaiti,serif';   // 毛笔字，名字同 skins 的 brush

// 盒式模糊，t 遍，直接改 a
function blur(a, w, h, r, t) {
  const k = 2 * r + 1;
  const b = new Float32Array(a.length);
  for (let n = Math.max(1, t || 1); n > 0; n -= 1) {
    for (let y = 0; y < h; y += 1) {
      let s = 0;
      for (let x = -r; x <= r; x += 1) s += a[y * w + Math.min(w - 1, Math.max(0, x))];
      for (let x = 0; x < w; x += 1) {
        b[y * w + x] = s / k;
        s += a[y * w + Math.min(w - 1, x + r + 1)] - a[y * w + Math.max(0, x - r)];
      }
    }
    for (let x = 0; x < w; x += 1) {
      let s = 0;
      for (let y = -r; y <= r; y += 1) s += b[Math.min(h - 1, Math.max(0, y)) * w + x];
      for (let y = 0; y < h; y += 1) {
        a[y * w + x] = s / k;
        s += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x];
      }
    }
  }
  return a;
}

// 把笔画收成一根中线
function skeleton(a, w, h) {
  const b = new Uint8Array(w * h);
  for (let i = 0; i < b.length; i += 1) b[i] = a[i] > 0.5 ? 1 : 0;
  for (let x = 0; x < w; x += 1) b[x] = b[(h - 1) * w + x] = 0;
  for (let y = 0; y < h; y += 1) b[y * w] = b[y * w + w - 1] = 0;
  let again = true;
  while (again) {
    again = false;
    for (let s = 0; s < 2; s += 1) {
      const cut = [];
      for (let y = 1; y < h - 1; y += 1) {
        for (let x = 1; x < w - 1; x += 1) {
          const i = y * w + x;
          if (!b[i]) continue;
          const p2 = b[i - w];
          const p3 = b[i - w + 1];
          const p4 = b[i + 1];
          const p5 = b[i + w + 1];
          const p6 = b[i + w];
          const p7 = b[i + w - 1];
          const p8 = b[i - 1];
          const p9 = b[i - w - 1];
          const n = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
          if (n < 2 || n > 6) continue;
          const turns = (!p2 && p3) + (!p3 && p4) + (!p4 && p5) + (!p5 && p6)
            + (!p6 && p7) + (!p7 && p8) + (!p8 && p9) + (!p9 && p2);
          if (turns !== 1) continue;
          if (s ? p2 * p4 * p8 || p2 * p6 * p8 : p2 * p4 * p6 || p4 * p6 * p8) continue;
          cut.push(i);
        }
      }
      if (cut.length) again = true;
      for (let j = 0; j < cut.length; j += 1) b[cut[j]] = 0;
    }
  }
  return b;
}

// 字 → 灯管截面（中间 1，边上 0）。r 是管子半径
function tube(a, w, h, r) {
  const hw = w >> 1;
  const hh = h >> 1;
  const half = new Float32Array(hw * hh);
  for (let y = 0; y < hh; y += 1) {
    for (let x = 0; x < hw; x += 1) {
      const i = y * 2 * w + x * 2;
      half[y * hw + x] = (a[i] + a[i + 1] + a[i + w] + a[i + w + 1]) / 4;
    }
  }
  const s = skeleton(half, hw, hh);
  const o = new Float32Array(w * h);
  const R = Math.ceil(r);
  for (let y = 4; y < hh - 4; y += 1) {
    for (let x = 4; x < hw - 4; x += 1) {
      if (!s[y * hw + x]) continue;
      let sx = 0;
      let sy = 0;
      let n = 0;
      for (let v = -4; v <= 4; v += 1) {
        for (let u = -4; u <= 4; u += 1) {
          if (s[(y + v) * hw + x + u]) {
            sx += u;
            sy += v;
            n += 1;
          }
        }
      }
      const X = (x + sx / n) * 2 + 1;
      const Y = (y + sy / n) * 2 + 1;
      for (let v = Math.max(0, (Y - R - 1) | 0); v <= Math.min(h - 1, Y + R + 1); v += 1) {
        for (let u = Math.max(0, (X - R - 1) | 0); u <= Math.min(w - 1, X + R + 1); u += 1) {
          const d = 1 - Math.hypot(u - X, v - Y) / r;
          const i = v * w + u;
          if (d > o[i]) o[i] = d;
        }
      }
    }
  }
  return o;
}

// 墨占到哪。边上那一列只沾了一点就按一点算，不到一个像素也准
function inkBox(d, w, h) {
  const col = new Uint8Array(w);
  const row = new Uint8Array(h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const a = d[(y * w + x) * 4 + 3];
      if (a > col[x]) col[x] = a;
      if (a > row[y]) row[y] = a;
    }
  }
  const ends = (m) => {
    let lo = 0;
    let hi = m.length - 1;
    while (lo < hi && m[lo] < 8) lo += 1;
    while (hi > lo && m[hi] < 8) hi -= 1;
    return [lo + 1 - m[lo] / 255, hi + m[hi] / 255];
  };
  return { x: ends(col), y: ends(row) };
}

// 一个字的墨形，居中撑满 w×h 的格子（实际像素），回 0～1 的 Float32Array。st 再撑大一点，0 就是不撑。
// 原型用 actualBoundingBox 量墨多大；小程序里只有 width 可信，所以先画一遍读出来。
// 每个字读两次像素：都放在打开题的时候做完，别在手动着的时候调。没有画布的地方回全空
function glyph(ch, w, h, st, font) {
  const a = new Float32Array(w * h);
  const z = h * 0.9;
  const face = `${z}px ${font || FONT}`;
  const bw = Math.ceil(Math.max(w, z) * 1.5);
  const bh = Math.ceil(z * 1.6);
  const m = offscreen(bw, bh);
  if (!m) return a;
  const x = m.ctx;
  x.font = face;
  x.textAlign = 'center';
  x.fillStyle = '#fff';   /* ds-ok 画布里的材料色 */
  const oy = Math.round(z * 1.15);
  pen.fill(x, ch, bw / 2, oy, face);
  const box = inkBox(x.getImageData(0, 0, bw, bh).data, bw, bh);
  const gw = box.x[1] - box.x[0];
  const gh = box.y[1] - box.y[0];
  const cx = (box.x[0] + box.x[1]) / 2 - bw / 2;
  const cy = (box.y[0] + box.y[1]) / 2 - oy;
  if (gw > 0 && gh > 0) {
    const k = Math.min(1.25, (w * 0.84) / gw, (h * 0.84) / gh);
    const kx = st ? Math.min(k * st, (w * 0.88) / gw) : k;
    const ky = st ? Math.min(k * st, (h * 0.9) / gh) : k;
    m.canvas.width = w;
    m.canvas.height = h;
    x.font = face;
    x.textAlign = 'center';
    x.fillStyle = '#fff';   /* ds-ok 画布里的材料色 */
    x.translate(w / 2, h / 2);
    x.scale(kx, ky);
    pen.fill(x, ch, -cx, -cy, face);
    const d = x.getImageData(0, 0, w, h).data;
    for (let i = 0; i < a.length; i += 1) a[i] = d[i * 4 + 3] / 255;
  }
  m.canvas.width = m.canvas.height = 1;
  return a;
}

const vec = (c) => hex(c).map((v) => v / 255);

// 纸面 / 相纸 / 招牌的底色
function sheetColor(C) {
  if (C.mat === 'paper') return C.lt ? mixHex(C.bg, '#fffdf4', 0.62) : mixHex(C.bg, '#ffffff', 0.1);
  if (C.mat === 'stardust') return mixHex('#f6f4ee', C.bg, C.lt ? 0 : 0.05);
  return mixHex('#101219', C.lt ? '#2a2c36' : C.bg, 0.3);
}

// var m = Mat(x, { gl, w, h, board:[x,y,w,h], sheet:[x,y,w,h], bad })
//   x：{ C: colors(look, pal), now(): 秒, tock?(频率, 音量), rand?() }
//   gl：stage(…, {type:'webgl', dpr:2}).gl；w、h 是画布实际像素（原型按 2 倍画，着色器里的粗细也按 2 倍，别用 3 倍）
// m.g 字、m.l 线、m.v 缺口距离（像素，负 = 里面，没缺口填 99）、m.f 缺口补了没有（0/1），改完调 m.sync()。
// m.touch(x, y, 新的一笔?) 手摸到；m.line(…) 一段；m.step(dt, now) 每帧，回还动不动；m.draw(now)；
// m.C 从哪里开始收尾，m.W 0～1 由调用者推进；m.I 出现 0～1；m.cover(test) 摸了多少；用完 m.free()。
function Mat(x, o) {
  const { gl, w, h } = o;
  if (!gl) return null;
  const { C } = x;
  const K = C.mat;
  const cy = K === 'cyber';
  const N = w * h;
  const gw = Math.ceil(w / 4);
  const gh = Math.ceil(h / 4);
  const hw = w >> 1;
  const hh = h >> 1;
  const ew = Math.ceil(w / 8);
  const eh = Math.ceil(h / 8);
  const rand = x.rand || Math.random;
  const pr = program(gl, VS, COM + FS[K], o.low);
  const face = quad(gl);
  const uz = 64;
  const board = o.board || o.sheet;
  const sheet = o.sheet || o.board;
  const pp = sheetColor(C);
  const ne = C.neon || NEON.default;
  const map = new Uint8Array(N * 4);
  const F = new Uint8Array(gw * gh * 2);
  const lit = new Uint8Array(hw * hh);
  const E1 = new Float32Array(ew * eh);
  const G = new Uint8Array(ew * eh * 2);
  const dr = new Float32Array(32);
  const t00 = x.now();
  let di = 0;
  let ld = null;
  let dead = false;

  const UNIT = { M: 0, F: 1, N: 2, L: 3, G: 4 };
  const TX = {};
  const put = (n, tw, th, data, fmt) => TX[n].set({ w: tw, h: th, data, fmt }, UNIT[n]);
  Object.keys(UNIT).forEach((n) => {
    TX[n] = tex(gl, null, { repeat: n === 'N', dynamic: n === 'F' || n === 'L' || n === 'G' });
  });
  const q = noise();
  const nd = new Uint8Array(512 * 512 * 2);
  for (let i = 0; i < 262144; i += 1) {
    nd[i * 2] = q.fb[i] * 255;
    nd[i * 2 + 1] = q.wn[i] * 255;
  }
  put('N', 512, 512, nd, gl.LUMINANCE_ALPHA);

  const me = {
    w,
    h,
    gw,
    gh,
    g: new Float32Array(N),
    l: new Float32Array(N),
    v: new Float32Array(N).fill(99),
    f: new Uint8Array(N),
    W: 0,
    I: 1,
    dk: 1,
    calm: false,   // 在等结果：手带起来的水纹赶紧平
    R: new Float32Array(gw * gh),
    Q: new Float32Array(gw * gh),
    C: [w / 2, h / 2],
    co: [],
    r: { survival: 33, paper: 24, stardust: 50, cyber: 17 }[K],
    colors: { sheet: pp, neon: ne },
    dirty: true,
  };

  me.sync = () => {
    for (let i = 0, j = 0; i < N; i += 1, j += 4) {
      map[j] = me.g[i] * 255;
      map[j + 1] = me.l[i] * 255;
      const s = me.v[i] / uz + 0.5;
      map[j + 2] = s < 0 ? 0 : s > 1 ? 255 : s * 255;
      map[j + 3] = me.f[i] * 255;
    }
    put('M', w, h, map, gl.RGBA);
    if (cy) comps();
    else {
      put('L', 1, 1, new Uint8Array(1), gl.LUMINANCE);
      put('G', 1, 1, new Uint8Array(2), gl.LUMINANCE_ALPHA);
    }
    me.dirty = true;
  };

  // 擦掉手摸过的痕迹，test(x, y) 为真的地方
  me.wipe = (test) => {
    for (let y = 0; y < gh; y += 1) {
      for (let i = 0; i < gw; i += 1) {
        if (test(i * 4 + 2, y * 4 + 2)) me.R[y * gw + i] = me.Q[y * gw + i] = 0;
      }
    }
    me.dirty = true;
  };

  // ---- 手 ----
  me.touch = (X, Y, first) => {
    me.C = [X, Y];
    me.dirty = true;
    if (cy) return strike(X, Y);
    if (K === 'stardust' && (first || !ld || Math.hypot(X - ld[0], Y - ld[1]) > 44)) {
      ld = [X, Y];
      dr.set([X, Y, x.now() - t00, first ? 1 : 0.62], (di % 8) * 4);
      di += 1;
    }
    const r = me.r / 2;
    const px = X / 4;
    const py = Y / 4;
    for (let y = Math.max(0, (py - r) | 0); y < Math.min(gh, py + r + 1); y += 1) {
      for (let u = Math.max(0, (px - r) | 0); u < Math.min(gw, px + r + 1); u += 1) {
        const a = (u - px) / r;
        const b = (y - py) / r;
        const z = 1 - a * a - b * b;
        const i = y * gw + u;
        if (z <= 0) continue;
        if (K === 'paper' && (!u || !y || u === gw - 1 || y === gh - 1)) continue;   // 晾干只算里面：最外一圈沾了水就永远不干，旁边也跟着湿
        if (K === 'survival') me.R[i] += (1 - me.R[i]) * z * 0.24;
        else me.Q[i] = Math.min(1, me.Q[i] + z * (K === 'paper' ? 0.3 : 0.2));
      }
    }
    return undefined;
  };

  me.line = (a, b, c, d, first) => {
    const n = Math.max(1, Math.round(Math.hypot(c - a, d - b) / 18));
    for (let i = 1; i <= n; i += 1) me.touch(mix(a, c, i / n), mix(b, d, i / n), first && i === 1);
  };

  me.cover = (test, step) => {
    const st = step || 1;
    let a = 0;
    let n = 0;
    if (cy) {
      me.co.forEach((c) => {
        for (let i = 0; i < c.px.length; i += 3) {
          const p = c.px[i];
          if (test((p % hw) * 2, ((p / hw) | 0) * 2)) {
            n += 1;
            if (c.t0 >= 0 || c.spent) a += 1;
          }
        }
      });
      return n ? a / n : 1;
    }
    for (let y = 0; y < gh; y += st) {
      for (let u = 0; u < gw; u += st) {
        if (test(u * 4 + 2, y * 4 + 2)) {
          n += 1;
          a += Math.min(1, me.R[y * gw + u] * 1.25);
        }
      }
    }
    return n ? a / n : 0;
  };

  // ---- 灯管通电：一段连着的管子是一条线路，电从碰到的地方往两头跑 ----
  function comps() {
    const old = me.co;
    const own = new Int32Array(hw * hh).fill(-1);
    const b = new Uint8Array(hw * hh);
    old.forEach((c, k) => c.px.forEach((p) => {
      own[p] = k;
    }));
    for (let y = 0; y < hh; y += 1) {
      for (let u = 0; u < hw; u += 1) if (me.g[y * 2 * w + u * 2] > 0.12) b[y * hw + u] = 1;
    }
    me.co = [];
    for (let i = 0; i < b.length; i += 1) {
      if (b[i] !== 1) continue;
      const px = [i];
      b[i] = 2;
      for (let j = 0; j < px.length; j += 1) {
        const p = px[j];
        const p0 = p % hw;
        for (let v = -1; v < 2; v += 1) {
          for (let u = -1; u < 2; u += 1) {
            const z = p + v * hw + u;
            if (p0 + u < 0 || p0 + u >= hw || z < 0 || z >= b.length || b[z] !== 1) continue;
            b[z] = 2;
            px.push(z);
          }
        }
      }
      if (px.length < 26) continue;
      const c = { t0: -1, spent: false, die: -1, bad: false, px };
      let on = 0;
      if (old.length) {
        for (let j = 0; j < px.length; j += 1) {
          const k = own[px[j]];
          if (k >= 0 && old[k].t0 >= 0 && old[k].die < 0) on += 1;
        }
      }
      if (o.bad) c.bad = o.bad(c, hw);
      if (!c.bad && on > px.length * 0.5) {
        c.t0 = Math.max(0, x.now() - 9);
        c.arr = null;
      }
      me.co.push(c);
    }
  }

  function run(c, s) {
    const id = new Map();
    const a = new Float32Array(c.px.length).fill(-1);
    const list = [s];
    let mx = 0;
    c.px.forEach((p, i) => id.set(p, i));
    a[s] = 0;
    for (let j = 0; j < list.length; j += 1) {
      const i = list[j];
      const p = c.px[i];
      for (let v = -1; v < 2; v += 1) {
        for (let u = -1; u < 2; u += 1) {
          const z = id.get(p + v * hw + u);
          if (z == null || a[z] >= 0) continue;
          a[z] = a[i] + (u && v ? 1.4 : 1);
          if (a[z] > mx) mx = a[z];
          list.push(z);
        }
      }
    }
    c.arr = a;
    c.sp = Math.max(420, mx / 0.6);
    c.end = mx / c.sp;
    c.t0 = x.now();
    c.die = c.bad ? c.t0 + c.end + 0.35 : -1;
    c.spent = false;
    if (x.tock) x.tock(1900 + rand() * 900, 0.05);
  }

  function strike(X, Y) {
    const r2 = me.r * me.r * 4;
    me.co.forEach((c) => {
      if (c.t0 >= 0) return;
      let b = r2;
      let s = -1;
      for (let i = 0; i < c.px.length; i += 1) {
        const p = c.px[i];
        const dx = (p % hw) * 2 - X;
        const dy = ((p / hw) | 0) * 2 - Y;
        const d = dx * dx + dy * dy;
        if (d < b) {
          b = d;
          s = i;
        }
      }
      if (s >= 0) run(c, s);
    });
  }

  // 全部点亮，从 (X, Y) 往外传
  me.strikeAll = (X, Y) => {
    me.co.forEach((c) => {
      c.bad = false;
      c.die = -1;
      if (c.t0 >= 0) return;
      let b = 1e9;
      let s = 0;
      for (let i = 0; i < c.px.length; i += 2) {
        const p = c.px[i];
        const d = Math.hypot((p % hw) * 2 - X, ((p / hw) | 0) * 2 - Y);
        if (d < b) {
          b = d;
          s = i;
        }
      }
      run(c, s);
      c.t0 += b / (w * 1.4);
    });
  };

  // 灭掉 test(线路, 半宽) 为真的那几条，闪几下再灭
  me.fail = (test) => {
    me.co.forEach((c) => {
      if (c.t0 >= 0 && test(c, hw)) c.die = x.now() + rand() * 0.25;
    });
  };

  function light(now) {
    let act = false;
    lit.fill(0);
    E1.fill(0);
    me.co.forEach((c, ci) => {
      if (c.t0 < 0) return;
      const t = now - c.t0;
      let al = 1;
      if (!c.arr) c.end = 0;
      if (t < c.end + 0.5) act = true;
      if (c.die >= 0 && now > c.die) {
        const e = now - c.die;
        act = true;
        if (e > 0.75) {
          c.t0 = -1;
          c.spent = true;
          return;
        }
        al = Math.sin(e * 90 + ci) + Math.sin(e * 57) > -0.2 + e * 1.6 ? 1 - e * 0.7 : 0.06;
      }
      for (let i = 0; i < c.px.length; i += 1) {
        const p = c.px[i];
        let b = al;
        if (c.arr) {
          const d = t - c.arr[i] / c.sp;
          if (d < 0) continue;
          if (d < 0.22) b *= Math.sin(d * 130 + c.arr[i] * 0.02) > -0.3 ? 1 : 0.35;
        }
        lit[p] = b * 255;
        E1[(((p / hw) | 0) >> 2) * ew + ((p % hw) >> 2)] += b;
      }
    });
    for (let i = 0; i < E1.length; i += 1) E1[i] = Math.min(1, E1[i] / 7);
    const a = blur(E1.slice(), ew, eh, 2, 2);
    const b = blur(a.slice(), ew, eh, 9, 2);
    for (let i = 0; i < a.length; i += 1) {
      G[i * 2] = Math.min(255, a[i] * 330);
      G[i * 2 + 1] = Math.min(255, b[i] * 560);
    }
    put('L', hw, hh, lit, gl.LUMINANCE);
    put('G', ew, eh, G, gl.LUMINANCE_ALPHA);
    return act;
  }

  // ---- 时间 ----
  // 纸：水往四周洇，字跟着浮出来
  function soak() {
    const { R, Q } = me;
    let mx = 0;
    for (let y = 1; y < gh - 1; y += 1) {
      for (let u = 1, i = y * gw + 1; u < gw - 1; u += 1, i += 1) {
        let a = Q[i];
        const b = (Q[i - 1] + Q[i + 1] + Q[i - gw] + Q[i + gw]) * 0.25;
        if (a < 0.003 && b < 0.003) continue;
        a += (b - a) * 0.34;
        a *= me.W > 0 ? 0.955 : 0.9945;
        Q[i] = a;
        if (a > mx) mx = a;
        const z = Math.min(1, a * 1.9);
        if (z > R[i]) R[i] += (z - R[i]) * 0.14;
      }
    }
    return mx;
  }
  // 相纸：药水碰过的地方慢慢显影
  function develop() {
    const { R, Q } = me;
    let mx = 0;
    for (let i = 0; i < Q.length; i += 1) {
      if (Q[i] < 0.004) continue;
      Q[i] *= 0.985;
      if (Q[i] > mx) mx = Q[i];
      R[i] += (1 - R[i]) * Q[i] * 0.035;
    }
    return mx;
  }

  me.step = (dt, now) => {
    let act = false;
    if (cy) act = light(now);
    else if (K !== 'survival') {
      let mx = 0;
      for (let n = Math.max(1, Math.round(dt / 0.016)); n > 0; n -= 1) mx = K === 'paper' ? soak() : develop();
      act = mx > 0.03;
      if (K === 'stardust') {
        if (me.calm) for (let i = 3; i < 32; i += 4) dr[i] *= Math.exp(-dt * 10);
        for (let i = 0; i < 8; i += 1) if (dr[i * 4 + 3] > 0 && now - t00 - dr[i * 4 + 2] < 2.6) act = true;
      }
    }
    if (me.W > 0 && !cy) {
      const rd = me.W * 1.6 * w * 0.95;
      for (let y = 0; y < gh; y += 1) {
        for (let u = 0; u < gw; u += 1) {
          if (Math.hypot(u * 4 - me.C[0], y * 4 - me.C[1]) < rd) {
            const i = y * gw + u;
            me.R[i] += (1 - me.R[i]) * 0.14;
          }
        }
      }
      act = true;
    }
    return act || me.dirty;
  };

  me.draw = (now) => {
    if (dead) return;
    me.dirty = false;
    if (!cy) {
      for (let i = 0; i < me.R.length; i += 1) {
        F[i * 2] = clamp(me.R[i]) * 255;
        F[i * 2 + 1] = clamp(me.Q[i]) * 255;
      }
    }
    pr.use();
    put('F', gw, gh, F, gl.LUMINANCE_ALPHA);
    Object.keys(UNIT).forEach((n) => TX[n].bind(UNIT[n]));
    uniforms(gl, pr, UNIT);
    uniforms(gl, pr, {
      S: [w, h],
      C: me.C,
      B: board,
      R: sheet,
      dr,
      T: now - t00,
      W: me.W,
      I: me.I,
      dk: me.dk,
      lt: C.lt ? 1 : 0,
      uz,
      cb: vec(C.bg),
      ck: vec(C.k),
      ca: vec(cy ? ne : C.gold),
      cp: vec(pp),
      cz: vec('#7fd4ff'),
    });
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    face.draw();
  };

  me.free = () => {
    if (dead) return;
    dead = true;
    Object.keys(TX).forEach((n) => TX[n].free());
    face.free();
    pr.free();
  };
  return me;
}

module.exports = { Mat, glyph, tube, blur };
