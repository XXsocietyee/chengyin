// 进题：故事里正在读的那几行字自己变成题。八种题各有各的变法，都从字、行、标点里来；四个主题动法不同。
// 照搬原型 kit/entry.js；句号那种（choice-dot）从 kinds/choice/play/7-dot.js 的进场来。
//
//   const Z = gait(look, { C, W, H, y0, dpr, top });   一次进场一个
//   const story = chars(ctx, from, C) 或 fromText(ctx, 题面, {…});
//   clock.kick(() => { const r = enter('order', ctx, clock.now() - t0, story, Z); … return r < 2; });
// enter 回 0 还在变 | 1 题可以出来了（上面还有一点没散完）| 2 演完，把画布拿掉。最长 1.2 秒，排序 1.3 秒，句号 1.7 秒。
const { mix, ease, mixHex } = require('./u.js');
const { pack, unpack, worn } = require('./pack.js');
const pen = require('./pen.js');

const { seg, out: eo, in: ei, io, back } = ease;
const END = 1.2;
const endOf = (kind) => ({ 'choice-dot': 1.7, order: 1.4 }[kind] || END);   // 句号题的字要一群一群掉进各自的圆，收得晚；排序自己在 1.3 秒收，纸本一格一格走，会晚两帧
const PI = Math.PI;

// 主题的动法：星尘顺滑，纸本一格一格（定格动画），末世带震，城市会闪。
// o：C 颜色、W H 整屏多大、y0 题面底边、dpr 画布真正的倍数、top 画布左上角在整屏的哪一行、
//    reduced 减弱动态，直接演完，avoid 不许飞出去的字（选字题把候选字放进来，免得剧透）、holes 句号题每个圆的 [x, y, 半径]
function gait(look, o) {
  const Z = Object.assign({ W: 390, H: 844, y0: 155, dpr: 2, top: 0, avoid: '', holes: null, reduced: false }, o);
  Z.look = look;
  Z.t = (t) => (look === 'paper' ? Math.floor(t * 15) / 15 : t);
  Z.blink = look === 'cyber' ? 1 : 0;
  // 没演完就离开时调用；演完了会自己收
  Z.free = () => {
    if (Z.P) unpack(Z.P);
  };
  return Z;
}

// 画一个字。q：{ c 字, x 左, y 基线, w 宽, z 字号, f 字体, col 颜色, a 透明度 }
function chr(c, q, x, y, opt) {
  const o = opt || {};
  if (o.a != null && o.a <= 0.004) return;
  c.save();
  c.globalAlpha *= (o.a == null ? 1 : o.a) * q.a;
  c.fillStyle = o.col || q.col;
  c.textBaseline = 'alphabetic';
  if (o.r || o.sx != null || o.sy != null) {
    c.translate(x + q.w / 2, y - q.z * 0.36);
    if (o.r) c.rotate(o.r);
    c.scale(o.sx == null ? 1 : o.sx, o.sy == null ? 1 : o.sy);
    pen.fill(c, q.c, -q.w / 2, q.z * 0.36, q.f);
  } else pen.fill(c, q.c, x, y, q.f);
  c.restore();
}

function stroke(c, p, col, w) {
  c.strokeStyle = col;
  c.lineWidth = w;
  c.lineJoin = c.lineCap = 'round';
  c.beginPath();
  p.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])));
  c.stroke();
}

// ---- 字从哪来 ----
// 故事正文的字距，几个字宽：和 pages/play 的 .chfull__para、网页的 .ln 同一个数。不算进来，越往后的字越靠左，从中间分开时会分错边
const GAP = { stardust: 0.01, paper: 0.02, survival: 0.02, cyber: 0.02 };
// 基线在一行正中往下多少个字高：苹方 0.36，纸本的文楷高一点，0.334。连线从中间裂开时按基线看在裂口哪一边，差半像素就会分错
const NOH = '，。、；：？！）」』》”’…—,.;:?!)';

