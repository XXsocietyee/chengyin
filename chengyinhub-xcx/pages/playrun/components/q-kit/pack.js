// 画风：同一个形状，四个主题画出来是四种东西。照搬原型 kit/play.js。
// 星尘 黑白瑞士海报；纸本 两三色套印（错版、网点、大色块）；末世 工业喷漆字（重、磨损、警示橙）；城市 发光管线
const { mix, smooth, mixHex, lum, noise, fb, wn } = require('./u.js');
const { offscreen } = require('./stage.js');
const { moveScale } = require('../../core/canvas.js');
const pen = require('./pen.js');

const DARK = '#1C1A18';
const CREAM = '#FFF6E6';

// pack(colors(look, pal, dice), look, dpr) → S，后面的 fit text shape line worn 都要它。
// S：mat ink bg lt、ff 字体、w 字重、pal 六个颜色、bl 六组 [底, 字]、hot 最跳的那个颜色、k 弹簧硬度、c 弹簧阻尼、glow 光晕、font(字号, 字重)
function pack(C, look, dpr) {
  const mat = look || C.mat;
  const { k: ink, bg, lt } = C;
  const m = (t) => mixHex(bg, ink, t);
  const S = { mat, ink, bg, lt, C, D: dpr || moveScale(), kp: [] };
  if (mat === 'stardust') {
    S.ff = '"Helvetica Neue",Helvetica,"PingFang SC",sans-serif';
    S.w = 600;
    S.pal = [m(1), m(0.62), m(1), m(0.62), m(1), m(0.62)];
    S.bl = [[m(1), bg], [m(0.13), m(1)], [m(0.55), bg], [m(1), bg], [m(0.24), m(1)], [m(0.8), bg]];
    S.hot = ink;
    S.k = 1;
    S.c = 0.72;
  }
  if (mat === 'paper') {
    const p = lt
      ? ['#E5482D', '#2857C5', '#F0B429', '#1F7A5C', '#EE8FAE', DARK]
      : ['#FF6A4A', '#6F9BFF', '#FFC94A', '#54BE97', '#FFAEC8', '#F6EFE2'];
    S.ff = 'Georgia,"Times New Roman","Songti SC","STSong",serif';
    S.w = 700;
    S.pal = p;
    S.bl = [[p[0], CREAM], [p[1], CREAM], [p[2], DARK], [p[3], CREAM], [p[4], DARK], [p[5], lt ? CREAM : DARK]];
    S.hot = p[0];
    S.k = 1.1;
    S.c = 1.25;
  }
  if (mat === 'survival') {
    const o = C.calm ? C.acc : lt ? '#D9480F' : '#FF6B1A';      // calm：没开掷骰，用故事页的主色
    const on = C.calm && lum(o) < 0.3 ? '#EEF0EA' : '#141819';   // ds-ok 色块上的字，按底的深浅挑
    const b = lt ? '#23282A' : '#DDE0D6';
    const k = lt ? '#EEF0EA' : '#141819';
    S.ff = '"DIN Condensed","Arial Narrow","Avenir Next Condensed","PingFang SC",sans-serif';
    S.w = 700;
    S.hv = 0.055;
    S.pal = [o, b, m(0.5), b, o, m(0.5)];
    S.bl = [[b, k], [o, on], [m(0.34), ink], [b, k], [m(0.2), ink], [o, on]];
    S.hot = o;
    S.k = 1.5;
    S.c = 1.15;
  }
  if (mat === 'cyber') {
    S.ff = '"Avenir Next","PingFang SC",sans-serif';
    S.w = 600;
    S.pal = lt
      ? ['#E0146E', '#0A7FD6', '#7A3CE0', '#0B9A6B', '#D86A00', '#C01FB0']
      : ['#FF4FA3', '#39E0FF', '#FFE45C', '#7CFF9B', '#FF8A3D', '#B68CFF'];
    S.bl = S.pal.map((c) => [mixHex(lt ? '#ffffff' : '#07080f', c, 0.13), c]);
    S.hot = S.pal[0];
    S.k = 2;
    S.c = 0.9;
    S.glow = lt ? 5 : 15;
  }
  S.font = (z, w) => `${w || S.w} ${z}px ${S.ff}`;
  return S;
}

// ---- 排字：中文按字断，英文和数字整段不断，句读不落行首 ----
const NOH = '，。、；：？！）」』》”’…—,.;:?!)';
let mc = null;

