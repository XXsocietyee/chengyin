// 句号题怎么画。照搬原型 kinds/choice/play/7-dot.js；坐标都是「宽 390 的一屏」，外面先把画布放大好。
// 四个主题换的是「怎么胀」：星尘一刀切；末世一条条钢闸错开推；纸本两块版先后压上去；城市一圈圈灯管往外点亮。
const { text, worn } = require('../../q-kit/pack.js');
const { mix, clamp, mixHex, ease } = require('../../q-kit/u.js');
const { LX, mid, off } = require('./type.js');
const { CX, FROM, expo } = require('./model.js');
const { lamp } = require('./many.js');

const { seg, out, back } = ease;
const PI = Math.PI;

// 第 k 张底：b 底色 f 字色 t 灯管色。0 做题那一屏，1 胀破以后，2 海报上的句号
function ground(S, k) {
  const i = k % 6;
  if (S.card && S.mat === 'stardust' && !k) return { b: S.bg, f: S.ink };
  if (S.mat === 'stardust') return k % 2 ? { b: S.bg, f: S.ink } : { b: S.ink, f: S.bg };
  if (S.mat === 'paper') return { b: S.pal[i], f: S.lt ? S.bl[i][1] : '#1C1A18' };
  if (S.mat === 'survival') return k % 2 ? { b: S.bl[0][0], f: S.bl[0][1] } : { b: S.hot, f: S.lt && !S.plain ? '#0A0C0D' : '#141819' };   // 亮底的橙上「提示」14px 原来 4.1，压深到 4.5；没开掷骰的主题照原样
  return { b: mixHex(S.lt ? '#ffffff' : '#05060c', S.pal[i], 0.2), f: S.lt ? mixHex(S.pal[i], '#000000', 0.25) : S.pal[i], t: S.pal[i] };
}

// 圆的轮廓。末世是一条条横闸：sh 错开多少，n 几条
function path(c, m, x, y, r0, sh, n0) {
  const r = Math.max(0.01, r0);
  if (m !== 'survival') { c.moveTo(x + r, y); c.arc(x, y, r, 0, 7); return; }
  const n = n0 || 9;
  const h = (r * 2) / n;
  for (let i = 0; i < n; i += 1) {
    const v = -r + h * (i + 0.5);
    const d = sh ? (sh * (((i * 7) % 5) - 2)) / 2 : 0;
    const w = Math.max(0, Math.sqrt(Math.max(0, r * r - v * v)) * (1 - Math.abs(d) / (r * 5 + 1)));
    c.rect(x - w + d, y + v - h / 2, w * 2, h - (sh ? 2.5 : 0) + 0.4);
  }
}
function arc(c, x, y, r, how) { c.beginPath(); c.arc(x, y, Math.max(0.1, r), 0, 7); c[how](); }

function disc(c, S, G, x, y, r, sh) {
  if (r < 0.5) return;
  c.save();
  c.fillStyle = G.b;
  if (S.mat === 'paper') {
    const q = Math.min(1, r / 30);
    c.save();
    c.globalCompositeOperation = 'multiply';
    c.fillStyle = G.b2 || G.b;
    arc(c, x - 6 * q, y - 5 * q, r, 'fill');
    c.restore();
    arc(c, x + 2 * q, y + 2 * q, r, 'fill');
  } else if (S.mat === 'cyber') {
    if (r < 12) { c.fillStyle = c.shadowColor = G.t; c.shadowBlur = S.glow; arc(c, x, y, r, 'fill'); } else {
      arc(c, x, y, r, 'fill');
      c.shadowColor = c.strokeStyle = G.t;
      for (let i = 0; i < 4; i += 1) {
        c.shadowBlur = i ? 0 : S.glow * 2.4;
        c.globalAlpha = i ? 0.5 - i * 0.12 : 1;
        c.lineWidth = i ? 1.2 : 3.4;
        arc(c, x, y, r - 1.7 - i * 5, 'stroke');
      }
    }
  } else { c.beginPath(); path(c, S.mat, x, y, r, sh); c.fill(); }
  c.restore();
}