// 外壳给的几段字和位置 → 一个字一个字的位置。
// from：[{ text, x, y, w, h?, z 字号, lh 行高, f? 字体, weight?, col?, a?, ls? 字距像素 }]，x y w h 是那一段在屏幕上的框，页面像素。
// o：top、bottom 只收整屏里这一段的字（卷出去的不要），limit 最多几个字，从后往前留
function chars(c, from, C, opt) {
  const o = Object.assign({ top: 96, bottom: 840, limit: 500 }, opt);
  const r = [];
  let ln = -1;
  c.save();
  (from || []).forEach((p, pi) => {
    const s = String(p.text || '');
    if (!s.trim() || p.x == null || p.y == null) return;
    const z = p.z || 17;
    const lh = p.lh || z * 1.8;
    const w = p.w || 1e9;
    const f = p.f || `${p.weight || 400} ${z}px ${C.face}`;
    const ls = p.ls == null ? z * (GAP[C.mat] || 0) : p.ls;
    let x = 0;
    let row = 0;
    ln += 1;
    Array.from(s).forEach((ch) => {
      if (ch === '\n') {
        x = 0;
        row += 1;
        ln += 1;
        return;
      }
      const cw = pen.width(c, ch, f) + ls;
      if (x > 0 && x + cw > w + 0.5) {
        // 标点不能打头：前面那个字跟着一起下去，和正文的断行一样
        let k = r.length;
        if (NOH.indexOf(ch) >= 0) {
          while (k > 0 && r[k - 1].ln === ln && NOH.indexOf(r[k - 1].c) >= 0) k -= 1;
          k = k > 1 && r[k - 1].ln === ln && r[k - 2].ln === ln ? k - 1 : r.length;
        }
        if (k < r.length || NOH.indexOf(ch) < 0) {
          const back = r.slice(k);
          const from0 = back.length ? back[0].x : 0;
          row += 1;
          ln += 1;
          back.forEach((q) => { q.x += p.x - from0; q.y += lh; q.t += lh; q.ln = ln; });
          x = back.length ? x - (from0 - p.x) : 0;
        }
      }
      if (ch.trim()) {
        const mid = p.y + (row + 0.5) * lh;
        r.push({
          c: ch, x: p.x + x, w: cw, y: mid + z * (C.mat === 'paper' ? 0.334 : 0.36), t: mid - z * 0.7, h: z * 1.4,
          f, z, col: p.col || C.ink, a: p.a == null ? 1 : p.a, ln, p: pi,
        });
      }
      x += cw;
    });
  });
  c.restore();
  const see = r.filter((q) => q.t + q.h >= o.top && q.t <= o.bottom).slice(-o.limit);
  // 空行和卷出去的行去掉以后，行号重新从 0 连着排
  let was = null;
  let no = -1;
  see.forEach((q) => {
    if (q.ln !== was) {
      was = q.ln;
      no += 1;
    }
    q.ln = no;
  });
  return see;
}

// 故事里没有位置时，从题面自己的字长出来
function fromText(c, text, C, box) {
  const b = Object.assign({ x: 28, y: 122, w: 334, z: 20, lh: 32.4, weight: 500, ls: 0 }, box);
  return chars(c, [Object.assign({ text }, b)], C, { top: 0, bottom: 1e9 });
}

