// 条上的图：不是贴一个方块，是这一条自己的材料。纸上淡墨印的，石头上刻的，相纸显出来的，灯箱小屏亮着的。
// 图没到先留着位置；缩略图坏了换原图再试一次，还坏就当没有图，字挪回去。
const { clamp: cl, smooth: sm, mix, hex: hx, lum, fb, wn } = require('../q-kit/u.js');
const { D } = require('./layout.js');

/** 方图铺满（多的裁掉）→ 每一点的亮度 0～1，拉开对比，暗图也看得清 */
function grey(make, img, n) {
  const t = make(n, n), w = img.width || n, h = img.height || n, s = Math.min(w, h);
  t.ctx.drawImage(img, (w - s) / 2, (h - s) / 2, s, s, 0, 0, n, n);
  let d;
  try { d = t.ctx.getImageData(0, 0, n, n).data; } catch (_) { return null; } // 有的环境不让读外来的图
  const a = new Float32Array(n * n), H = new Uint32Array(256);
  t.free();
  for (let i = 0; i < a.length; i += 1) {
    const q = d[i * 4 + 3] / 255;
    a[i] = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) * q + 255 * (1 - q);
    H[a[i] | 0] += 1;
  }
  const at = (k) => { let c = 0, i = 0; while (i < 255 && c + H[i] < a.length * k) { c += H[i]; i += 1; } return i; };
  const lo = at(0.03), hi = Math.max(lo + 40, at(0.97));
  for (let i = 0; i < a.length; i += 1) a[i] = cl((a[i] - lo) / (hi - lo));
  return a;
}

// 取一张：用离屏画布自己的 createImage，画到它上面才稳（和 q-image 一样）
function take(st, url) {
  const pad = st.make2d(1, 1);
  if (!pad || typeof pad.canvas.createImage !== 'function') return st.image(url);
  return new Promise((ok, no) => {
    const im = pad.canvas.createImage();
    im.onload = () => ok(im);
    im.onerror = () => no(new Error('图没取到'));
    im.src = url;
  });
}

// 读不了像素：图照铺，罩一层这种材料的颜色，边上啃毛
function veil(G, img, n) {
  const { mat: m, C, K, make } = G, t = make(n, n), e = make(n, n), im = e.ctx.createImageData(n, n), w = img.width || n, h = img.height || n, s = Math.min(w, h);
  for (let y = 0; y < n; y += 1) for (let x = 0; x < n; x += 1) im.data[(y * n + x) * 4 + 3] = sm(0, 8, Math.min(x, y, n - 1 - x, n - 1 - y) + (fb(x * 0.9, y * 0.9) - 0.5) * 10) * (m === 'cyber' && y % 4 > 1 ? 160 : 235);
  e.ctx.putImageData(im, 0, 0);
  t.ctx.drawImage(img, (w - s) / 2, (h - s) / 2, s, s, 0, 0, n, n);
  t.ctx.globalAlpha = 0.34;
  t.ctx.fillStyle = m === 'cyber' ? K.rim : m === 'survival' ? K.sheet : C.bg;
  t.ctx.fillRect(0, 0, n, n);
  t.ctx.globalAlpha = 1;
  t.ctx.globalCompositeOperation = 'destination-in';
  t.ctx.drawImage(e.canvas, 0, 0);
  e.free();
  return t.canvas;
}