// 量字宽的画布。node 里没有画布时自己放一个进来：S.mc = { font, measureText }
function meter(S) {
  if (S.mc) return S.mc;
  if (!mc) {
    const m = offscreen(1, 1);
    mc = m && m.ctx;
  }
  return mc;
}

function wrap(c, tokens, w, font) {
  const L = [];
  let s = '';
  let q = 0;
  tokens.forEach((k) => {
    const a = pen.width(c, k, font);
    if (s && q + a > w && NOH.indexOf(k) < 0) {
      L.push([s, q]);
      s = '';
      q = 0;
      if (/^\s+$/.test(k)) return;
    }
    s += k;
    q += a;
  });
  if (s) L.push([s, q]);
  return L;
}

// 把 t 排进 w×h，字号从 max 往下试到 min → { L:[[一行字, 宽]], z 字号, lh 行高, w, h }
function fit(S, t, w, h, max, min) {
  const c = meter(S);
  const tk = t.match(/[A-Za-z0-9À-ɏ’'.%\-]+|\s+|[^\s]/g) || [t];
  let z = max;
  let L;
  for (;;) {
    L = wrap(c, tk, w, S.font(z));
    const lim = w + z * 0.6;
    if ((L.length * z * 1.26 <= h && L.every((l) => l[1] <= lim)) || z <= min) break;
    z -= 1;
  }
  // 末行只剩一两个字就把上一行匀一点下来
  if (L.length > 1) {
    const all = L.reduce((n, l) => n + l[1], 0);
    let B = [];
    for (let tw = Math.min(w, Math.max((all / L.length) * 1.08 + z * 0.5, z * 3)); tw <= w + 1; tw += z * 0.5) {
      B = wrap(c, tk, tw, S.font(z));
      if (B.length <= L.length) break;
    }
    if (B.length === L.length) L = B;
  }
  return { L, z, lh: z * 1.26, w: Math.max(...L.map((l) => l[1])), h: L.length * z * 1.26 };
}

// 画 fit 的结果，(x, y) 是中点（al:'l' 时是左边中点）。
// o：col a r sx sy al、off(第几行, 行) 横向错开、gc 光的颜色、flat 不发光
function text(c, S, f, x, y, opt) {
  const o = opt || {};
  const col = o.col || S.ink;
  const mid = (o.al || 'c') === 'c';
  const n = f.L.length;
  const sx = o.sx == null ? 1 : o.sx;
  const sy = o.sy == null ? 1 : o.sy;
  c.save();
  c.translate(x, y);
  if (o.r) c.rotate(o.r);
  c.scale(sx, sy);
  if (o.a != null) c.globalAlpha *= o.a;
  if (f.z < 34 && (S.mat === 'survival' || S.mat === 'paper')) {
    // 小字自己报位置，worn 在那里几乎不磨。没有 getTransform 的机器按没转过算
    const tm = c.getTransform ? c.getTransform() : { a: sx * S.D, d: sy * S.D, e: x * S.D, f: y * S.D };
    const bw = (f.L.reduce((q, l) => Math.max(q, l[1]), 0) * Math.abs(tm.a)) / S.D;
    const bh = (f.lh * n * Math.abs(tm.d)) / S.D;
    S.kp.push([tm.e / S.D - (mid ? bw / 2 : 0) - 3, tm.f / S.D - bh / 2 - 2, bw + 6, bh + 4]);
  }
  const font = S.font(f.z);
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  f.L.forEach((l, i) => {
    const X = (mid ? -l[1] / 2 : 0) + (o.off ? o.off(i, l) : 0);
    const Y = (i - (n - 1) / 2) * f.lh + f.z * 0.04;
    if (S.hv) {
      c.strokeStyle = col;
      c.lineWidth = f.z * S.hv;
      pen.stroke(c, l[0], X, Y, font);
    }
    c.fillStyle = col;
    if (S.glow && !o.flat) {
      c.save();
      c.shadowColor = o.gc || col;
      c.shadowBlur = S.glow * S.D * 0.7;
      pen.fill(c, l[0], X, Y, font);
      c.shadowBlur = 0;
      if (!S.lt) {
        c.fillStyle = mixHex(/^#/.test(col) ? col : S.ink, '#ffffff', 0.62);   /* ds-ok 画布里的材料色 */
        pen.fill(c, l[0], X, Y, font);
      }
      c.restore();
    } else pen.fill(c, l[0], X, Y, font);
  });
  c.restore();
}

// 色块 / 形状：path(c) 自己画轮廓，i 用第几组颜色。o：a、bl:[底, 字]、key:0 不描边
function shape(c, S, path, i, opt) {
  const o = opt || {};
  const b = o.bl || S.bl[i % 6];
  const draw = (how) => {
    c.beginPath();
    path(c);
    c[how]();
  };
  c.save();
  if (o.a != null) c.globalAlpha *= o.a;
  c.fillStyle = b[0];
  if (S.mat === 'paper') {
    c.save();
    c.translate(2.4, 1.8);
    draw('fill');
    c.restore();
    if (o.key !== 0) {
      c.strokeStyle = S.lt ? DARK : '#F6EFE2';   /* ds-ok 画布里的材料色 */
      c.lineWidth = 1.3;
      draw('stroke');
    }
  } else if (S.mat === 'cyber') {
    draw('fill');
    c.shadowColor = b[1];
    c.shadowBlur = S.glow * S.D * 0.8;
    c.strokeStyle = b[1];
    c.lineWidth = 2.2;
    draw('stroke');
  } else {
    draw('fill');
    if (S.mat === 'survival') {
      c.strokeStyle = b[0];
      c.lineWidth = 1.5;
      c.setLineDash([3, 2, 7, 1]);
      c.stroke();
    }
  }
  c.restore();
}

// 线：P 是点列。o：a、cap、dash、flat
function line(c, S, P, w, col, opt) {
  const o = opt || {};
  if (P.length < 2) return;
  const go = () => {
    c.beginPath();
    P.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
    c.stroke();
  };
  c.save();
  if (o.a != null) c.globalAlpha *= o.a;
  c.lineJoin = 'round';
  c.lineCap = o.cap || (S.mat === 'survival' ? 'butt' : 'round');
  c.lineWidth = w;
  c.strokeStyle = col;
  if (o.dash) c.setLineDash(o.dash);
  if (S.mat === 'cyber' && !o.flat) {
    c.shadowColor = col;
    c.shadowBlur = S.glow * S.D * 0.8;
    go();
    c.shadowBlur = 0;
    if (!S.lt && w > 2) {
      c.strokeStyle = mixHex(col, '#ffffff', 0.7);   /* ds-ok 画布里的材料色 */
      c.lineWidth = w * 0.38;
      go();
    }
  } else go();
  c.restore();
}

// ---- 路线：圆角折线取密点，每点 [x, y, 走了多长]，总长在 .len ----
function path(pts, r) {
  const o = [];
  const push = (x, y) => {
    const q = o[o.length - 1];
    o.push([x, y, q ? q[2] + Math.hypot(x - q[0], y - q[1]) : 0]);
  };
  const seg = (p, q) => {
    const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 4));
    for (let k = o.length ? 1 : 0; k <= n; k += 1) push(mix(p[0], q[0], k / n), mix(p[1], q[1], k / n));
  };
  let cur = pts[0];
  for (let i = 1; i < pts.length - 1; i += 1) {
    const a = pts[i - 1];
    const b = pts[i];
    const d = pts[i + 1];
    const la = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const lc = Math.hypot(d[0] - b[0], d[1] - b[1]);
    const R = Math.min(r[i] == null ? r : r[i], la / 2, lc / 2);
    const p = [b[0] + ((a[0] - b[0]) / la) * R, b[1] + ((a[1] - b[1]) / la) * R];
    const q = [b[0] + ((d[0] - b[0]) / lc) * R, b[1] + ((d[1] - b[1]) / lc) * R];
    seg(cur, p);
    for (let k = 1; k <= 8; k += 1) {
      const t = k / 8;
      const on = (j) => (1 - t) * (1 - t) * p[j] + 2 * (1 - t) * t * b[j] + t * t * q[j];
      push(on(0), on(1));
    }
    cur = q;
  }
  seg(cur, pts[pts.length - 1]);
  o.len = o[o.length - 1][2];
  return o;
}

// 走了 l 那么长时在哪
function at(P, l) {
  const d = Math.max(0, Math.min(P.len, l));
  let a = 0;
  let b = P.length - 1;
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (P[m][2] <= d) a = m;
    else b = m;
  }
  const p = P[a];
  const q = P[b];
  const t = (d - p[2]) / Math.max(0.001, q[2] - p[2]);
  return [mix(p[0], q[0], t), mix(p[1], q[1], t)];
}