// ---- 八种变法。t 秒，S 是那些字，Z 是动法 ----
const E = {
  // 选字：一个字从句子里被抽走，原地留下空格
  spell(c, t, S, Z) {
    if (!Z.pk) {
      const skip = `的了着是在和与${Z.avoid}`;
      Z.pk = S.filter((q) => /[\u4e00-\u9fff]/.test(q.c) && skip.indexOf(q.c) < 0).pop() || Z.mid;
    }
    const m = Z.pk;
    const k = io(seg(t, 0.18, 0.85));
    const a = 1 - seg(t, 0.8, 1.15);
    S.forEach((q) => {
      if (q === m) return;
      const d = Math.hypot(q.x - m.x, q.y - m.y);
      const u = seg(t, 0.3 + d / 900, 0.62 + d / 900);
      chr(c, q, q.x + (q.x - m.x) * u * 0.22, q.y + (q.y - m.y) * u * 0.22, { a: 1 - u });
    });
    c.save();
    c.globalAlpha *= seg(t, 0.12, 0.25) * (1 - seg(t, 0.75, 1));
    c.strokeStyle = m.col;
    c.lineWidth = 1.4;
    c.strokeRect(m.x - 1, m.y - m.z * 0.95, m.w + 2, m.z * 1.16);
    c.restore();
    const s = 1 + k * 7;
    chr(c, m, mix(m.x, Z.W / 2 - m.w / 2, k), mix(m.y, Z.y0 + 200, k) - Math.sin(k * 3.14) * 30, { a, sx: s, sy: s });
    return t > 0.85 ? 1 : 0;
  },
  // 排序：一行一行变成条子，先换了次序，再从两边抽走
  order(c, t, S, Z) {
    const dust = Z.look === 'stardust';
    // 进场拿到的是段落原文。只裁掉排序动效里的行尾标点，不改正文和回看数据。
    if (!Z.strips) {
      const lines = [];
      S.forEach((q) => {
        if (!lines[q.ln]) lines[q.ln] = [];
        lines[q.ln].push(q);
      });
      if (dust) lines.forEach((line) => {
        while (line.length && NOH.includes(line[line.length - 1].c)) line.pop();
      });
      Z.strips = lines.filter((line) => line.length);
    }
    const rows = Z.strips.map((line) => line[line.length - 1]);
    const n = rows.length;
    if (!n) return 2;
    for (let l = 0; l < n; l += 1) {
      const p = n < 2 ? 0 : (l * 2 + 1) % (n + (n % 2 ? 0 : 1));
      const k = io(seg(t, 0.16 + l * 0.03, 0.62 + l * 0.03));
      const off = ei(seg(t, 0.72 + l * 0.035, 1.08 + l * 0.035));
      const dy = ((rows[p] || rows[l]).y - rows[l].y) * k;
      const dx = Math.sin(k * 3.14) * (l % 2 ? 46 : -46) + off * (l % 2 ? 1 : -1) * (Z.W + 40);
      c.save();
      c.globalAlpha *= 0.13 * seg(t, 0, 0.2);
      c.fillStyle = Z.C.ink;
      // 星尘先让字在原位收成纸带，再让纸带换位、抽走。
      const fold = dust ? io(seg(t - Math.min(l * 0.03, 0.12), 0, 0.16)) : 0;
      const w = dust ? Math.min(Z.W - 36, Math.max(rows[l].h, rows[l].x + rows[l].w - 8)) * (1 - fold * 0.2) : Z.W - 36;
      if (dust && c.createLinearGradient) {
        const band = c.createLinearGradient(18 + dx, 0, 18 + dx + w, 0);
        band.addColorStop(0, 'transparent');
        band.addColorStop(0.18, Z.C.ink);
        band.addColorStop(0.82, Z.C.ink);
        band.addColorStop(1, 'transparent');
        c.fillStyle = band;
      }
      c.fillRect(18 + dx, rows[l].t + dy + 1, w, (rows[l].h - 2) * (1 - fold * 0.4));
      c.restore();
      if (fold < 1) Z.strips[l].forEach((q) => {
        chr(c, q, q.x + dx, q.y + dy, dust ? { a: 1 - fold, sy: 1 - fold * 0.6 } : null);
      });
    }
    if (t > 1.3) return 2;
    return t > 0.95 ? 1 : 0;
  },
  // 连线：整段从中间裂开，两半各退一边
  match(c, t, S, Z) {
    const half = Z.W / 2;
    const cy = Z.H * (500 / 844);
    const y0 = S[0].t - 16;
    const y1 = Z.ly + 20;
    const dn = eo(seg(t, 0, 0.34));
    const k = io(seg(t, 0.34, 0.95));
    const zig = (y) => half + (Math.floor(y / 13) % 2 ? 7 : -7) + Math.sin(y * 0.37) * 5;
    const p = [];
    for (let y = y0; y <= mix(y0, y1, dn); y += 6.5) p.push([zig(y), y]);
    [-1, 1].forEach((s) => {
      c.save();
      c.globalAlpha *= 1 - seg(t, 0.75, 1.05);
      c.translate(half + s * k * 190, cy);
      c.rotate(s * k * 0.05);
      c.translate(-half, -cy);
      S.forEach((q) => {
        if (q.x + q.w / 2 < zig(q.y) === s < 0) chr(c, q, q.x, q.y);
      });
      if (p.length > 1) stroke(c, p, Z.C.ink, 1.3);
      c.restore();
    });
    if (t > 1.1) return 2;
    return t > 0.78 ? 1 : 0;
  },
  // 分类：一根线绕住最后几句，再掐成两个圈
  sorting(c, t, S, Z) {
    const half = Z.W / 2;
    const cy = Z.ly - 24;
    const k = eo(seg(t, 0.04, 0.5));
    const s = io(seg(t, 0.58, 1.05));
    const N = 80;
    const p = [];
    S.forEach((q) => {
      const near = Math.abs(q.y - cy) < 50;
      const u = near ? s : seg(t, 0.1, 0.45);
      const dx = near ? (q.x < half ? -1 : 1) * s * 26 : 0;
      chr(c, q, q.x + dx, q.y - (near ? 0 : u * 10), { a: near ? 1 - seg(t, 0.7, 1.05) : 1 - u });
    });
    for (let i = 0; i <= N * k; i += 1) {
      const a = (i / N) * 6.283 - 1.2;
      const x = Math.cos(a);
      p.push([half + x * (half - 17), cy + Math.sin(a) * 56 * (1 - s * 0.96 * Math.exp(-x * x * 9))]);
    }
    c.save();
    c.globalAlpha *= 1 - seg(t, 0.95, END);
    stroke(c, p, Z.C.ink, 2.4);
    c.restore();
    return t > 0.92 ? 1 : 0;
  },
  // 剧情选择：别的句子退下去，最后一句被一笔描过，笔没停，往下走
  story(c, t, S, Z) {
    const k = io(seg(t, 0.1, 0.7));
    const go = ei(seg(t, 0.72, 1.1));
    const x = mix(Z.x0, Z.x1, k);
    const p = [[mix(Z.x0, Z.x1, go), Z.ly + 7], [x, Z.ly + 7]];
    S.forEach((q) => {
      const e = q.ln === Z.last;
      const wait = (Z.last - q.ln) * 0.04;
      const u = seg(t, 0.04 + wait, 0.34 + wait);
      const w = e ? seg(x, q.x - 6, q.x + 16) : 0;
      chr(c, q, q.x, q.y - (e ? Math.sin(w * 3.14) * 5 : u * 12), {
        a: e ? (0.55 + 0.45 * w) * (1 - seg(t, 0.8, 1.05)) : 1 - u,
      });
    });
    if (go > 0) {
      p.push([Z.x1 + go * 20, Z.ly + 7 + go * 60]);
      p.push([mix(Z.x1, 60, go), Z.ly + 7 + go * 210]);
    }
    c.save();
    c.globalAlpha *= 1 - seg(t, 1, END);
    stroke(c, p, Z.C.ink, 2.6);
    c.restore();
    return t > 0.95 ? 1 : 0;
  },
  // 选择（竹简）：行距收紧，每行字压成一根线
  choice(c, t, S, Z) {
    const n = Z.last + 1;
    const cy = mix(Z.y0, Z.H - 40, 0.5);
    S.forEach((q) => {
      const k = ei(seg(t, 0.02 + Math.abs(q.ln - n / 2) * 0.02, 0.46));
      const g = io(seg(t, 0.4, 0.82));
      const y = mix(q.y - q.z * 0.36, cy + (q.ln - (n - 1) / 2) * 5, Math.max(k * 0.5, g));
      chr(c, q, mix(q.x, 24 + (q.x - 24) * 1.02, k), y + q.z * 0.36, {
        sy: Math.max(0.05, 1 - k * 0.95), sx: 1 + k * 0.12, a: 1 - seg(t, 0.84, 0.98),
      });
    });
    if (t > 1) return 2;
    return t > 0.8 ? 1 : 0;
  },
  // 选图：一枚镜片扫过这几行字，贴到眼前
  image(c, t, S, Z) {
    const a = io(seg(t, 0.05, 0.72));
    const big = ei(seg(t, 0.7, 1.12));
    const x = mix(60, Z.W - 140, a);
    const y = Z.ly - 70 + Math.sin(a * 5) * 34;
    const r = eo(seg(t, 0, 0.2)) * 62 + big * 620;
    const m = 1.75 + big * 3;
    c.save();
    c.beginPath();
    c.rect(0, 0, Z.W, Z.H);
    c.arc(x, y, r, 0, 7, true);
    c.clip();
    S.forEach((q) => chr(c, q, q.x, q.y, { a: mix(1, 0.35, seg(t, 0, 0.3)) }));
    c.restore();
    c.save();
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.clip();
    c.globalAlpha *= 1 - big;
    c.translate(x, y);
    c.scale(m, m);
    c.translate(-x, -y);
    S.forEach((q) => {
      if (Math.hypot(q.x - x, q.y - y) < 80) chr(c, q, q.x, q.y);
    });
    c.restore();
    c.save();
    c.globalAlpha *= 1 - big;
    c.strokeStyle = Z.C.ink;
    c.lineWidth = 3;
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.stroke();
    c.restore();
    return t > 0.9 ? 1 : 0;
  },
  // 选择（句号）：最后那个「。」胀到比屏幕还大，字被罩进去的地方反色，再一群一群掉进各自的圆。
  // 原型这一段 2.05 秒，1.02 秒胀满，后半是题自己的圆和标题长出来；这里只管胀和字，回 1 以后底色归题自己画
  'choice-dot': function dot(c, now, S, Z) {
    const t = now;
    if (!Z.P) {
      Z.P = pack(Z.C, Z.look, Z.dpr);
      Z.dot = S.filter((q) => q.c === '。').pop() || null;
      const d = Z.dot || Z.end[Z.end.length - 1];
      Z.at = [d.x + d.w * 0.3, d.y - d.z * 0.12, d.z * 0.17];
    }
    const G = ground(Z.P);
    const [dx, dy, dz] = Z.at;
    const p = seg(t, 0.34, 1.02);
    const R = Math.hypot(Math.max(dx, Z.W - dx), Math.max(dy, Z.H - dy)) + 40;
    const r = mix(dz * (1 + back(seg(t, 0.04, 0.34)) * 2.4), R, Math.pow(p, 2.8));
    const holes = Z.holes && Z.holes.length ? Z.holes : null;
    const inside = () => S.forEach((q, j) => {
      if (q === Z.dot) return;
      const o = holes ? holes[j % holes.length] : [Z.W / 2, Z.H * 0.72];
      const u = expo(seg(t, 0.84 + (j % 11) * 0.016, 1.5 + (j % 11) * 0.016));
      const x = mix(q.x + q.w / 2, o[0] + (((j * 37) % 17) - 8) * 2, u);
      const y = mix(q.y - q.z * 0.36, o[1] + (((j * 53) % 17) - 8) * 2, u);
      chr(c, q, x - q.w / 2, y + q.z * 0.36, {
        col: G.f, sx: 1 - u * 0.5, sy: 1 - u * 0.5, r: u * ((j % 5) - 2) * 0.6, a: 1 - seg(u, 0.86, 1),
      });
    });
    if (p >= 1) {
      inside();
      // 原型里圆盖在字上面。圆由题自己画在这块画布底下，所以把圆的地方擦掉，字才像掉进去
      if (holes) {
        c.save();
        c.globalCompositeOperation = 'destination-out';
        holes.forEach((o, i) => {
          const r1 = (o[2] || 0) * expo(seg(t, 0.98 + i * 0.05, 1.5 + i * 0.05));
          if (r1 < 0.5) return;
          c.beginPath();
          c.arc(o[0], o[1], r1, 0, 7);
          c.fill();
        });
        c.restore();
      }
      return 1;
    }
    S.forEach((q) => {
      if (q !== Z.dot) chr(c, q, q.x, q.y);
    });
    flood(c, Z.P, G, dx, dy, r, p, () => {
      c.fillStyle = G.b;
      c.fillRect(-20, -20, Z.W + 40, Z.H + 40);
      inside();
    });
    if (p <= 0) {
      c.save();
      c.globalCompositeOperation = 'destination-out';
      c.beginPath();
      c.arc(dx, dy, r * 0.56, 0, 7);
      c.fill();
      c.restore();
    }
    // 整屏都护住，只轻轻磨一层，和原型一样
    worn(c, Z.P, { w: Z.W, h: Z.H, top: Z.top, frame: Math.floor(now * 15), clear: [[-9, -9, Z.W + 30, Z.H + 36]] });
    return 0;
  },
};