// 胀破屏幕：把 fn 画的那一屏，从 (x,y) 这个圆里露出来
function flood(c, S, G, x, y, r, p, fn) {
  c.save();
  if (S.mat === 'paper' && p < 1) {
    c.save();
    c.globalCompositeOperation = 'multiply';
    c.fillStyle = G.b;
    arc(c, x - 26 * p, y - 20 * p, r * 1.22 + 8, 'fill');
    c.restore();
  }
  if (S.mat === 'cyber' && p < 1) {
    c.save();
    c.strokeStyle = c.shadowColor = G.t;
    for (let i = 6; i >= 0; i -= 1) {
      c.globalAlpha = i ? 0.55 - i * 0.07 : 1;
      c.shadowBlur = S.glow * 1.6;
      c.lineWidth = i ? 2 : 5;
      arc(c, x, y, r + i * i * 5 * (p * 3 + 0.2), 'stroke');
    }
    c.restore();
  }
  c.beginPath();
  path(c, S.mat, x, y, r, p > 0 && p < 1 ? Math.sin(p * PI) * 190 : 0, 9 + Math.floor(p * 14));
  c.clip();
  fn();
  c.restore();
}

// 一行一行从下面顶上来（up：往上顶走）。y 是第一行的顶
function rise(c, S, col, f, y, k, up) {
  if (k <= 0) return;
  const n = f.L.length;
  f.L.forEach((l, i) => {
    const u = out(clamp(k * (1 + n * 0.16) - i * 0.16));
    if (u <= 0) return;
    const yy = y + (i + 0.5) * f.lh;
    c.save();
    if (S.card) c.globalAlpha *= u;
    else if (u < 1) { c.beginPath(); c.rect(0, yy - f.lh * 0.6, 390, f.lh * 1.14); c.clip(); }
    text(c, S, { L: [l], z: f.z, lh: f.lh, w: f.w, h: f.lh }, LX, yy + (1 - u) * f.lh * (S.card ? 0.2 : 1.1) * (up ? -1 : 1), { al: 'l', off: off(f), col, flat: S.lt || f.z < 30 });
    c.restore();
  });
}

function sheet(c, S, G, g) {
  c.fillStyle = G.b;
  c.fillRect(-20, -20, 430, g.H + 40);
  if (S.mat !== 'cyber') return;
  c.save();
  c.strokeStyle = G.t;
  c.lineWidth = 1;
  for (let i = 1; i < 16; i += 1) {
    const a = g.rot.x * (i % 2 ? 1 : -0.6) + i;
    c.globalAlpha = 0.17 - i * 0.008;
    c.beginPath();
    c.arc(CX, g.C, g.RH + g.r + i * 26 - 20, a, a + 4.6);
    c.stroke();
  }
  c.restore();
}

function head(g, c, G, N, l, k, up, words) {
  const S = g.S;
  if (words) rise(c, S, G.f, l.q, g.top, k, up);
  if (l.m && words) rise(c, S, G.f, l.m, l.my, k, up);
  if (l.dot && l.dot[2] && !(g.ph === 'bad' && l === g.lay)) disc(c, S, N, l.dot[0], l.dot[1], l.dot[2] * k);
}

// 最底下那颗句号：拨到这儿松手
function stop(g, c, N, k) {
  if (g.many) return;                        // 多选不拨，底下是外壳的按钮
  const w = g.show;
  const near = g.held ? 10 : g.arm ? 12 : w ? Math.sin(w.t * Math.PI) * 9 : 0;
  disc(c, g.S, N, CX, g.H + 8, (30 + near) * k);
}