// 从 a 到 b 的那一截
function cut(P, a, b) {
  if (b - a < 0.5) return [];
  return [at(P, a)].concat(P.filter((p) => p[2] > a && p[2] < b), [at(P, b)]);
}

// ---- 做旧：纸本掉墨点，末世崩漆和划痕 ----
const TW = 390;
const TH = 844;

function texture(m) {
  const made = offscreen(TW, TH);
  if (!made) return null;
  const { canvas, ctx: x } = made;
  const d = x.createImageData(TW, TH);
  noise();
  for (let Y = 0; Y < TH; Y += 1) {
    for (let X = 0; X < TW; X += 1) {
      let a;
      if (m === 'paper') a = smooth(0.62, 0.98, wn(X, Y) * 0.66 + fb(X * 2, Y * 2) * 0.4) * 150;
      else {
        // 硬边的小块崩漆，成片地少、边上散一点
        const s = fb(X * 2.6 + 90, Y * 2.2);
        const g = wn(X, Y);
        const b = fb(X * 0.55 + 31, Y * 0.4 + 12);
        if (s * 0.82 + g * 0.1 + b * 0.22 > 0.875) a = 235;
        else a = g > 0.965 && b > 0.5 ? 170 : 0;
      }
      d.data[(Y * TW + X) * 4 + 3] = a;
    }
  }
  x.putImageData(d, 0, 0);
  if (m === 'survival') {
    let q = 77;
    const R = () => {
      q = (q * 16807) % 2147483647;
      return q / 2147483647;
    };
    x.strokeStyle = '#000';   /* ds-ok 画布里的材料色 */
    for (let i = 0; i < 34; i += 1) {
      const X = R() * TW;
      const Y = R() * TH;
      const l = 24 + R() * 90;
      const k = -0.5 + R() * 0.34;
      x.lineWidth = 0.5 + R() * 0.9;
      x.globalAlpha = 0.55 + R() * 0.4;
      x.setLineDash([6 + R() * 22, 1 + R() * 5, 3 + R() * 9, 2]);
      x.beginPath();
      x.moveTo(X, Y);
      x.lineTo(X + l, Y + l * k);
      x.stroke();
    }
  }
  return canvas;
}