function expo(k) {
  if (k <= 0) return 0;
  if (k >= 1) return 1;
  return k < 0.5 ? Math.pow(2, 18 * k - 9) / 2 : (2 - Math.pow(2, 9 - 18 * k)) / 2;
}

// 句号题第一张底：b 底色 f 字色 t 灯管色。q-dot 打开时的底色要和这个一样，接缝才看不出来
function ground(S) {
  if (S.mat === 'stardust') return { b: S.ink, f: S.bg };
  if (S.mat === 'paper') return { b: S.pal[0], f: S.lt ? S.bl[0][1] : '#1C1A18' };
  if (S.mat === 'survival') return { b: S.hot, f: '#141819' };
  return {
    b: mixHex(S.lt ? '#ffffff' : '#05060c', S.pal[0], 0.2),
    f: S.lt ? mixHex(S.pal[0], '#000000', 0.25) : S.pal[0],
    t: S.pal[0],
  };
}

// 四个主题换的是「怎么胀」：星尘一刀切；纸本先压一块错版；末世一条条钢闸错开推；城市一圈圈灯管往外点亮
function flood(c, S, G, x, y, r, p, fn) {
  c.save();
  if (S.mat === 'paper') {
    c.save();
    c.globalCompositeOperation = 'multiply';
    c.fillStyle = G.b;
    c.beginPath();
    c.arc(x - 26 * p, y - 20 * p, r * 1.22 + 8, 0, 7);
    c.fill();
    c.restore();
  }
  if (S.mat === 'cyber') {
    c.save();
    c.strokeStyle = c.shadowColor = G.t;
    for (let i = 6; i >= 0; i -= 1) {
      c.globalAlpha = i ? 0.55 - i * 0.07 : 1;
      c.shadowBlur = S.glow * 1.6;
      c.lineWidth = i ? 2 : 5;
      c.beginPath();
      c.arc(x, y, r + i * i * 5 * (p * 3 + 0.2), 0, 7);
      c.stroke();
    }
    c.restore();
  }
  c.beginPath();
  if (S.mat === 'survival') {
    const off = p > 0 ? Math.sin(p * PI) * 190 : 0;
    const n = 9 + Math.floor(p * 14);
    const h = (r * 2) / n;
    for (let i = 0; i < n; i += 1) {
      const v = -r + h * (i + 0.5);
      const d = off ? (off * (((i * 7) % 5) - 2)) / 2 : 0;
      const w = Math.max(0, Math.sqrt(Math.max(0, r * r - v * v)) * (1 - Math.abs(d) / (r * 5 + 1)));
      c.rect(x - w + d, y + v - h / 2, w * 2, h - (off ? 2.5 : 0) + 0.4);
    }
  } else c.arc(x, y, r, 0, 7);
  c.clip();
  fn();
  c.restore();
}

