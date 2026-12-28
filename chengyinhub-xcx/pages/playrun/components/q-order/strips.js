// 一条一条的材料：撕口、底子、字、显字。算法照搬原型 kinds/order/kind.js，改动：
//   字形外框自己扫像素（微信 measureText 只有 width）；阴影自己糊（不靠画布外的 shadow）；
//   大字判过以后才有（对了是 word，错了是 peek），所以分两段：先只有痕迹，字来了再从痕迹里浮出来（kw 0～1）。
const { clamp: cl, smooth: sm, mix, hex: hx, mixHex: mx, lum, fb, wn } = require('../q-kit/u.js');
const pen = require('../q-kit/pen.js');
const { MAT, D, P, FR, inset } = require('./layout.js');

const rgba = (h, a) => `rgba(${hx(h).join(',')},${a})`;
const FAR = 1e9;

function nz(x, r) {
  const f = Math.floor(x);
  let t = x - f;
  t = t * t * (3 - 2 * t);
  return mix(fb(f, r), fb(f + 1, r), t);
}
function sat(h) {
  const a = hx(h);
  const M = Math.max(...a);
  return M ? (M - Math.min(...a)) / M : 0;
}

// 每种材料用到的颜色，照原型 palette()
function palette(C) {
  const { mat: m, lt } = C;
  const K = {};
  if (m === 'paper') {
    K.sheet = lt ? mx(C.bg, '#fffdf6', 0.5) : mx(C.bg, C.ink, 0.13);
    K.fib = lt ? '#ffffff' : mx(C.bg, C.ink, 0.34);
    K.text = C.ink;
    K.wash = hx(lt ? '#AE2F22' : '#E9705A');
    K.wet = hx(lt ? mx(C.bg, '#6a4a22', 0.8) : '#000000');
  } else if (m === 'survival') {
    K.sheet = mx(C.bg, C.ink, lt ? 0.2 : 0.17);
    K.text = C.ink;
    K.ink = hx(C.k);
  } else if (m === 'cyber') {
    K.sheet = lt ? mx(C.bg, '#0b0f16', 0.9) : mx(C.bg, '#05070b', 0.62);
    K.text = lt ? '#EDF1F6' : C.ink;
    K.tube = sat(C.acc) > 0.35 && lum(C.acc) > 0.3 ? C.acc : '#FF4F64';
    K.tubeA = hx(K.tube);
    K.rim = K.tubeA[2] > 190 && K.tubeA[0] < 160 ? '#FF6A7C' : '#9FD4FF';
  } else {
    K.pap = lt ? 0.97 : 0.88;
    const v = Math.round(K.pap * 255);
    K.sheet = `rgb(${v},${v},${Math.round(v * 0.985)})`;
    K.text = '#141414';
  }
  return K;
}

function blur(a, w, h, r) {
  const t = new Float32Array(a.length);
  const n = r * 2 + 1;
  for (let p = 0; p < 2; p += 1) {
    for (let y = 0; y < h; y += 1) {
      let s = 0;
      for (let x = -r; x <= r; x += 1) s += a[y * w + Math.max(0, Math.min(w - 1, x))];
      for (let x = 0; x < w; x += 1) {
        t[y * w + x] = s / n;
        s += a[y * w + Math.min(w - 1, x + r + 1)] - a[y * w + Math.max(0, x - r)];
      }
    }
    for (let x = 0; x < w; x += 1) {
      let s = 0;
      for (let y = -r; y <= r; y += 1) s += t[Math.max(0, Math.min(h - 1, y)) * w + x];
      for (let y = 0; y < h; y += 1) {
        a[y * w + x] = s / n;
        s += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x];
      }
    }
  }
  return a;
}