// 每帧画完以后调一次，把画布磨旧。星尘和城市不磨。只磨大块颜色，小字由 text 自己报位置躲开。
// o：w h 画布多大（页面像素）、top 画布左上角在整屏的哪一行、clear:[[x,y,w,h]] 还想护住的地方、k 0～1 磨多重、frame 第几格（纸本每格挪一点）
function worn(c, S, opt) {
  const o = Object.assign({ w: TW, h: TH, top: 0, k: 1, frame: 0 }, opt);
  const keep = S.kp.concat(o.clear || []);
  S.kp = [];
  if (S.mat !== 'paper' && S.mat !== 'survival') return;
  if (S.tex === undefined) S.tex = texture(S.mat);
  if (!S.tex) return;
  const m = S.mat === 'paper';
  const j = m ? (((o.frame % 3) + 3) % 3) * 7 : 0;
  // 贴图是 390×844 的一屏，画布更大就接着铺
  const put = (a) => {
    c.globalAlpha = a;
    for (let y = -(o.top % TH); y < o.h; y += TH) for (let x = -j; x < o.w; x += TW) c.drawImage(S.tex, x, y, TW, TH);
  };
  c.save();
  c.setTransform(S.D, 0, 0, S.D, 0, 0);
  c.globalCompositeOperation = 'destination-out';
  if (keep.length) {
    c.save();
    c.beginPath();
    keep.forEach((r) => c.rect(r[0], r[1], r[2], r[3]));
    c.clip();
    put(m ? 0.16 : 0.1);
    c.restore();
    keep.forEach((r) => {
      // 外圈顺着、里圈反着，挖一个洞
      c.beginPath();
      c.rect(0, 0, o.w, o.h);
      c.moveTo(r[0], r[1]);
      c.lineTo(r[0], r[1] + r[3]);
      c.lineTo(r[0] + r[2], r[1] + r[3]);
      c.lineTo(r[0] + r[2], r[1]);
      c.closePath();
      c.clip();
    });
  }
  put((m ? 0.5 : 0.66) * o.k);
  c.restore();
}

// 离开时调用，放掉做旧的贴图
function unpack(S) {
  if (S.tex) S.tex.width = S.tex.height = 1;
  S.tex = undefined;
}

module.exports = { pack, unpack, fit, text, shape, line, path, at, cut, worn };
