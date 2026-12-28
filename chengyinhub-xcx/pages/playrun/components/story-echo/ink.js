/* 玩家写过的话，用二维画布再写一遍。故事、结局共用这一支笔。
   坐标：layout 的 (0,0) 是文字框左上角，y 是每行的顶。笔迹会越出文字框最多 PAD，画布四边各留 PAD，
   画之前先 ctx.translate(PAD, PAD)。
   own / off：四种材料里的颗粒、镂空、灯管要「擦掉」已经画的东西。画布上只有这句话时传 own: true；
   画布上已有别的内容时传 off(w, h)（返回一张离屏画布，写好再贴上去）；两个都不传也能画，只是没有颗粒。
   城市的灯管要取字的中线，得有 off；没有就画成实心的亮字。
   scale：画布被放大了几倍（像素比 × 自己的缩放）。阴影不跟着画布缩放，不传就向画布要，要不到按 1。 */
const { skin, contrast } = require('../../skins/index.js');
const pen = require('../q-kit/pen.js');   // 真机的画布认不到网络字体，字体到了就照轮廓描

const PAD = 18;
const LH = 1.42;
const NOHEAD = '，。、；：！？）」』》】”’…—·,.;:!?)]%';
const NOTAIL = '（「『《【“‘([';
const FALLBACK = '"STKaiti","KaiTi","Kaiti SC",serif';
const UI = '-apple-system,"PingFang SC","Noto Sans SC",sans-serif';