function rr(c, x, y, w, h, r) {
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

// G = 排版 + { C, K, make(w, h), reduced }
function createStrips(G) {
  const { W, mat: m, K, C, make } = G;
  const paper = m === 'paper';
  const stone = m === 'survival';
  const neon = m === 'cyber';
  const soft = m === 'stardust' && G.modern;
  const E = new Float32Array(W * D + 1);
  const rw = G.rw * D;
  const ex = G.rx * D;
  const fh = Math.round((G.H + 2 * P) * D);
  let big = 0; // 大字浮出来多少
  let kt = -1; // 大字什么时候到的
  let fM = null;
  let fB = null;

  // ---- 撕口：同一条曲线用在每一条缝上，形状不泄密 ----
  for (let i = 0; i < E.length; i += 1) {
    const x = i / D;
    if (paper) E[i] = (nz(x * 0.32, 40) - 0.5) * 11 + (nz(x * 1.6, 91) - 0.5) * 3.2;
    else if (stone) {
      const a = Math.floor(x / 13);
      E[i] = mix(fb(a * 7, 140), fb(a * 7 + 7, 140), x / 13 - a) * 13 - 6.5 + (nz(x * 1.3, 210) - 0.5) * 1.8;
    }
  }
  const ey = (x) => E[Math.max(0, Math.min(W * D, Math.round(x * D)))];

  function shape(c, h, ins) {
    const s = ins || 0;
    c.beginPath();
    if (neon) {
      c.moveTo(3, 1);
      c.arcTo(W, 1, W, h - 1, 3);
      c.arcTo(W, h - 1, 0, h - 1, 3);
      c.arcTo(0, h - 1, 0, 1, 3);
      c.arcTo(0, 1, W, 1, 3);
      c.closePath();
      return;
    }
    if (!paper && !stone) {
      if (soft) rr(c, 0, 0.5, W, h - 1, Math.min(5, (h - 1) / 2));
      else c.rect(s, 0.5 + s, W - s * 2, h - 1 - s * 2);
      return;
    }
    const j = (x, r) => (s ? s * (0.5 + nz(x * 0.9, r) * 1.1) : 0);
    c.moveTo(j(0, 11), ey(0) + j(0, 60));
    for (let x = 1; x <= W; x += 1) c.lineTo(x, ey(x) + j(x, 60));
    for (let x = 0; x <= h; x += 4) c.lineTo(W - nz(x * 0.3, 17) * 2 - j(x, 13), mix(ey(W), h + ey(W), x / h));
    for (let x = W; x >= 0; x -= 1) c.lineTo(x, h + ey(x) - j(x, 77));
    for (let x = h; x >= 0; x -= 4) c.lineTo(nz(x * 0.3, 23) * 2 + j(x, 19), mix(ey(0), h + ey(0), x / h));
    c.closePath();
  }

  // 每条的纹理各取各的位置，不让纹理泄密
  function grain(c, h, i) {
    const w = W * D;
    const H = Math.round((h + 2 * P) * D);
    const t = make(w, H);
    const im = t.ctx.createImageData(w, H);
    const d = im.data;
    const a = i * 131 + 17;
    const b = i * 57 + 9;
    let o = 0;
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < w; x += 1, o += 4) {
        const n = fb(x * 0.22 + a, y * 0.22 + b);
        const f = wn(x + a, y + b);
        let v = 255;
        let al;
        if (paper) {
          v = n > 0.5 ? 255 : 60;
          al = Math.abs(n - 0.5) * 0.07 + (fb(x * 0.5 + a, y * 3.1 + b) > 0.86 ? 0.02 : 0);
          if (f > 0.994) {
            v = 90;
            al = 0.2;
          }
        } else if (stone) {
          const ch = fb((x + y * 0.55) * 0.5 + a, (y - x * 0.55) * 7 + b);
          const q = (fb(x * 6.3 + a, y * 6.3 + b) - 0.5) * 0.17 + (n - 0.5) * 0.1 + (f - 0.5) * 0.12 + (ch > 0.8 ? -(ch - 0.8) * 0.5 : 0);
          v = q > 0 ? 255 : 0;
          al = Math.abs(q);
        } else if (neon) al = Math.max(0, 0.035 - (y / H) * 0.03) + (f > 0.5 ? 0.012 : 0);
        else {
          v = f > 0.5 ? 255 : 0;
          al = Math.abs(f - 0.5) * 0.13 + (n < 0.5 ? (0.5 - n) * 0.1 : 0);
        }
        d[o] = v;
        d[o + 1] = v;
        d[o + 2] = v;
        d[o + 3] = al * 255;
      }
    }
    t.ctx.putImageData(im, 0, 0);
    c.drawImage(t.canvas, 0, -P, W, h + 2 * P);
    t.free();
  }

  const sheet = (h) => {
    const t = make((W + 2 * P) * D, (h + 2 * P) * D);
    t.ctx.scale(D, D);
    t.ctx.translate(P, P);
    return t;
  };
  function base(i, h, full) {
    const t = sheet(h);
    const c = t.ctx;
    if (paper) {
      shape(c, h);
      c.fillStyle = K.fib;
      c.fill();
    }
    c.save();
    shape(c, h, paper ? 2.6 : 0);
    c.clip();
    c.fillStyle = K.sheet;
    c.fillRect(-P, -P, W + 2 * P, h + 2 * P);
    grain(c, h, i);
    if (soft) {
      // 只在纸片贴图生成时柔化上下边，保留原来的相纸颗粒。
      const fade = c.createLinearGradient(0, 0.5, 0, h - 0.5);
      const edge = Math.min(0.5, 3 / (h - 1));
      fade.addColorStop(0, 'rgba(0,0,0,.52)');
      fade.addColorStop(edge, 'rgba(0,0,0,.92)');
      fade.addColorStop(1 - edge, 'rgba(0,0,0,.92)');
      fade.addColorStop(1, 'rgba(0,0,0,.52)');
      c.globalCompositeOperation = 'destination-in';
      c.fillStyle = fade;
      c.fillRect(0, 0, W, h);
    }
    c.restore();
    if (stone) {
      c.save();
      shape(c, h);
      c.clip();
      c.lineWidth = 2.4;
      c.strokeStyle = 'rgba(0,0,0,.42)';
      c.translate(0, -0.9);
      shape(c, h);
      c.stroke();
      c.lineWidth = 1.5;
      c.strokeStyle = 'rgba(255,255,255,.3)';
      c.translate(0, 1.7);
      shape(c, h);
      c.stroke();
      c.restore();
    }
    if (neon && full) {
      c.save();
      c.lineJoin = 'round';
      shape(c, h);
      c.clip();
      [[15, 0.09], [10, 0.16], [6, 0.36], [3.2, 0.95], [1.3, 1]].forEach((l, k) => {
        c.lineWidth = l[0];
        c.strokeStyle = k > 3 ? 'rgba(255,255,255,.95)' : rgba(K.rim, l[1]);
        c.beginPath();
        rr(c, 4, 4, W - 8, h - 8, 3);
        c.stroke();
      });
      c.restore();
    } else if (neon) {
      shape(c, h);
      c.lineWidth = 1;
      c.strokeStyle = rgba(C.ink, 0.2);
      c.stroke();
      c.fillStyle = rgba(C.ink, 0.3);
      [[6, 6], [W - 6, 6], [6, h - 6], [W - 6, h - 6]].forEach((p) => {
        c.beginPath();
        c.arc(p[0], p[1], 1.3, 0, 7);
        c.fill();
      });
    }
    return t.canvas;
  }
  function write(c, L, y, col) {
    c.font = G.font;
    c.fillStyle = col;
    c.textAlign = 'left';
    c.textBaseline = 'alphabetic';
    const a = (G.h - L.length * G.lh) / 2 + ey(60) * 0.6;
    L.forEach((l, k) => pen.fill(c, l, G.tx, y + a + k * G.lh + G.lh * 0.5 + G.fs * 0.36, G.font));
  }
  function words(h, list) {
    const t = sheet(h);
    list.forEach((L, n) => write(t.ctx, L, n * G.h + (list.length > 1 ? inset(G, n) : 0), K.text));
    return t.canvas;
  }
  function shade(h) {
    const w = Math.ceil((W + 60) / 2);
    const H = Math.ceil((h + 60) / 2);
    const t = make(w, H);
    const c = t.ctx;
    c.scale(0.5, 0.5);
    c.translate(30, 30);
    c.fillStyle = '#000'; /* ds-ok */
    shape(c, h);
    c.fill();
    const im = c.getImageData(0, 0, w, H);
    const a = new Float32Array(w * H);
    for (let i = 0; i < a.length; i += 1) a[i] = im.data[i * 4 + 3];
    blur(a, w, H, 5);
    for (let i = 0; i < a.length; i += 1) im.data[i * 4 + 3] = a[i];
    c.putImageData(im, 0, 0);
    return t.canvas;
  }

  // ---- 大字：竖着排，字要骑在缝上被切开。试一圈大小和位置，取切得最深的 ----
  function fit(word) {
    const t = Array.from(word);
    const { H, n, cw } = G;
    const mg = { cyber: 12, stardust: 10 }[m] || 4;
    if (t.length > 2 && /^[\x20-\x7e’]+$/.test(word) && !/^\d+$/.test(word)) return { rows: [word], lat: 1 };
    const N = t.length;
    const h = H / n;
    const asp = Math.max(1.5, Math.min(2.8, (H - mg * 2) / N / cw));
    let best = null;
    [1, 1.1, 1.2, 1.3].forEach((q) => {
      if (q > 1 && N !== 2) return;
      for (let s = 1; s >= 0.74; s -= 0.02) {
        const u = N === 2 ? 1 + q : N;
        const ce = Math.min(((H - mg * 2) * s) / u, (cw * asp) / q);
        const T = ce * u;
        const z = N === 2 ? [0, ce * q, ce * (1 + q)] : t.map((_, i) => i * ce).concat(T);
        for (let o = 0; o <= 1.001; o += 0.05) {
          const y0 = mg + (H - mg * 2 - T) * o;
          let sc = 9;
          for (let k = 1; k < n; k += 1) {
            const f = k * h - y0;
            let dp = 0;
            for (let i = 0; i < N; i += 1) if (f > z[i] && f < z[i + 1]) dp = Math.min(f - z[i], z[i + 1] - f) / (z[i + 1] - z[i]);
            sc = Math.min(sc, dp);
          }
          sc = Math.min(sc, 0.19) * 5 + (T / H) * 0.5 - Math.abs(o - 0.5) * 0.05 - (q - 1) * 0.12;
          if (!best || sc > best.sc) best = { sc, rows: t, asp, z: z.map((v) => v + y0) };
        }
      }
    });
    return best;
  }
  // 一个字（或一行英文）画出来占哪一块，以落笔点为原点
  function ink(s, font) {
    const w = 130 * Math.max(1, Array.from(s).length) + 60;
    const t = make(w, 220);
    const c = t.ctx;
    c.font = font;
    c.fillStyle = '#fff'; /* ds-ok */
    pen.fill(c, s, 30, 140, font);
    const d = c.getImageData(0, 0, w, 220).data;
    let [l, tp, r, b] = [w, 220, 0, 0];
    for (let y = 0; y < 220; y += 1) {
      for (let x = 0; x < w; x += 1) {
        if (d[(y * w + x) * 4 + 3] < 40) continue;
        if (x < l) l = x;
        if (x > r) r = x;
        if (y < tp) tp = y;
        if (y > b) b = y;
      }
    }
    t.free();
    if (r <= l || b <= tp) return { w: 100, h: 100, x: 50, y: -40 };
    return { w: r - l + 1, h: b - tp + 1, x: (l + r + 1) / 2 - 30, y: (tp + b + 1) / 2 - 140 };
  }
  function paintWord(c, word) {
    const w = fit(word);
    const cw = G.cw - (neon ? 8 : 0);
    const x0 = FR + (neon ? 4 : 0);
    const { H } = G;
    const font = `${MAT[m].wt} 100px ${MAT[m].face}`;
    c.fillStyle = '#fff'; /* ds-ok */
    c.textAlign = 'left';
    c.textBaseline = 'alphabetic';
    w.rows.forEach((ch, i) => {
      const b = ink(ch, font);
      let kx;
      let ky;
      c.save();
      if (w.lat) {
        c.translate(x0 + cw / 2, H / 2);
        c.rotate(Math.PI / 2);
        kx = (H - (neon || m === 'stardust' ? 28 : 16)) / b.w;
        ky = Math.min((cw * 0.9) / b.h, kx * 1.7);
        kx = Math.min(kx, ky * 1.7);
      } else {
        ky = ((w.z[i + 1] - w.z[i]) * 0.93) / b.h;
        kx = (cw * 0.97) / b.w;
        ky = Math.min(ky, kx * Math.max(1.5, w.asp));
        kx = Math.min(kx, ky * 1.4);
        c.translate(x0 + cw / 2, (w.z[i] + w.z[i + 1]) / 2);
      }
      c.scale(kx, ky);
      c.font = font;
      pen.fill(c, ch, -b.x, -b.y, font);
      c.restore();
    });
  }

  // ---- 一条 ----
  function cut(s, y) { // 从整张大字上裁下这一条占的那块
    for (let k = 0; k < s.rh; k += 1) {
      const ly = k / D - P;
      const gy = Math.round((y + ly + P) * D);
      for (let x = 0; x < rw; x += 1) {
        const j = k * rw + x;
        const e = E[Math.min(W * D, ex + x)];
        if (ly < e || ly >= s.h + e || gy < 0 || gy >= fh) s.M[j] = -1;
        else {
          s.M[j] = fM ? fM[gy * rw + x] : 0;
          s.B[j] = fM ? fB[gy * rw + x] : 0;
        }
      }
    }
    s.ok.fill(0);
  }
  function mk(i, h, list, full) {
    const rh = Math.round((h + 2 * P) * D);
    const N = rw * rh;
    const s = { i, h, rw, rh, cur: 0, last: -1, hot: false, dead: 0, bt: 0, bb: 0, off: full ? 0 : i * 37 };
    s.M = new Float32Array(N);
    s.B = new Float32Array(N);
    s.arr = new Float32Array(N).fill(FAR);
    s.lev = stone ? new Float32Array(N) : null;
    s.on = new Uint8Array(rh);
    s.ok = new Uint8Array(rh);
    s.rt = new Float32Array(rh);
    const t = make(rw, rh);
    s.rev = t.canvas;
    s.rc = t.ctx;
    s.im = t.ctx.createImageData(rw, rh);
    s.base = base(i, h, full);
    s.txt = words(h, list);
    if (!full) s.sh = shade(h);
    cut(s, 0);
    return s;
  }
  function halo(s) {
    const k = 8;
    const w = Math.ceil(rw / k) + 24;
    const h = Math.ceil(s.rh / k) + 24;
    const t = make(w, h);
    const a = new Float32Array(w * h);
    const im = t.ctx.createImageData(w, h);
    for (let y = 0; y < s.rh; y += 1) {
      for (let x = 0; x < rw; x += 1) {
        const v = s.M[y * rw + x];
        if (v > 0) a[(((y / k) | 0) + 12) * w + ((x / k) | 0) + 12] += v / (k * k);
      }
    }
    blur(a, w, h, 4);
    for (let x = 0; x < a.length; x += 1) {
      K.tubeA.forEach((v, q) => { im.data[x * 4 + q] = v; });
      im.data[x * 4 + 3] = cl(a[x] * 1.5) * 255;
    }
    t.ctx.putImageData(im, 0, 0);
    s.halo = t.canvas;
  }

  // ---- 显字：四种材料各自怎么回应。a 是工具走过以后过了多久 ----
  function al(d, o, c, a, e, b) {
    const t = b + a * (1 - b);
    if (t < 0.003) {
      d[o + 3] = 0;
      return;
    }
    for (let q = 0; q < 3; q += 1) d[o + q] = (e[q] * b + c[q] * a * (1 - b)) / t;
    d[o + 3] = t * 255;
  }
  const mid = (FR + G.cw / 2) * D; // 城市：字没来以前，先亮一根试灯的直管
  // rows：这一次最多算几行，慢手机上分几帧算完；不给就一次算完
  function dev(s, T, rows) {
    const { rh, M, B, arr, bt, bb, h } = s;
    const kw = s.solo ? 1 : big; // 开场就有自己那一截的，不等
    const d = s.im.data;
    const { set } = MAT[m];
    const ax = ex + s.off;
    const fr = FR * D;
    const late = T < kt + 1.2;
    const y0 = s.cur;
    let y = y0;
    let left = rows || rh;
    for (; y < rh && left > 0; y += 1) {
      if (!s.on[y] || s.ok[y]) continue;
      left -= 1;
      if (T - s.rt[y] > set + 1.2 && !late) s.ok[y] = 1;
      const ly = y / D - P;
      for (let x = 0, i = y * rw, o = i * 4; x < rw; x += 1, i += 1, o += 4) {
        const a = T - arr[i];
        if (M[i] < 0 || (a < 0 && !stone)) {
          d[o + 3] = 0;
          continue;
        }
        const e = E[Math.min(W * D, ex + x)];
        const dt = ly - e;
        const db = h + e - ly;
        const bx = (x - fr) / D;
        let mm = M[i] * kw;
        let b = B[i] * kw;
        let sd = bt && dt < 22 ? bt * (1 - dt / 22) : 0;
        if (bb && db < 22) sd = Math.max(sd, bb * (1 - db / 22));
        if (paper) {
          const n = fb(x * 0.9 + ax, y * 0.9);
          const g = fb(x * 3 + ax, y * 0.7);
          const we = bx + (fb(x * 0.3 + ax, y * 0.3 + 70) - 0.4) * 30 + (g - 0.5) * 5 + (n - 0.5) * 5 - 9 * (1 - cl(a * 0.9));
          let w = sm(-9, 9, we) * sm(0, 0.35, a);
          const th = mix(1.02, 0.4, sm(0.1, 1.5, a - n * 0.55));
          let k = sm(th - 0.13, th + 0.13, b + (g - 0.5) * 0.26 * kw);
          k = mix(k, Math.max(mm, k * 0.5 * mm), sm(1.3, 2.1, a));
          k *= 0.8 + n * 0.24;
          if (sd) {
            k *= 1 - sm(0.2, 0.85, sd + (n - 0.5) * 0.5);
            k = Math.max(k, sd * sd * sm(0.42, 0.7, g * 0.5 + b * 0.5) * 0.5 * cl(a * 2));
            w = Math.min(1, w + sd * 0.7 * w);
          }
          k = cl(k) * sm(0, 0.35, a) * (w > 0.02 ? 1 : 0);
          al(d, o, K.wet, w * (0.13 + (g - 0.5) * 0.05 + (n - 0.5) * 0.06) + sd * w * 0.22, K.wash, k);
        } else if (stone) {
          const L = s.lev[i];
          if (!L) {
            d[o + 3] = 0;
            continue;
          }
          const n = fb(x * 0.8 + ax, y * 0.8);
          const gr = fb(x * 9.7 + 90 + ax, y * 9.7) * 0.7 + wn(x + ax, y + 9) * 0.3;
          let hh = 1 - sm(0.34, 0.66, mm + (gr - 0.5) * 0.42);
          hh *= 1 - sm(0.6, 0.82, gr) * 0.5;
          hh *= sm(-9, 3, bx + (fb(x * 0.5 + ax, y * 0.5 + 31) - 0.42) * 17);
          if (sd) hh *= 1 - sm(0.35, 0.6, sd + (n - 0.5) * 0.7);
          let k = hh * (0.84 + n * 0.2) * L;
          if (wn(x + ax, y) < 0.05) k *= 0.5;
          d[o] = K.ink[0];
          d[o + 1] = K.ink[1];
          d[o + 2] = K.ink[2];
          d[o + 3] = cl(k) * 255;
        } else if (neon) {
          if (kw < 1 && !s.full) {
            const q = Math.abs(x - mid);
            mm = Math.max(mm, sm(5.5, 3, q) * (1 - kw));
            b = Math.max(b, cl(1 - q / 30) * 0.45 * (1 - kw));
          }
          let z = 1;
          if (!G.reduced) {
            const fl = wn(s.i * 9 + 3, ((y / 44) | 0) + ((a * 22) | 0) * 31);
            z = a < 0.06 ? 1.5 : a < 0.62 ? (fl > 0.42 + a * 0.2 - (a > 0.3 ? 0.45 : 0) ? 1 : 0.18) : 1;
          }
          let gs = 1;
          if (s.dead) {
            gs = Math.max(0, Math.exp(-a * 5.5) - 0.02);
            z *= gs;
          }
          if (sd && !s.dead) z *= 0.75 + 0.25 * Math.sin(T * 40 + y);
          const co = mm * z;
          const wh = cl(co * 0.78 - 0.1);
          for (let q = 0; q < 3; q += 1) {
            d[o + q] = mix(K.tubeA[q], 255, wh);
            if (z < 0.3 && mm > 0.2) d[o + q] = mix(d[o + q], 190 + q * 12, (1 - z / 0.3) * 0.6);
          }
          d[o + 3] = cl(co + b * z * 0.62 + mm * 0.2 * gs) * 255;
        } else {
          const n = fb(x * 0.45 + ax, y * 0.45);
          const gn = wn(x + ax, y) - 0.5;
          const edg = sm(-1.2, 1.2, bx + 3 + Math.sin(y * 0.021 + s.i * 2.1) * 5 + Math.sin(y * 0.049 + s.i) * 2.5);
          const tg = mix(0.05 + n * 0.1, 0.93, sm(0.3, 0.7, b * 0.45 + mm * 0.55));
          let q = 1 - Math.exp(-Math.max(0, a - n * 0.35) * mix(3.1, 1.1, tg));
          if (s.dead) q *= 0.52 + n * 0.2;
          if (sd) q *= 1 - sd * 0.55 * (0.4 + n);
          let v = mix(K.pap, tg, q * edg);
          v += gn * 0.1 * (1 - Math.abs(v - 0.5)) * edg;
          if (sd) v = mix(v, 0.62 + gn * 0.1, sd * 0.55 * edg);
          v = cl(v) * 255;
          d[o] = v;
          d[o + 1] = v;
          d[o + 2] = v * 0.985;
          d[o + 3] = edg * cl(a * 6) * 255;
        }
      }
    }
    s.cur = y < rh ? y : 0;
    s.hot = T < s.last + set + 1.6 || late || s.cur > 0;
    if (y > y0) s.rc.putImageData(s.im, 0, 0, 0, y0, rw, y - y0);
    return (rows || rh) - left;
  }

  // 前沿从 a 走到 b（离这条顶边多远），记下每一点是什么时候被走过的
  function sweep(s, a, b, fx, T) {
    const q = MAT[m];
    for (let k = Math.max(0, Math.floor((a + P) * D)); k < Math.min(s.rh, Math.ceil((b + P) * D)); k += 1) {
      if (s.on[k] && !stone) continue;
      s.on[k] = 1;
      s.rt[k] = T;
      s.ok[k] = 0;
      s.hot = true;
      s.last = T + 0.5;
      if (stone) continue;
      for (let x = 0, i = k * rw; x < rw; x += 1, i += 1) s.arr[i] = T + Math.abs(G.rx + x / D - fx) * q.lat + fb(x * 0.6 + s.i * 50, k * 0.6) * q.jit;
    }
  }
  // 末世：布包一下一下地拍。y 是离这条贴图顶边多远
  function dab(s, cx, y, oq, T) {
    const R = G.cw * 0.6;
    if (y + R < 0 || y - R > s.h + 2 * P) return;
    for (let k = Math.max(0, ((y - R) * D) | 0); k < Math.min(s.rh, ((y + R) * D) | 0); k += 1) {
      s.on[k] = 1;
      s.ok[k] = 0;
      s.rt[k] = T;
      for (let x = 0, i = k * rw; x < rw; x += 1, i += 1) {
        const dx = (G.rx + x / D - cx) / (R * 1.06);
        const dy = (k / D - y) / R;
        let q = 1 - dx * dx - dy * dy;
        if (q <= 0) continue;
        q = sm(0, 0.3, q + (fb(x * 0.7 + oq, k * 0.7) - 0.5) * 0.32);
        const l = q * (0.62 + fb(x * 1.7 + oq, k * 1.7 + oq) * 0.5);
        s.lev[i] = Math.min(1, l > s.lev[i] ? l : s.lev[i] + q * 0.22);
      }
    }
    s.hot = true;
    s.last = T;
  }
  function clean(s) {
    s.arr.fill(FAR);
    if (s.lev) s.lev.fill(0);
    s.on.fill(0);
    s.ok.fill(0);
    s.last = -1;
    s.cur = 0;
    s.hot = false;
    s.im.data.fill(0);
    s.rc.clearRect(0, 0, rw, s.rh);
  }

  // 把画出来的东西读成一张遮罩
  function mask(paint) {
    const t = make(rw, fh);
    t.ctx.scale(D, D);
    t.ctx.translate(0, P);
    paint(t.ctx);
    const q = t.ctx.getImageData(0, 0, rw, fh).data;
    t.free();
    const a = new Float32Array(rw * fh);
    for (let i = 0; i < a.length; i += 1) a[i] = q[i * 4 + 3] / 255;
    return a;
  }
  // 糊一份给墨晕、灯晕用
  function soften() {
    if (!neon) {
      fB = blur(fM.slice(), rw, fh, paper ? 3 : stone ? 2 : 4);
      return;
    }
    const b = blur(fM.slice(), rw, fh, 2);
    fB = blur(fM.slice(), rw, fh, 7);
    for (let i = 0; i < b.length; i += 1) {
      fM[i] = sm(0.16, 0.5, b[i]);
      fB[i] = cl(fB[i] * 1.5);
    }
  }
  // 开场最上面那一条右边露的一笔：每道题都一样，不是字。一道起伏的墨，起笔重，收笔挑起来变细；
  // 都在条高的四成到六成，示范蹭得到，工具退回去也挡不住。灯牌是一截等粗的弯灯管
  function wave(c, x0, w, h) {
    const n = 48;
    const at = (t) => [x0 + w * (0.1 + 0.8 * t), h * (0.47 - 0.075 * Math.sin(t * 6.6) - (neon ? 0 : 0.1 * sm(0.78, 1, t)))];
    c.beginPath();
    if (neon) {
      for (let i = 0; i <= n; i += 1) c[i ? 'lineTo' : 'moveTo'](...at(i / n));
      c.lineWidth = 8;
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.stroke();
      return;
    }
    const low = [];
    for (let i = 0; i <= n; i += 1) {
      const t = i / n;
      const [x, y] = at(t);
      const [a, b] = at(t + 0.01);
      const k = Math.hypot(a - x, b - y);
      const r = h * 0.088 * Math.sqrt(sm(-0.02, 0.13, t)) * (1 - 0.5 * sm(0.12, 0.45, t) + 0.3 * sm(0.45, 0.72, t)) * (1 - 0.96 * sm(0.72, 1, t));
      const nx = (-(b - y) / k) * r;
      const ny = ((a - x) / k) * r;
      c[i ? 'lineTo' : 'moveTo'](x - nx, y - ny);
      low.unshift([x + nx, y + ny]);
    }
    low.forEach((q) => c.lineTo(q[0], q[1]));
    c.closePath();
    c.fill();
  }
  function firstJob(s) {
    fM = mask((c) => {
      c.fillStyle = '#fff'; /* ds-ok 只当遮罩用 */
      c.strokeStyle = '#fff'; /* ds-ok 只当遮罩用 */
      wave(c, FR, G.cw, s.h);
    });
    soften();
    cut(s, 0);
    if (neon) halo(s);
    s.solo = true;
    fM = null;
    fB = null;
  }
  // 收起那一截；换回整张大字以前什么都不露
  function solo(s) {
    if (!s.solo) return;
    s.solo = false;
    s.halo = null;
    cut(s, 0);
    s.hot = true;
  }

  // 大字来了。拆成几步，一帧做一步，不卡手。list：[取这一条, 它露整张字的哪一段（离顶多远）]
  function wordJobs(word, list, after) {
    return [
      () => { fM = mask((c) => paintWord(c, word)); },
      soften,
    ].concat(list.map(([get, y]) => () => {
      const s = get();
      if (!s) return;
      cut(s, y);
      if (neon) halo(s);
    }), after);
  }

  // ---- 长合：几条成了一张 ----
  function wholeJobs(done) {
    let f;
    const t = make((W + 2 * P) * D, (G.H + 2 * P) * D);
    const c = t.ctx;
    if (m === 'stardust') return [() => { fixer(t); done(t.canvas); }];
    return [
      () => {
        f = mk(0, G.H, G.L, true);
        f.full = true;
        f.on.fill(1);
        f.rt.fill(-99);
        f.arr.fill(-99);
        if (f.lev) f.lev.fill(0.94);
        if (neon && fM) halo(f);
      },
      () => {
        const was = big;
        big = 1;
        dev(f, 1e3);
        big = was;
        const w = W + 2 * P;
        const h = G.H + 2 * P;
        c.scale(D, D);
        c.drawImage(f.base, 0, 0, w, h);
        if (f.halo) {
          c.save();
          c.translate(P, P);
          shape(c, G.H);
          c.clip();
          c.globalCompositeOperation = 'lighter';
          c.globalAlpha = 0.85;
          drawHalo(c, f);
          c.restore();
        }
        if (!G.bare) c.drawImage(f.rev, P + G.rx, 0, G.rw, h);
        c.drawImage(f.txt, 0, 0, w, h);
        done(t.canvas);
      },
    ];
  }
  // 整张显完影：药水漫过文字，黑底白字，留一圈相纸边
  function fixer(t) {
    const w = t.canvas.width;
    const h = t.canvas.height;
    const q = make(w, h);
    q.ctx.scale(D, D);
    q.ctx.translate(P, P);
    G.L.forEach((L, n) => write(q.ctx, L, n * G.h + inset(G, n), '#fff'));
    const a = q.ctx.getImageData(0, 0, w, h).data;
    q.free();
    const im = t.ctx.createImageData(w, h);
    const d = im.data;
    const off = (P + G.rx) * D;
    let o = 0;
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1, o += 4) {
        const px = x / D - P;
        const py = y / D - P;
        if (px < 0 || py < 0 || px >= W || py >= G.H) continue;
        let v = 0.05 + fb(x * 0.4 + 30, y * 0.4) * 0.1;
        if (px < 6 || py < 6 || px > W - 6 || py > G.H - 6) v = K.pap;
        else {
          const i = y * rw + x - off;
          if (x >= off && fM && fM[i] != null) v = mix(v, 0.93, sm(0.3, 0.7, fB[i] * 0.45 + fM[i] * 0.55));
          v = mix(v, 0.9, a[o + 3] / 255);
        }
        v += (wn(x, y) - 0.5) * 0.09 * (1 - Math.abs(v - 0.5));
        d[o] = cl(v) * 255;
        d[o + 1] = d[o];
        d[o + 2] = cl(v * 0.985) * 255;
        d[o + 3] = 255;
      }
    }
    t.ctx.putImageData(im, 0, 0);
  }
  function drawHalo(c, s) {
    c.drawImage(s.halo, G.rx - 48, -P - 48, s.halo.width * 4, s.halo.height * 4);
  }

  return {
    mk, dev, sweep, dab, clean, shape, ey, drawHalo, wordJobs, wholeJobs, firstJob, solo,
    get kw() { return big; },
    // 字到齐了，从现在起慢慢浮出来
    bloom(T) { kt = T; },
    step(T) { big = kt < 0 ? 0 : G.reduced ? 1 : sm(0, 0.55, T - kt); },
    has: () => kt >= 0,
  };
}

module.exports = { createStrips, palette, rgba, rr };