// 能玩的那一屏。words=false：字换成页面上的普通文字，画布只画圆
function spread(g, c, words) {
  const S = g.S;
  const G = ground(S, 0);
  const N = ground(S, S.card && S.mat === 'stardust' ? 2 : 1);
  const e = g.now - g.lt;
  const pr = g.pk ? g.pk.sw : 0;
  const my = (g.top + g.hy1) / 2;
  if (!S.card) sheet(c, S, G, g);
  c.save();
  c.translate(LX, my - pr * 12);
  c.scale(1, g.hs.x * (1 - pr * 0.1));
  c.translate(-LX, -my);
  if (e < 0.14 && g.ol) head(g, c, G, N, g.ol, 1 - clamp(e / 0.14), 1, words);
  else head(g, c, G, N, g.lay, seg(e, 0.1, 0.62), 0, words);
  c.restore();
  stop(g, c, N, 1);
  const b = g.ph === 'bad' ? expo(seg(g.t(), 0.46, 0.98)) : 0;
  const L = g.live().filter((q) => q !== g.pk);
  if (g.pk) L.push(g.pk);
  L.forEach((q) => {
    let p = g.pos(q);
    let sy = 1;
    let s = p[2] / g.r;
    if (q.dead) {
      const d = g.lay.dot;
      if (b > 0) p = [mix(p[0], d[0], b), mix(p[1], d[1], b), mix(p[2], d[2], b)];
      s = p[2] / q.p0[2];
      sy = 1 - q.sw * 0.4;
    } else if (q.p0 && g.now < g.rf + 0.55) s = mix(q.p0[3] / q.f.z, 1, expo(seg(g.now, g.rf, g.rf + 0.55)));
    disc(c, S, N, p[0], p[1], p[2], S.mat === 'survival' && q.sw > 0 ? 6 + q.sw * 16 : 0);
    if (q.lit * p[2] > 5) {                       // 多选：亮着
      const A = lamp(S);
      disc(c, S, A, p[0], p[1], p[2] * Math.min(1, q.lit), 0);
      c.save();
      c.globalAlpha *= q.lit;
      c.strokeStyle = N.b === A.b ? N.f : G.f;
      c.lineWidth = 3.4;
      arc(c, p[0], p[1], p[2] + 1.5 * q.lit, 'stroke');
      c.restore();
    }
    if (g.breath != null && (q === g.pk || q.on)) {      // 等久了：选中的慢慢暗下去再亮回来，不挪位置
      c.save();
      c.globalAlpha *= 0.2 * g.breath;
      c.fillStyle = G.b;
      c.beginPath();
      path(c, S.mat, p[0], p[1], p[2], S.mat === 'survival' && q.sw > 0 ? 6 + q.sw * 16 : 0);
      c.fill();
      c.restore();
    }
    const hollow = g.lost && q === g.arm;     // 没交上：空心，等人再松一次手
    if (hollow) { c.fillStyle = G.b; c.beginPath(); path(c, S.mat, p[0], p[1], p[2] - 6); c.fill(); }
    if (s > 0.16 && words) text(c, S, q.f, p[0], p[1], { sx: s, sy: s * sy, a: g.many ? g.many.ink() : 1, col: hollow ? G.f : q.lit > 0.6 ? lamp(S).f : N.f, flat: 1, off: mid(q.f) });
  });
}

// 对了以后的海报：题目让小，答案占满，一个句号
function poster(g, c, G, N, t) {
  const S = g.S;
  const y = g.top + g.pq.h + 26;
  sheet(c, S, G, g);
  rise(c, S, G.f, g.pq, g.top, seg(t, 0.3, 0.74));
  rise(c, S, G.f, g.pa2, y, seg(t, 0.42, 0.9));
  const r = t > 0.62 ? 74 * back(seg(t, 0.62, 0.95)) : 0;
  if (r > 1) {
    disc(c, S, N, g.sx, g.sy, r);
    c.fillStyle = G.b;
    c.beginPath();
    path(c, S.mat, g.sx, g.sy, r * 0.52);
    c.fill();
  }
}

// 收尾：整屏缩回一个句号，答案写在它前面
function outro(g, c, t) {
  const S = g.S;
  const r = 50;
  const x = 390 - 26 - r;
  const u = expo(seg(t, 0, 0.62));
  const y = g.ey;
  const C = { stardust: { b: S.ink }, survival: { b: S.hot }, paper: { b: S.pal[0], b2: S.pal[2] } }[S.mat] || ground(S, 0);
  if (u < 1) flood(c, S, ground(S, 1), mix(g.sx, x, u), mix(g.sy, y, u), mix(980, r, u), 0, () => poster(g, c, ground(S, 1), ground(S, 2), 1.3));
  else disc(c, S, C, x, y, r);
  rise(c, S, S.ink, g.fe, y - g.fe.h / 2, seg(t, 0.6, 1.05));
}