/** 一张图画进材料里。i 是第几条，纹理各取各的 */
function print(G, img, i) {
  const { mat: m, K, C, make } = G, n = Math.round(G.ps * D), v = grey(make, img, n);
  if (!v) return veil(G, img, n);
  const t = make(n, n), im = t.ctx.createImageData(n, n), d = im.data;
  const ink = hx(m === 'cyber' ? K.rim : C.ink), pale = lum(C.ink) > 0.5, at = (x, y) => v[Math.max(0, Math.min(n - 1, y)) * n + Math.max(0, Math.min(n - 1, x))];
  for (let y = 0, o = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1, o += 4) {
      const g = fb(x * 0.9 + i * 71, y * 0.9 + 13), f = wn(x + i * 31, y + 7), z = v[y * n + x], e = Math.min(x, y, n - 1 - x, n - 1 - y);
      let c = ink, a;
      if (m === 'paper') { // 墨吃进纸里，边上毛的，深的地方也有纸的白点
        a = sm(0.08, 0.95, pale ? z : 1 - z) * (0.72 + g * 0.3) * (f > 0.965 ? 0.35 : 1) * sm(0, 9, e + (g - 0.5) * 12);
      } else if (m === 'survival') { // 刻痕：迎光的边亮，背光的边黑，凹下去的地方沉一点
        const k = (at(x + 1, y + 2) - at(x - 1, y - 2)) * 1.25, low = (1 - z) * 0.3;
        c = k > 0 ? [255, 255, 255] : [0, 0, 0];
        a = Math.min(0.85, Math.abs(k));
        if (low > a) { c = [0, 0, 0]; a = low; }
        a *= (0.7 + g * 0.5) * sm(0, 7, e + (g - 0.5) * 9);
      } else if (m === 'stardust') { // 相纸：只有药水走过的地方显出来
        const q = cl(mix(0.07, 0.94, z) + (f - 0.5) * 0.11) * 255;
        c = [q, q, q * 0.985];
        a = sm(-1, 1.5, e - 1.5 + (g - 0.5) * 5);
      } else { // 小屏：一行一行的亮线，暗处是黑玻璃
        const l = Math.pow(z, 1.15) * (y % 4 < 2 ? 1 : 0.62) + 0.05, r = 5, cx = Math.max(0, r - x, x - (n - 1 - r)), cy = Math.max(0, r - y, y - (n - 1 - r));
        c = ink.map((q) => mix(q * l, 255 * l, sm(0.6, 1, z) * 0.7));
        a = cl(r + 0.5 - Math.hypot(cx, cy)) * 0.94;
      }
      d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = cl(a) * 255;
    }
  }
  t.ctx.putImageData(im, 0, 0);
  return t.canvas;
}

/**
 * o = { G, items, load(url) → Promise<图>, fit(url) → 缩略图地址, lost(i) 当没有图, kick(), now() }
 * 每条：{ on 有没有图的位置, art 画好的, t0 什么时候到的 }
 */
function createPics(o) {
  const { G } = o;
  let dead = false;
  const list = o.items.map((x, i) => {
    const p = { on: !!x.img, art: null, t0: 0 };
    if (!p.on) return p;
    const thumb = o.fit(x.img);
    o.load(thumb).catch(() => (thumb !== x.img && !dead ? o.load(x.img) : Promise.reject(new Error('没有原图可换')))).then((img) => {
      if (dead) return;
      p.art = print(G, img, i);
      p.t0 = o.now();
      o.kick();
    }).catch(() => { if (dead) return; p.on = false; o.lost(i); o.kick(); });
    return p;
  });
  return {
    /** 画这一条的图，原点在条的左上角。away 0～1 退下去多少。回还在动没有 */
    draw(c, i, T, a, away, still) {
      const p = list[i];
      if (!p.on || away >= 1) return false;
      const x = G.tx - 2, y = (G.h - G.ps) / 2, k = p.art ? (still ? 1 : sm(0, 0.45, T - p.t0)) : 0;
      if (k < 1) { // 还没到：先留着位置
        c.globalAlpha = a * (1 - k) * (1 - away) * 0.12;
        c.fillStyle = G.mat === 'stardust' ? '#000' : G.C.ink; /* ds-ok 相纸上的影子 */
        c.fillRect(x, y, G.ps, G.ps);
      }
      if (k > 0) {
        c.globalAlpha = a * k * (1 - away);
        c.drawImage(p.art, x, y, G.ps, G.ps);
      }
      c.globalAlpha = a;
      return p.art ? k < 1 : false;
    },
    has: (i) => list[i].on,
    free() { dead = true; list.forEach((p) => { p.art = null; }); },
  };
}

module.exports = { createPics, print, take };