/* 灯管的颜色。墨色和底色取 skins */
const NEON = { default: '#ff4a63', white: '#ff5a4a', blue: '#ff4f8b', red: '#ffb03a', yellow: '#ff6a3d' };

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const own = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const isHex = (c) => /^#[0-9a-f]{6}$/i.test(String(c || ''));
const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const rgba = (c, a) => 'rgba(' + rgb(c).join(',') + ',' + a + ')';
const light = (c) => { const p = rgb(c); return p[0] * 0.3 + p[1] * 0.59 + p[2] * 0.11 > 140; };
const wide = (c) => c.charCodeAt(0) > 0x2e7f;
const word = (c) => /[\w'’-]/.test(c);
const punct = (c) => NOHEAD.indexOf(c) >= 0 || NOTAIL.indexOf(c) >= 0;
const seeded = (s) => { let v = (s % 2147483646) + 1; return () => { v = (v * 16807) % 2147483647; return v / 2147483647; }; };
const seedOf = (t) => { let s = 11; Array.from(t).forEach((c) => { s = (s * 31 + c.charCodeAt(0)) % 99991; }); return s; };

/* 颜色：传了就用传进来的，缺哪个补哪个 */
function tone(look, pal, colors) {
  const base = skin(look, pal);
  const c = colors || {};
  const ink = isHex(c.ink) ? c.ink : base.ink;
  const bg = isHex(c.bg) ? c.bg : base.bg;
  const lt = light(bg);
  return {
    ink, bg, lt,
    k: lt ? mix(ink, '#0c0a08', 0.55) : mix(ink, '#ffffff', 0.25),
    neon: isHex(c.neon) ? c.neon : NEON[base.pal],
    soft: contrast(mix(bg, ink, 0.72), bg) >= 4.5 ? 0.72 : 0.86,   // 没写成的字淡到几成：底和墨离得近就少淡一点
  };
}

/* 小程序里没有分词。只护住最常见的两字词，别把它们拆到两行 */
const PAIR = new RegExp('^(' + '自己 什么 怎么 这么 那么 我们 你们 他们 她们 它们 咱们 大家 一个 一起 一直 一样 一下 没有 不要 不是 不会 不能 不用 可以 可是 但是 只是 还是 就是 如果 因为 所以 已经 以前 以后 以为 时候 现在 今天 明天 昨天 晚上 早上 天亮 起来 出来 出去 回来 回去 过来 过去 进来 进去 下来 下去 上来 上去 这里 那里 哪里 这儿 那儿 这个 那个 知道 觉得 喜欢 等等 旁边 地方 东西 朋友 故事 声音 名字 窗台 纸条 录音'.split(' ').join('|') + ')$');

/* ---------- 断行：在逗号、句号后面换行；一句长过一行才硬断，硬断的那一行尽量写满。标点不在行首，最后一行不剩一个字 ---------- */
/* 硬断时词和词之间最顺的地方：虚字后面，或者「把、再、就、被、让、跟」前面（不再、成就、还给这些词除外） */
const gapOK = (a, b) => /[的了着]/.test(a) || (/[把再就被让跟等]/.test(b) && !/[不一成造还同相]/.test(a));
const STOP = /[，。：；！？—、,.;:!?」』》】”]/, HARD = 1.2;
function wrap(cs, W) {
  const n = cs.length, sum = [0], best = [0], from = [0];
  cs.forEach((c, i) => sum.push(sum[i] + c.w));
  for (let i = 1; i <= n; i++) {
    best[i] = Infinity;
    for (let j = i - 1; j >= 0; j--) {
      const w = sum[i] - sum[j];
      if (w > W + 0.5 && i - j > 1) break;
      const r = clamp((W - w) / W, 0, 1);
      let cost = best[j] + 1.1 + r * r * 0.9;
      if (i < n) {
        const a = cs[i - 1].c, b = cs[i].c;
        if (NOHEAD.indexOf(b) >= 0 || NOTAIL.indexOf(a) >= 0) cost += 40;
        else if (word(a) && word(b)) cost += 12;
        else if (b === ' ') cost += 8;
        else if (STOP.test(a) || (a === ' ' && i > 1 && STOP.test(cs[i - 2].c))) cost -= 0.7;
        else if (a !== ' ') cost += HARD + r * 2 + (PAIR.test(a + b) || /[的了着过吗呢吧们]/.test(b) ? 0.8 : gapOK(a, b) ? -0.6 : 0);
        if (i > 1 && i - j > 1 && /[，。：；！？]/.test(cs[i - 2].c)) cost += 0.6;
      } else if (j) {
        const left = cs.slice(j, n).filter((c) => !punct(c.c) && c.c !== ' ').length;
        cost += left < 2 ? 5 : left < 3 ? 0.8 : 0;
      }
      if (cost < best[i]) { best[i] = cost; from[i] = j; }
    }
  }
  const o = [];
  for (let i = n; i > 0; i = from[i]) o.unshift([from[i], i]);
  return o;
}

const same = (a, b) => a.replace(/\s/g, '') === b.replace(/\s/g, '');

function layout(measure, said, o) {
  o = o || {};
  const text = String((said && said.text) || '').trim();
  const fs = o.fs || (said && said.fs) || 26, width = o.width || Infinity, lh = fs * LH;
  const cells = (t) => Array.from(t).map((c) => ({ c, w: wide(c) ? fs : measure(c, fs) + (c === ' ' ? 0 : 0.4) }));
  let rows = null;
  /* 当时怎么断的就怎么断，前提是字号没变、现在也放得下。slack：可以超出一点点（题的版心比正文宽几个像素） */
  const kept = said && Array.isArray(said.lines) ? said.lines.filter((l) => typeof l === 'string' && l) : [];
  if (kept.length && fs === said.fs && same(kept.join(''), text)) {
    rows = kept.map(cells);
    if (rows.some((r) => r.reduce((a, c) => a + c.w, 0) > width + (o.slack || 0.5))) rows = null;
  }
  if (!rows) {
    rows = [];
    text.split('\n').forEach((par) => {
      const cs = cells(par.trim());
      if (cs.length) wrap(cs, width).forEach((ab) => rows.push(cs.slice(ab[0], ab[1])));
    });
  }
  const lines = [], rn = seeded(seedOf(text));
  let L = 0;
  rows.forEach((row) => {
    while (row.length > 1 && row[row.length - 1].c === ' ') row.pop();
    let x = 0;
    const cs = row.map((c) => {
      const pu = punct(c.c);
      const q = { c: c.c, x, w: c.w, a: L + x, k: pu ? 1 : 1.12 + rn() * 0.1, dy: (rn() - 0.5) * 0.08, r: (rn() - 0.5) * 0.07 };
      x += c.w;
      return q;
    });
    lines.push({ text: cs.map((c) => c.c).join(''), w: x, y: lines.length * lh, a: L, cells: cs });
    L += x;
  });
  /* 停顿：写得慢的地方占的时间长 */
  const dw = String((said && said.dwell) || '').replace(/\D/g, '');
  const all = [];
  lines.forEach((l) => l.cells.forEach((c) => all.push(c)));
  let sum = 0;
  all.forEach((c) => {
    c.d = dw ? Math.max(0.03, +dw[Math.min(dw.length - 1, Math.floor((c.a / L) * dw.length))] / 9) : 0.08;
    sum += c.w * (0.5 + 3.2 * c.d * c.d);
    c.t = sum;
  });
  all.forEach((c) => { c.t /= sum || 1; });
  return { fs, lh, lines, w: lines.reduce((a, l) => Math.max(a, l.w), 0), h: lines.length * lh, L, text, cut: !!o.cut };
}

/* 最大能用多大的字：宽 width、高 height 里放得下 */
function fit(measure, said, o) {
  const max = o.max || 46, min = o.min || 16;
  for (let fs = max; fs > min; fs -= 1) {
    const l = layout(measure, { text: said && said.text }, { fs, width: o.width });
    if (l.h <= o.height && l.w <= o.width + 0.5) return fs;
  }
  return min;
}

/* 没写完时停在哪：大约四分之三处，落在两个字之间；只有一个字就停在半路 */
function cutAt(l) {
  const n = Array.from(l.text).length, want = l.L * (n < 5 ? 0.62 : 0.74);
  let at = null;
  l.lines.forEach((q) => q.cells.forEach((c) => { if (c.a > 0 && !punct(c.c) && c.c !== ' ' && (at == null || Math.abs(c.a - want) < Math.abs(at - want))) at = c.a; }));
  return at == null ? want : at;
}

/* 写到 p 时，笔在整句里走了多远 */
function reach(l, p, cut) {
  p = clamp(p == null ? 1 : +p || 0, 0, 1);
  const end = cut ? cutAt(l) : l.L;
  if (p >= 1) return end;
  let t0 = 0;
  for (let i = 0; i < l.lines.length; i++) {
    for (let j = 0; j < l.lines[i].cells.length; j++) {
      const c = l.lines[i].cells[j];
      if (p <= c.t) return Math.min(end, c.a + c.w * (c.t > t0 ? (p - t0) / (c.t - t0) : 1));
      t0 = c.t;
    }
  }
  return end;
}
/* 当着人写一遍要多久（毫秒） */
const time = (l) => clamp(Array.from(l.text).length * 190, 1500, 5200);

/* ---------- 画 ---------- */
function scaleOf(ctx, o) {
  if (o.scale > 0) return o.scale;
  try { const m = ctx.getTransform(); return Math.hypot(m.a, m.b) || 1; } catch (_) { return 1; }
}
const fontOf = (o) => (o.font ? '"' + String(o.font).replace(/["\\]/g, '') + '",' : '') + FALLBACK;

/* 写一个字。手写体的轮廓读到了就描，没有就用系统字 */
const say = (ctx, X, ch, size) => { if (X.pen) pen.fill(ctx, ch, 0, 0, size + 'px ' + X.face); else ctx.fillText(ch, 0, 0); };
const rim = (ctx, X, ch, size) => { if (X.pen) pen.stroke(ctx, ch, 0, 0, size + 'px ' + X.face); else ctx.strokeText(ch, 0, 0); };
function glyphs(ctx, X, fn) {
  X.on.forEach((c) => {
    ctx.save();
    if (c.v < 1) ctx.globalAlpha = c.v;
    ctx.translate(c.x + c.w / 2, c.y + X.l.lh / 2 + c.dy * X.fs + X.fs * 0.03);
    ctx.rotate(c.r);
    ctx.font = (X.fs * c.k).toFixed(2) + 'px ' + X.face;
    fn(c);
    ctx.restore();
  });
}
/* 只要光，不要字：字画到画布外面，影子落回来 */
function glow(ctx, X, color, blur) {
  const far = 4000;
  ctx.save();
  ctx.shadowColor = color; ctx.shadowBlur = blur * X.s; ctx.shadowOffsetX = far * X.s; ctx.shadowOffsetY = 0;
  ctx.fillStyle = '#000'; /* ds-ok 只取影子，字本身在画布外 */
  X.on.forEach((c) => {
    ctx.save();
    if (c.v < 1) ctx.globalAlpha = c.v;
    ctx.translate(c.x + c.w / 2 - far, c.y + X.l.lh / 2 + c.dy * X.fs + X.fs * 0.03);
    ctx.rotate(c.r);
    ctx.font = (X.fs * c.k).toFixed(2) + 'px ' + X.face;
    say(ctx, X, c.c, (X.fs * c.k).toFixed(2));
    ctx.restore();
  });
  ctx.restore();
}
/* 停过的地方：一小团 */
function dwell(ctx, X, color, a) {
  X.on.forEach((c) => {
    if (c.d < 0.5 || c.v < 0.5) return;
    const x = c.x + c.w / 2, y = c.y + X.l.lh / 2, r = X.fs * (0.55 + c.d * 0.35), g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(color, a * c.d)); g.addColorStop(0.45, rgba(color, a * c.d * 0.5)); g.addColorStop(1, rgba(color, 0));
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  });
}
/* 笔锋里的干湿：一条斜着的渐变，深浅由字定 */
function streak(ctx, X, color, lo) {
  const w = Math.max(X.l.w, X.fs), h = Math.max(X.l.h, X.fs), g = ctx.createLinearGradient(0, 0, w * 0.96, h * 0.4), rn = seeded(X.seed + 7), n = Math.min(60, Math.ceil(w / X.fs * 5));
  for (let i = 0; i <= n; i++) g.addColorStop(i / n, rgba(color, (lo + (1 - lo) * Math.sqrt(rn())).toFixed(3)));
  return g;
}
/* 颗粒：一次填完，不逐点描 */
function specks(ctx, X, per, size, seed) {
  const rn = seeded(X.seed + seed), u = X.fs, m = Math.round(per * (X.o.grain == null ? 1 : clamp(X.o.grain, 0, 1)));
  ctx.beginPath();
  X.on.forEach((c) => { for (let i = 0; i < m; i++) { const z = size * (0.5 + rn()); ctx.rect(c.x - u * 0.25 + rn() * (c.w + u * 0.5), c.y + rn() * X.l.lh, z, z); } });
  ctx.fill();
}
const wave = (x, s) => Math.sin(x * 0.06 + s) * 1.8 + Math.sin(x * 0.17 + s * 2.3) * 1.1 + Math.sin(x * 0.53 + s * 5.1) * 0.7;
/* 撕下来的纸：每行一片，边是毛的 */
function scrap(ctx, X, jag) {
  const rn = seeded(X.seed + 3), st = 1.2;
  ctx.beginPath();
  X.l.lines.forEach((l, i) => {
    const w = Math.min(l.w, X.at - l.a);
    if (w <= 0) return;
    const x0 = -10, x1 = w + 10, y0 = l.y + (i ? -2 : 1), y1 = l.y + X.l.lh + 2, sd = i * 7 + (X.seed % 13), j = () => (rn() - 0.5) * jag;
    ctx.moveTo(x0 + wave(y0, sd), y0 + wave(x0, sd));
    for (let x = x0; x < x1; x += st) ctx.lineTo(x, y0 + wave(x, sd) + j());
    for (let y = y0; y < y1; y += st) ctx.lineTo(x1 + wave(y, sd + 2) + j(), y);
    for (let x = x1; x > x0; x -= st) ctx.lineTo(x, y1 + wave(x, sd + 4) + j());
    for (let y = y1; y > y0; y -= st) ctx.lineTo(x0 + wave(y, sd + 6) + j(), y);
    ctx.closePath();
  });
  ctx.fill();
}

/* ---------- 灯管走字的中线：把字画在一张小画布上，削到一个点宽，再连成短线。一个字只取一次 ---------- */
const TUBE = 112, EM = 84;
const tubes = new Map();
function thin(b, w) {
  for (let more = true; more;) {
    more = false;
    for (let s = 0; s < 2; s++) {
      const gone = [];
      for (let i = w + 1; i < b.length - w - 1; i++) {
        if (!b[i]) continue;
        const p2 = b[i - w], p3 = b[i - w + 1], p4 = b[i + 1], p5 = b[i + w + 1], p6 = b[i + w], p7 = b[i + w - 1], p8 = b[i - 1], p9 = b[i - w - 1], n = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
        if (n < 2 || n > 6) continue;
        if ((!p2 && p3) + (!p3 && p4) + (!p4 && p5) + (!p5 && p6) + (!p6 && p7) + (!p7 && p8) + (!p8 && p9) + (!p9 && p2) !== 1) continue;
        if (s ? (p2 && p4 && p8) || (p2 && p6 && p8) : (p2 && p4 && p6) || (p4 && p6 && p8)) continue;
        gone.push(i);
      }
      gone.forEach((i) => { b[i] = 0; });
      more = more || gone.length > 0;
    }
  }
  return b;
}
function tubeOf(X, ch) {
  const w = TUBE, g = X.pad, b = new Uint8Array(w * w), at = new Map(), seg = [];
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, w);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.font = EM + 'px ' + X.face; /* ds-ok 取字形用 */
  if (X.pen) pen.fill(g, ch, w / 2, w / 2, EM + 'px ' + X.face); else g.fillText(ch, w / 2, w / 2);
  const d = g.getImageData(0, 0, w, w).data;
  for (let y = 2; y < w - 2; y++) for (let x = 2; x < w - 2; x++) b[y * w + x] = d[(y * w + x) * 4 + 3] > 127 ? 1 : 0;
  thin(b, w);
  for (let i = 0; i < b.length; i++) {
    if (!b[i]) continue;
    let sx = 0, sy = 0, n = 0;
    for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) if (b[i + v * w + u]) { sx += u; sy += v; n++; }
    at.set(i, [((i % w) + sx / n + 0.5 - w / 2) / EM, (Math.floor(i / w) + sy / n + 0.5 - w / 2) / EM]);
  }
  at.forEach((p, i) => {
    let hit = 0;
    [1, w, w + 1, w - 1].forEach((k) => { const q = at.get(i + k); if (q) { hit = 1; seg.push(p[0], p[1], q[0], q[1]); } });
    if (!hit && ![1, w, w + 1, w - 1].some((k) => at.has(i - k))) seg.push(p[0], p[1], p[0] + 0.02, p[1] + 0.03);
  });
  tubes.set(X.face + ch, seg);
}
/* 先把没见过的字都取好中线，之后每一帧只查表。取不到（没有离屏画布）就改用实心字 */
function warm(l, o, face) {
  const need = [];
  l.lines.forEach((q) => q.cells.forEach((c) => { if (!tubes.has(face + c.c) && need.indexOf(c.c) < 0) need.push(c.c); }));
  if (!need.length) return true;
  if (typeof o.off !== 'function') return false;
  try {
    const cv = o.off(TUBE, TUBE), pad = cv.getContext('2d', { willReadFrequently: true });
    if (tubes.size && tubes.size + need.length > 240) { tubes.clear(); cv.width = cv.height = 1; return warm(l, o, face); }
    need.forEach((ch) => tubeOf({ face, pad, pen: !!o.font && pen.has(String(o.font)) }, ch));
    cv.width = cv.height = 1;
    return true;
  } catch (_) { return false; }
}
function pipe(ctx, X, all, color, width, blur) {
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = color; ctx.lineWidth = width;
  if (blur) { ctx.shadowColor = color; ctx.shadowBlur = blur * X.s; }
  ctx.beginPath();
  X.on.forEach((c, i) => {
    const u = X.fs * c.k, cs = Math.cos(c.r) * u, sn = Math.sin(c.r) * u, x = c.x + c.w / 2, y = c.y + X.l.lh / 2 + c.dy * X.fs + X.fs * 0.03, s = all[i];
    for (let j = 0; j < s.length; j += 4) {
      ctx.moveTo(x + s[j] * cs - s[j + 1] * sn, y + s[j] * sn + s[j + 1] * cs);
      ctx.lineTo(x + s[j + 2] * cs - s[j + 3] * sn, y + s[j + 2] * sn + s[j + 3] * cs);
    }
  });
  ctx.stroke();
  ctx.restore();
}
/* 纸上磨花的几处：颗粒聚成团 */
function stain(ctx, X) {
  const rn = seeded(X.seed + 5), u = X.fs;
  ctx.beginPath();
  X.on.forEach((c) => {
    if (rn() > 0.42) return;
    const x = c.x + rn() * c.w, y = c.y + rn() * X.l.lh, r = u * (0.25 + rn() * 0.3);
    for (let i = 0; i < u * 3; i++) { const a = rn() * 6.283, d = Math.sqrt(rn()) * rn() * r * 1.6; ctx.rect(x + Math.cos(a) * d, y + Math.sin(a) * d, 0.6, 0.6); }
  });
  ctx.fill();
}

/* 星尘写着的时候：手过之处先是一摊水雾，上沿和左边一道亮边；水干了字才一粒一粒显出来。
   f = 还有多湿（1 刚写，0 干了）。只在写到一半时有，写完就没了 */
const DRY = 1100;
const ease = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function damp(l, p, c, at) {
  const left = 1 - ease(0.8, 1, p), age = c.a + c.w > at + 0.01 ? 0 : Math.max(0, p - c.t) * time(l);
  return left * Math.exp(-age / DRY);
}
function fog(ctx, X) {
  const u = X.fs, rn = seeded(X.seed + 9), rim = mix(X.C.k, '#ffffff', 0.6), lines = [];
  X.on.forEach((c) => { const q = lines[lines.length - 1]; if (q && q[0].y === c.y) q.push(c); else lines.push([c]); });
  lines.forEach((cs) => {
    const y = cs[0].y, z = cs[cs.length - 1], open = z.x + z.w > X.at - z.a + z.x + 0.01, end = open ? z.x + X.at - z.a : z.x + z.w, x0 = -u * 0.26, x1 = open ? end : end + u * 0.24, w = x1 - x0;
    if (w <= 0 || cs.every((c) => c.f < 0.02)) return;
    /* 每个字的顶和底各鼓一点，字和字之间凹下去；标点那一格矮 */
    const top = [], bot = [];
    cs.forEach((c, i) => {
      const low = punct(c.c) && NOTAIL.indexOf(c.c) < 0, a = y + (low ? u * 0.5 : u * (-0.13 + rn() * 0.16)), b = y + u * (1.24 + rn() * 0.08), gap = rn();
      if (i) { top.push([c.x, Math.max(a, top[top.length - 1][1]) + u * 0.18 * gap]); bot.push([c.x, b - u * 0.07 * gap]); }
      [0.28, 0.74].forEach((k) => { if (c.x + c.w * k < x1) { top.push([c.x + c.w * k, a + u * 0.03 * rn()]); bot.push([c.x + c.w * k, b - u * 0.03 * rn()]); } });
    });
    if (!top.length) { top.push([(x0 + x1) / 2, y]); bot.push([(x0 + x1) / 2, y + u * 1.25]); }
    const t0 = top[0][1], b0 = bot[0][1], tz = top[top.length - 1][1], bz = bot[bot.length - 1][1], m0 = (t0 + b0) / 2, mz = (tz + bz) / 2;
    const run = (ps) => ps.forEach((q, i) => { const n = ps[i + 1]; if (n) ctx.quadraticCurveTo(q[0], q[1], (q[0] + n[0]) / 2, (q[1] + n[1]) / 2); else ctx.lineTo(q[0], q[1]); });
    const over = () => { ctx.moveTo(x0 + u * 0.16, b0 - u * 0.03); ctx.quadraticCurveTo(x0 - u * 0.03, b0 - u * 0.12, x0, m0 + u * 0.1); ctx.quadraticCurveTo(x0 + u * 0.04, t0 + u * 0.02, Math.min(top[0][0], x0 + u * 0.4), t0); run(top); if (open) ctx.lineTo(x1, tz); else ctx.quadraticCurveTo(x1, tz, x1, mz); };
    const under = () => { if (open) ctx.lineTo(x1, bz); else ctx.quadraticCurveTo(x1, bz, bot[bot.length - 1][0], bz); run(bot.slice().reverse()); ctx.lineTo(x0 + u * 0.16, b0 - u * 0.03); };
    const shade = (color, a) => {
      const g = ctx.createLinearGradient(x0, 0, x1, 0);
      cs.forEach((c) => g.addColorStop(clamp((c.x + c.w / 2 - x0) / w, 0, open ? 0.9 : 1), rgba(color, (a * c.f).toFixed(3))));
      if (open) g.addColorStop(1, rgba(color, (a * z.f * 0.3).toFixed(3)));
      return g;
    };
    const line = (path, a, lw) => { ctx.beginPath(); path(); ctx.lineWidth = lw; ctx.strokeStyle = shade(rim, a); ctx.stroke(); };
    ctx.lineJoin = 'round'; ctx.lineCap = 'butt';
    line(over, 0.42, u * 0.055); line(over, 0.3, u * 0.12);
    line(() => { ctx.moveTo(x1, bz); if (!open) ctx.moveTo(x1, mz); under(); }, 0.16, u * 0.07);
    ctx.beginPath(); over(); under(); ctx.closePath(); ctx.fillStyle = shade(X.C.k, X.C.lt ? 0.09 : 0.15); ctx.fill();
  });
}

const MAT = {
  /* 发光的粉笔：字身有细颗粒，外面一圈很淡的亮 */
  stardust(ctx, X) {
    const C = X.C, a = C.lt ? 0.5 : 1, wet = X.on.some((c) => c.f > 0.02);
    if (wet && !X.own) fog(ctx, X);
    ctx.fillStyle = streak(ctx, X, C.k, 0.82);
    glyphs(ctx, X, (c) => say(ctx, X, c.c, (X.fs * c.k).toFixed(2)));
    if (X.own) {
      ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = 'rgba(0,0,0,.34)';
      specks(ctx, X, X.fs * 9, 0.62, 1);
      if (wet) { ctx.fillStyle = 'rgba(0,0,0,.9)'; specks(ctx, Object.assign({}, X, { on: X.on.filter((c) => c.f > 0.08 && c.v > 0) }), X.fs * 16, 0.8, 4); } /* 半干：字还是一粒一粒的 */
      ctx.globalCompositeOperation = 'destination-over';
    }
    glow(ctx, X, rgba(C.k, 0.34 * a), 7);
    glow(ctx, X, rgba(C.k, 0.2 * a), 20);
    dwell(ctx, X, C.k, 0.24 * a);
    if (wet && X.own) fog(ctx, X);
  },
  /* 墨：有浓有淡，边上洇出一点 */
  paper(ctx, X) {
    const C = X.C;
    ctx.fillStyle = streak(ctx, X, C.k, 0.72);
    glyphs(ctx, X, (c) => say(ctx, X, c.c, (X.fs * c.k).toFixed(2)));
    if (X.own) ctx.globalCompositeOperation = 'destination-over';
    glow(ctx, X, rgba(C.k, 0.42), 1.6);
    dwell(ctx, X, C.k, 0.22);
  },
  /* 撕下来的纸片，字是镂空的，露出后面的底色 */
  survival(ctx, X) {
    const C = X.C;
    ctx.fillStyle = C.k;
    scrap(ctx, X, 1.5);
    if (X.own) ctx.globalCompositeOperation = 'destination-out';
    if (X.own) { ctx.fillStyle = rgba(C.bg, 0.6); specks(ctx, X, X.fs * 6, 0.62, 2); stain(ctx, X); }
    ctx.fillStyle = C.bg; ctx.strokeStyle = C.bg; ctx.lineWidth = X.fs * 0.012;
    glyphs(ctx, X, (c) => { say(ctx, X, c.c, (X.fs * c.k).toFixed(2)); rim(ctx, X, c.c, (X.fs * c.k).toFixed(2)); });
    const l = X.l.lines[X.l.lines.length - 1], x0 = l.w * 0.52, x1 = Math.min(l.w, X.at - l.a) + 6;
    if (X.own && x1 > x0 + X.fs) {
      ctx.lineWidth = 1.3; ctx.strokeStyle = rgba(C.bg, 0.7); ctx.beginPath();
      for (let x = x0; x < x1; x += 4) ctx.lineTo(x, l.y + X.l.lh * 0.52 - Math.sin((x - x0) / (l.w * 0.48 + 6) * 2.6) * X.fs * 0.3 + wave(x * 2, 1) * 0.6);
      ctx.stroke();
    }
  },
  /* 霓虹管：细管，芯是白的，光散在后面 */
  cyber(ctx, X) {
    const C = X.C, core = mix(C.neon, '#ffffff', 0.86), fs = X.fs, all = X.piped ? X.on.map((c) => tubes.get(X.face + c.c) || []) : null;
    if (all) {
      const w = Math.max(1.5, fs * 0.072);
      dwell(ctx, X, C.neon, 0.36);
      pipe(ctx, X, all, rgba(C.neon, 0.5), w, 16);
      pipe(ctx, X, all, C.neon, w, 5);
      pipe(ctx, X, all, core, w * 0.46, 0);
      /* 停得久的字烧得更白 */
      const hot = X.on.map((c, i) => i).filter((i) => X.on[i].d >= 0.8);
      if (hot.length) pipe(ctx, Object.assign({}, X, { on: hot.map((i) => X.on[i]) }), hot.map((i) => all[i]), mix(C.neon, '#ffffff', 0.72), w * 1.1, 8);
      return;
    }
    ctx.lineJoin = 'round';
    if (X.own) {
      ctx.fillStyle = core; glyphs(ctx, X, (c) => say(ctx, X, c.c, (X.fs * c.k).toFixed(2)));
      ctx.globalCompositeOperation = 'destination-out'; ctx.strokeStyle = '#000'; ctx.lineWidth = fs * 0.075; /* ds-ok 擦除用 */
      glyphs(ctx, X, (c) => rim(ctx, X, c.c, (X.fs * c.k).toFixed(2)));
      ctx.globalCompositeOperation = 'destination-over'; ctx.fillStyle = C.neon; glyphs(ctx, X, (c) => say(ctx, X, c.c, (X.fs * c.k).toFixed(2)));
      ctx.globalCompositeOperation = 'destination-out'; ctx.lineWidth = fs * 0.044; ctx.strokeStyle = '#000'; /* ds-ok 擦除用 */
      glyphs(ctx, X, (c) => rim(ctx, X, c.c, (X.fs * c.k).toFixed(2)));
      ctx.globalCompositeOperation = 'destination-over'; ctx.fillStyle = rgba(C.neon, 0.5); glyphs(ctx, X, (c) => say(ctx, X, c.c, (X.fs * c.k).toFixed(2)));
    } else {
      ctx.fillStyle = core; glyphs(ctx, X, (c) => say(ctx, X, c.c, (X.fs * c.k).toFixed(2)));
      ctx.strokeStyle = C.neon; ctx.lineWidth = fs * 0.036; glyphs(ctx, X, (c) => rim(ctx, X, c.c, (X.fs * c.k).toFixed(2)));
    }
    glow(ctx, X, rgba(C.neon, 0.5), 4);
    glow(ctx, X, rgba(C.neon, 0.42), 13);
    dwell(ctx, X, C.neon, 0.36);
  },
};

function draw(ctx, l, o, look) {
  const C = tone(look, o.pal, o.colors), at = reach(l, o.p, o.cut), on = [], off = [], p = o.p == null ? 1 : clamp(+o.p || 0, 0, 1), mist = look === 'stardust' && p < 1 && Array.from(l.text).length > 4;   // 就几个字：雾比字还大，看着像一块牌子，直接写
  let part = null;
  l.lines.forEach((q) => q.cells.forEach((c) => {
    const d = { c: c.c, x: c.x, w: c.w, y: q.y, k: c.k, dy: c.dy, r: c.r, d: c.d, a: c.a, f: 0, v: 1 };
    if (mist) { d.f = damp(l, p, c, at); d.v = ease(0.06, 0.62, 1 - d.f); }
    if (c.a < at - 0.01) { on.push(d); if (c.a + c.w > at + 0.01) part = { l: q, x: at - q.a }; } else off.push(d);
  }));
  const X = { l, o, C, fs: l.fs, at, on, s: scaleOf(ctx, o), own: !!o.own, seed: seedOf(l.text), face: fontOf(o), pen: !!o.font && pen.has(String(o.font)), piped: !!o.piped };
  if (on.length) {
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (part) {
      const y = part.l.y, h = l.lh, e = l.fs * 0.12, w = l.w + PAD * 2;
      ctx.beginPath();
      if (y > 0) ctx.rect(-PAD, -PAD, w, y + PAD);
      ctx.moveTo(-PAD, y - (y > 0 ? 0 : PAD)); ctx.lineTo(part.x + e, y - (y > 0 ? 0 : PAD)); ctx.lineTo(part.x - e, y + h + PAD); ctx.lineTo(-PAD, y + h + PAD); ctx.closePath();
      ctx.clip();
    }
    MAT[look](ctx, X);
    ctx.restore();
  }
  /* 还没写到的：印刷体，等着被写。只有「没写成」的那一句才露出来 */
  if (o.cut && off.length) {
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = l.fs + 'px ' + UI; ctx.fillStyle = rgba(C.ink, C.soft);
    off.forEach((c) => ctx.fillText(c.c, c.x + c.w / 2, c.y + l.lh / 2 + 1));
    ctx.restore();
  }
}

/* o = { look, pal, colors, p, cut, font, own, off, scale, grain } */
function paint(ctx, l, o) {
  if (!l || !l.lines || !l.lines.length) return;
  o = o || {};
  if (o.cut == null && l.cut) o = Object.assign({}, o, { cut: true });
  const look = own(MAT, o.look) ? o.look : 'stardust';
  if (look === 'cyber') o = Object.assign({}, o, { piped: warm(l, o, fontOf(o)) });
  if (!o.own && !o.piped && look !== 'paper' && typeof o.off === 'function') {
    const s = scaleOf(ctx, o), w = l.w + PAD * 2, h = l.h + PAD * 2, cv = o.off(Math.ceil(w * s), Math.ceil(h * s)), g = cv && cv.getContext('2d');
    if (g) {
      g.setTransform(s, 0, 0, s, PAD * s, PAD * s);
      g.clearRect(-PAD, -PAD, w, h);
      draw(g, l, Object.assign({}, o, { own: true, scale: s }), look);
      ctx.drawImage(cv, 0, 0, cv.width, cv.height, -PAD, -PAD, cv.width / s, cv.height / s);
      cv.width = cv.height = 1;
      return;
    }
  }
  draw(ctx, l, o, look);
}

/* 量字：把画布变成 layout 要的 measure。每个字占的格子按故事正文的字体量，不按手写体量：
   手写的英文字母很窄，照它量会挤成一团（网页同样）。look 只有纸本要给，它的正文是楷体 */
const KAI = '"CyWenKai","Kaiti SC","STKaiti","Songti SC",serif';
const measurer = (ctx, font, look) => (t, fs) => { ctx.font = fs + 'px ' + (look === 'paper' ? KAI : UI); return ctx.measureText(t).width; };

module.exports = { PAD, layout, fit, paint, measurer, reach, cutAt, time, tone };