// 圆一个个长出来，标题顶上来。故事的字往圆里掉的那一段由外壳的进场画在上面
function entry(g, c) {
  const S = g.S;
  const G = ground(S, 0);
  const N = ground(S, S.card && S.mat === 'stardust' ? 2 : 1);
  const t = g.t() + FROM;
  if (!S.card) sheet(c, S, G, g);
  g.live().forEach((q) => {
    const v = seg(t, 0.98 + q.n * 0.05, 1.5 + q.n * 0.05);
    if (v <= 0) return;
    const p = g.pos(q);
    const e = expo(v);
    disc(c, S, N, p[0], p[1], p[2] * e, S.mat === 'survival' && v < 1 ? 30 * (1 - e) : 0);
    const s = seg(v, 0.6, 1);
    if (s > 0) text(c, S, q.f, p[0], p[1], { sx: s, sy: s, col: N.f, flat: 1, off: mid(q.f) });
  });
  head(g, c, G, N, g.lay, seg(t, 1.38, 2), 0, true);
  if (t > 1.6) stop(g, c, N, back(seg(t, 1.6, 1.95)));
}

// 每帧一次。S.D 是「宽 390」里的一格等于多少实际像素；top 是画布左上角在整屏的哪一行（导出成品图用）
function draw(g, c, words, top) {
  const y0 = top || 0;
  const S = g.S;
  c.setTransform(S.D, 0, 0, S.D, 0, -y0 * S.D);
  c.globalAlpha = 1;
  c.clearRect(0, 0, 390, g.H + 1);
  if (top == null && g.fl > 0.06 && Math.sin(g.now * 80) > 0.2) c.globalAlpha = 0.35;
  if (g.ph === 'done' || g.ph === 'good') outro(g, c, g.ph === 'done' ? 9 : g.t());
  else if (g.ph === 'in') entry(g, c);
  else {
    spread(g, c, words !== false);
    if (g.ph === 'hit') {
      const t = g.t();
      const o = g.o0;
      const p = seg(t, 0, 0.62);
      const R = Math.hypot(Math.max(o[0], 390 - o[0]), Math.max(o[1], g.H - o[1])) + 40;
      const G = ground(S, 1);
      flood(c, S, G, o[0], o[1], mix(o[2], R, p < 1 ? Math.pow(p, 2.6) : 1), p, () => {
        poster(g, c, G, ground(S, 2), t);
        const s = (o[2] / g.r) * (1 + p * 0.8);
        const a = 1 - seg(t, 0.02, 0.3);
        if (a > 0) text(c, S, g.pk.f, o[0], o[1], { sx: s, sy: s, a, col: G.f, flat: 1, off: mid(g.pk.f) });
      });
    }
  }
  // 成品图不做旧，和原型一样
  if (top == null) worn(c, S, { w: 390, h: g.H, clear: [[-9, -9, 420, g.H + 40]], k: g.ph === 'in' ? seg(g.t() + FROM, 0.25, 0.95) : 1 });
}

// 停下来的时候，画布上每一行字在哪：页面照着摆普通文字，屏幕多清楚字就多清楚
function words(g) {
  const L = [];
  const put = (f, col, x, y, al, dx) => f.L.forEach((l, i) => L.push({ t: l[0], col, z: f.z, lh: f.lh, w: l[1], x: x + (al ? 0 : -l[1] / 2) + dx(i, l), y: y + i * f.lh }));
  const G = ground(g.S, 0);
  const N = ground(g.S, 1);
  put(g.lay.q, G.f, LX, g.top, 1, off(g.lay.q));
  if (g.lay.m) put(g.lay.m, G.f, LX, g.lay.my, 1, off(g.lay.m));
  g.live().forEach((q) => { const p = g.pos(q); put(q.f, q.lit > 0.6 ? lamp(g.S).f : N.f, p[0], p[1] - q.f.h / 2, 0, mid(q.f)); });
  return L;
}

module.exports = { draw, words, ground };