// 每帧一次：清画布、套上这个主题的动法、画。看文件开头
function enter(kind, c, sec, story, Z) {
  const t = Z.t(sec);
  c.setTransform(Z.dpr, 0, 0, Z.dpr, 0, 0);
  c.globalAlpha = 1;
  c.shadowBlur = 0;
  c.clearRect(0, 0, Z.W, Z.H);
  if (Z.reduced || !E[kind] || !story || !story.length || sec >= endOf(kind)) {
    Z.free();
    return 2;
  }
  if (!Z.end) {
    Z.last = story.reduce((m, q) => Math.max(m, q.ln), 0);
    Z.end = story.filter((q) => q.ln === Z.last);
    const tail = Z.end[Z.end.length - 1];
    Z.mid = Z.end[Z.end.length >> 1];
    Z.ly = Z.mid.y;
    Z.x0 = Z.end[0].x;
    Z.x1 = tail.x + tail.w;
  }
  c.save();
  c.translate(0, -Z.top);
  // 句号那种自己带四套胀法，不再叠闪和光。题目里整屏都不晃，末世也不
  const own = kind === 'choice-dot';
  if (!own && Z.blink && t > 0.08 && Math.sin(t * 91) > 0.82) c.globalAlpha = 0.45;
  if (!own && Z.blink) {
    c.shadowColor = Z.C.acc;
    c.shadowBlur = 7 * Z.dpr;
  }
  const r = E[kind](c, t, story, Z);
  c.restore();
  if (r === 2) Z.free();
  return r;
}

const KINDS = Object.keys(E);

module.exports = { enter, gait, chars, fromText, chr, ground, KINDS, END };
