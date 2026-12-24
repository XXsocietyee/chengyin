/* 卷进去 · 纸本：立体贺卡。规矩见 ENTER.md
   票是一张对折的卡：折线在票的下边。封面朝人倒下来，它的背面就是地；留在原处的那一页是天，天上开着一道门。
   所有东西的位置只由一个数决定：卡打开了多少度 q。长度单位：卡宽 10，每页长 15；折线在 y=0、z=0，x 沿折线。
     背页方向 B=(0,1,0)，底页方向 G=(0,cos q,sin q)。
     平行折：贴在底页离折线 b、用撑条连到背页离折线 a 的一层，上面任何一点 = x + b·G + a·B，始终平行背页。合上时它离折线 a+b，不能超过 15。
     V 形折：两片在中线相连，中线和底页、和竖的那一页各夹角 v。竖片绕竖边转出去的角 p：sin p = cot v · tan(q/2)。q=0 时 p=0，全平；q=2v 时正好转足 90 度。门的两扇、几棵树都是它。
   前半段 front()（票夹页）和后半段 back()（游戏页）各画各的，中间只隔满屏一格 FULL，互相不拿东西。 */
(() => {
  const MS = 5200, LAND = .86, TL = MS * LAND, FULL = [232, 220, 195] /* #e8dcc3 */, DIR = 'assets/in/paper/', PW = 10, PL = 15, TH = .07, D2R = Math.PI / 180, DW = 4, DH = 6, VD = .866, KD = 7;
  const {seg, mix, E} = FIN, sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  /* 折：q 弧度。o.k：g 底页上，l 平行层，v 竖片（u 离竖边多远、正负是往哪边，s 往前 1 往后 -1，c = cot v） */
  const FOLD = {PW, PL, turn: (q, c) => Math.asin(clamp(c * Math.tan(q / 2), 0, 1)),
    at(q, x, b, a, n = 0, u = 0, c = 0, s = 1) { const p = FOLD.turn(q, c); return [x + u * Math.cos(p), b * Math.cos(q) + a, b * Math.sin(q) + n + s * Math.abs(u) * Math.sin(p)]; }, ground: (q, x, b, n = 0) => [x, b * Math.cos(q) + n * Math.sin(q), b * Math.sin(q) - n * Math.cos(q)]};

  /* ---------- 剪纸：轮廓 → 有厚度、有白边的一片 ---------- 每点 12 个数：x b a n | u c 贴图u 贴图v | 颜色 种类；c 带正负：往前正，往后负 */
  const PAPER = 0, FACE = 1, WIN = 2, GND = 3, SKY = 4, PRINT = 5, EDGE = 6, LINE = 7, PATH = 8;
  const ear = p => { const n = p.length, I = [...Array(n).keys()], X = (a, b, c) => (p[b][0] - p[a][0]) * (p[c][1] - p[a][1]) - (p[b][1] - p[a][1]) * (p[c][0] - p[a][0]), o = []; let i = 0, miss = 0; while (I.length > 3 && miss <= I.length) { const m = I.length, a = I[(i + m - 1) % m], b = I[i % m], c = I[(i + 1) % m]; if (X(a, b, c) > 1e-9 && !I.some(k => k !== a && k !== b && k !== c && X(a, b, k) >= 0 && X(b, c, k) >= 0 && X(c, a, k) >= 0)) { o.push(a, b, c); I.splice(i % m, 1); miss = 0; } else if (Math.abs(X(a, b, c)) <= 1e-9) { I.splice(i % m, 1); miss = 0; } else { i++; miss++; } i %= I.length; } if (I.length === 3) o.push(...I); return o; };
  const area = p => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0);
  function sheet() {
    const V = [], pts = [], put = (x, b, a, n, u, c, s, t, col, k) => V.push(x, b, a, n, u, c, s, t, col[0], col[1], col[2], k), WH = [.97, .945, .88];
    /* poly 是 [x, a]。o：b 离折线、n0 前后、col、k 种类、v 竖片 {x0, c}、uv 函数、t 厚度 */
    const cut = (poly, o) => { let p = poly.filter((q, i) => { const w = poly[(i + 1) % poly.length]; return Math.hypot(q[0] - w[0], q[1] - w[1]) > .004; }); if (area(p) < 0) p.reverse(); const n = p.length, T = o.t == null ? TH : o.t, ch = Math.min(o.ch == null ? .032 : o.ch, T * .6), n0 = o.n0 || 0, uv = o.uv || ((x, a) => [x, a]), gd = o.k === GND || o.gd;
      const nr = p.map((q, i) => { const a = p[(i + n - 1) % n], b = p[(i + 1) % n]; let ax = q[1] - a[1], ay = a[0] - q[0], bx = b[1] - q[1], by = q[0] - b[0]; const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by); ax /= la; ay /= la; bx /= lb; by /= lb; const mx = ax + bx, my = ay + by, l = Math.max(.7, mx * mx + my * my); return [mx * 2 / l, my * 2 / l].map(v => clamp(v, -1.6, 1.6)); }), ins = p.map((q, i) => [q[0] - nr[i][0] * ch, q[1] - nr[i][1] * ch]);
      const P = (q, nn, col, k) => { const [s, t] = uv(q[0], q[1]); if (gd) put(q[0], q[1], -99, nn, 0, 0, s, t, col, k); else if (o.v) put(o.v.x0, o.b, q[1], nn, q[0] - o.v.x0, o.v.c, s, t, col, k); else put(q[0], o.b, q[1], nn, 0, 0, s, t, col, k); };
      ear(ins).forEach(i => P(ins[i], n0 + T, o.col, o.k || PAPER)); if (T > .02) for (let i = 0; i < n; i++) { const j = (i + 1) % n, e = o.edge || WH; [[p[i], n0 + T - ch], [p[j], n0 + T - ch], [ins[j], n0 + T], [p[i], n0 + T - ch], [ins[j], n0 + T], [ins[i], n0 + T]].forEach(([q, m]) => P(q, m, e, EDGE)); [[p[i], n0], [p[j], n0], [p[j], n0 + T - ch], [p[i], n0], [p[j], n0 + T - ch], [p[i], n0 + T - ch]].forEach(([q, m]) => P(q, m, e, EDGE)); }
      if (o.back) ear(p).forEach(i => P(p[i], n0, o.back, o.bk || PAPER)); pts.push({k: gd ? 'g' : o.v ? 'v' : 'l', b: o.b || 0, v: o.v, p, n0, tag: o.tag}); };
    return {V, pts, cut, put, tri: (a, col, k) => a.forEach(q => put(...q, col, k))};
  }
  /* 线条都带一点手剪的不匀：长弧接长弧，接头处有很小的角 */
  const wob = (r, amp = .035) => { const k = Array.from({length: 4}, () => [r() * 6.28, 1.1 + r() * 3.4, amp * (.4 + r() * .6)]); return x => k.reduce((s, [p, f, a]) => s + Math.sin(x * f + p) * a, 0); };
  const arc = (x, y, rx, ry, a0, a1, n) => Array.from({length: n + 1}, (_, i) => { const a = mix(a0, a1, i / n); return [x + Math.cos(a) * rx, y + Math.sin(a) * ry]; });
  const ridge = (x0, x1, f, st = .13) => { const n = Math.ceil((x1 - x0) / st), t = Array.from({length: n + 1}, (_, i) => { const x = mix(x0, x1, i / n); return [x, Math.max(.015, f(x))]; }); return [[x0, 0], ...t, [x1, 0]]; };
  const pine = (r, x, y, w, h, n = 4) => { const L = [], R = []; for (let i = 0; i < n; i++) { const y0 = y + h * (.13 + .87 * i / n), y1 = y + h * (.13 + .87 * (i + 1) / n) + (i < n - 1 ? h * .03 : 0), w0 = w / 2 * (1 - i / n * .82), w1 = i === n - 1 ? .02 : w / 2 * (1 - (i + 1) / n * .82) * .5, j = (r() - .5) * .06 * w; for (let q = 0; q <= 4; q++) { const t = q / 4, c = Math.pow(1 - t, 1.55); R.push([x + w1 + (w0 + j - w1) * c, y0 + (y1 - y0) * t - .05 * w * Math.sin(t * 3.14)]); L.push([x - w1 - (w0 - j - w1) * c, y0 + (y1 - y0) * t - .05 * w * Math.sin(t * 3.14)]); } } const tw = w * .07; return [[x - tw, y], [x + tw, y], [x + tw, y + h * .125], ...R, ...L.reverse(), [x - tw, y + h * .125]]; };
  const cloud = (x, y, s) => { const o = [], b = [[-1.5, 0, .55], [-.75, .32, .72], [.25, .5, .85], [1.15, .22, .62], [1.75, 0, .42]]; b.forEach(([cx, cy, r], i) => arc(cx, cy, r, r * .9, i === 0 ? 3.7 : 2.5, i === b.length - 1 ? -.6 : .62, 9).forEach(q => o.push(q))); return o.map(([a, c]) => [x + a * s, y + Math.max(-.22, c) * s]); };

  /* ---------- 这张卡 ---------- C：从封面取的颜色 */
  function card(T, C, part) {
    const S = sheet(), r = rng((T.seed || 7) + 5), {cut} = S, {snow, cream, warm, deep, mid, dusk, sky} = C, tint = (c, k, to = snow) => c.map((v, i) => mix(v, to[i], k)), front = part === 'front', Rr = C.r;
    const strut = (x, b, a, w = .55, col = cream) => { const q = [[x - w / 2, 0], [x + w / 2, 0], [x + w / 2, b], [x - w / 2, b]]; [0, 1, 2, 0, 2, 3].forEach(i => S.put(q[i][0], q[i][1], a, 0, 0, 0, q[i][0], q[i][1], col, PAPER)); S.pts.push({k: 's', b, a, x, w}); };
    const foot = (x0, x1, b, col) => cut([[x0, b], [x1, b], [x1 - .22, b + .42], [x0 + .22, b + .42]], {gd: 1, k: PAPER, col, t: .03, ch: .012, n0: .004, tag: 'foot'});
    const house = (x, w, h, rf, b, col, rc, y0 = 0, nw = 2, n0 = 0) => { cut([[x - w / 2, y0], [x + w / 2, y0], [x + w / 2, y0 + h], [x, y0 + h + rf * .92], [x - w / 2, y0 + h]], {b, col, n0}); const ov = .17, sl = rf / (w / 2), t = .3; /* 屋顶再贴一层 */ cut([[x - w / 2 - ov, y0 + h - ov * sl - .02], [x - w / 2 - ov + .04, y0 + h - ov * sl - .12], [x, y0 + h + rf - t], [x + w / 2 + ov - .04, y0 + h - ov * sl - .12], [x + w / 2 + ov, y0 + h - ov * sl - .02], [x, y0 + h + rf + .05]], {b, col: rc, n0: n0 + TH, ch: .025});
      const rows = Math.max(1, Math.floor(h / .95)); for (let j = 0; j < rows; j++) for (let i = 0; i < nw; i++) { const cw = w / nw, X = x - w / 2 + cw * (i + .5), Y = y0 + (j + .28) * h / rows, ww = Math.min(.2, cw * .28), hh = Math.min(.25, h / rows * .3), lit = r() < .72; cut([[X - ww, Y], [X + ww, Y], [X + ww, Y + hh * 1.2], ...arc(X, Y + hh * 1.2, ww, ww * .8, 0, Math.PI, 7), [X - ww, Y + hh * 1.2]], {b, col: lit ? [1, .70, .30] : tint(deep, .1), n0: n0 + TH - .012, t: .016, k: lit ? WIN : PAPER, uv: (a, c) => [(a - X) / ww, (c - Y) / hh]}); } };
    /* 天页：正中从折线起切掉一道门，开口就是 4×6 */
    const page = [[-PW / 2, 0], [-DW / 2, 0], [-DW / 2, DH], [DW / 2, DH], [DW / 2, 0], [PW / 2, 0], [PW / 2, PL - Rr], ...arc(PW / 2 - Rr, PL - Rr, Rr, Rr, 0, Math.PI / 2, 8), ...arc(-PW / 2 + Rr, PL - Rr, Rr, Rr, Math.PI / 2, Math.PI, 8)];
    cut(page, {b: 0, col: sky, k: SKY, n0: -TH});
    /* 门的两扇：竖边在门框上，往里转；封面左半和右半印在上面 */
    for (const s of [-1, 1]) { const x0 = s * DW / 2, w = DW / 2 - .015, p = [[x0, .03], [x0 - s * w, .03], [x0 - s * w, DH - .03], [x0, DH - .03]]; cut(p, {b: 0, v: {x0, c: -VD}, col: snow, k: PRINT, n0: -TH, uv: (x, a) => [x / DW + .5, a / DH], back: cream, tag: 'door'}); /* 门上的小把手 */ }
    /* 门框再贴一圈细边 */ cut([[-DW / 2 - .26, 0], [-DW / 2, 0], [-DW / 2, DH], [DW / 2, DH], [DW / 2, 0], [DW / 2 + .26, 0], [DW / 2 + .26, DH + .26], [-DW / 2 - .26, DH + .26]], {b: 0, col: tint(warm, .08), n0: 0});
    /* 远山：一整片，正中剪出拱门，把门框在里面 */
    { const b = 1.5, w = wob(r, .06), pk = [[-4.6, 7.2, 2.6], [-2.9, 9.6, 3.1], [-.5, 11.2, 3.6], [2.1, 9.2, 3.0], [4.3, 11.6, 3.3]], f = x => Math.max(...pk.map(([c, h, k]) => h - Math.pow(Math.abs(x - c), 1.12) * k * .62)) + w(x) * 1.2, ho = DW / 2 + .55, top = ridge(-5, 5, f, .16), hole = [[ho, 0], ...arc(0, DH - .35, ho, 1.55, 0, Math.PI, 22), [-ho, 0]]; cut([...top, ...hole], {b, col: mid}); strut(-3.9, b, 5); strut(3.9, b, 5); foot(-4.9, -ho, b, mid); foot(ho, 4.9, b, mid);
      /* 雪顶：再贴一层，下边是手剪的波浪 */ for (const [c, h, k] of [pk[2], pk[4], pk[1]]) { const sl = k * .62, d = 1.75 * (h / 11), L = []; const q = x => h - Math.pow(Math.abs(x - c), 1.12) * sl + w(x) * 1.2; let x0 = c, x1 = c; while (q(x0) > h - d && x0 > -4.99) x0 -= .05; while (q(x1) > h - d && x1 < 4.99) x1 += .05; const tp = []; for (let x = x0; x <= x1; x += .1) tp.push([x, q(x) + .015]); tp.push([x1, q(x1)]); const nz = 5; for (let i = 0; i <= nz * 4; i++) { const x = mix(x1, x0, i / nz / 4); L.push([x, Math.min(q(x) - .03, h - d + .1 + Math.abs(Math.sin(i / 4 * Math.PI)) * .52)]); } cut([...tp, ...L.slice(1, -1)], {b, col: snow, n0: TH, ch: .025}); } }
    /* 近山两片：坡往路边落 */
    const slope = (sd, b, h, g, col, seed, o = {}) => { const w = wob(rng(seed), o.w || .08), f = x => { const t = clamp((sd * x - g) / (5 - g), 0, 1); return h * Math.pow(t, o.p || .7) * (1 - .16 * Math.sin(t * 5 + seed)) + w(x) * Math.min(1, t * 4); }, p = sd < 0 ? ridge(-5, -g, f) : ridge(g, 5, f); cut(p, {b, col, n0: o.n0 || 0}); return f; };
    { const b = 3, a = slope(-1, b, 7.2, 2.5, dusk, 11), c = slope(1, b, 6.2, 2.6, dusk, 23); strut(-4.2, b, 4.6); strut(4.2, b, 4); foot(-4.9, -2.6, b, dusk); foot(2.7, 4.9, b, dusk); [[-4.3, 2.0, .9], [-3.6, 2.3, 1], [-3.0, 1.5, .8], [3.2, 1.6, .8], [3.9, 2.2, 1], [4.55, 1.7, .8]].forEach(([x, h, w]) => { const y = Math.max(0, (x < 0 ? a : c)(x) - .5); cut(pine(r, x, y, w, h), {b, col: tint(deep, .12), n0: TH}); }); }
    if (!front) return S;
    /* 小镇：一排房子，屋顶有雪 */
    { const b = 4.9; [[-4.12, 1.35, 2.5, 1.0, cream, warm, 2], [-2.95, 1.15, 1.6, .85, tint(warm, .25), snow, 2], [3.05, 1.25, 1.75, .9, cream, snow, 2], [4.14, 1.3, 3.0, 1.05, tint(warm, .1), snow, 2]].forEach(([x, w, h, f, c, rc, n]) => { house(x, w, h, f, b, c, rc, 0, n); foot(x - w / 2, x + w / 2, b, c); }); strut(-4.25, b, 2.2); strut(4.3, b, 2.6); strut(3.05, b, 1.5); strut(-2.95, b, 1.4);
      /* 尖塔 */ house(-3.62, .62, 4.0, 1.7, b, tint(cream, .3), warm, 0, 1, -.1); }
    /* 树林：左右各三棵，加两棵 V 形折的，两片朝人张开 */
    { const b = 6.8; [[-4.5, 4.6, 1.9], [-3.35, 3.3, 1.5], [3.5, 3.6, 1.55], [4.55, 5.0, 1.9]].forEach(([x, h, w], i) => { cut(pine(r, clamp(x, -4.95 + w / 2, 4.95 - w / 2), 0, w, h, 5), {b, col: tint(deep, (i % 2) * .10), n0: i % 2 ? .09 : 0}); foot(x - .4, x + .4, b, deep); strut(clamp(x, -4.3, 4.3), b, h * .5, .3); });
      for (const [x0, h, w] of [[-2.35, 2.5, 1.35], [2.5, 2.8, 1.45]]) for (const s of [-1, 1]) { const p = pine(rng(77), x0, 0, w, h, 4).map(q => [s * Math.max(0, s * (q[0] - x0)) + x0, q[1]]); cut(p, {b, v: {x0, c: .6}, col: tint(deep, .2), n0: 0, tag: 'tree'}); vtab(x0, b, s, .6, .5); } }
    function vtab(x0, b, s, c, l) { /* V 形折贴在底页上的小三角 */ const v = Math.atan(1 / c), A = [x0, b, 0, 0, 0, 0], B1 = [x0, b + l, 0, 0, 0, 0], C1 = [x0, b, l * Math.cos(v), 0, s * l * Math.sin(v), c]; [A, B1, C1].forEach(q => S.put(...q, 0, 0, deep, PAPER)); S.pts.push({k: 'tab', x0, b, s, c, l}); }
    /* 雪坡和前景 */
    { const b = 8.7, w = {w: .05}; slope(-1, b, 2.5, 1.75, tint(snow, 0), 41, w); slope(1, b, 2.1, 1.9, tint(snow, 0), 57, w); foot(-4.9, -2, b, snow); foot(2.1, 4.9, b, snow); strut(-4.2, b, 1.4); strut(4.2, b, 1.2); house(-3.6, 1.5, 1.35, .95, b, warm, snow, 1.1, 2, -.09); }
    { const b = 10.9; for (const s of [-1, 1]) { slope(s, b, s < 0 ? 1.55 : 1.9, 1.55, cream, 71 + s, {w: .04}); foot(s < 0 ? -4.9 : 1.8, s < 0 ? -1.8 : 4.9, b, cream); strut(s * 4.3, b, .9); [[s * 3.1, 3.2, 1.35], [s * 4.25, 3.9, 1.4]].forEach(([x, h, wd], i) => cut(pine(r, x, 0, wd, h, 5), {b, col: tint(i ? warm : deep, .05), n0: -.09 * (i + 1)})); } }
    /* 云和雪：从撑条头上用线吊着 */
    [[-3.1, 10.7, 3.2, .8], [2.9, 9.4, 4.4, .74], [.4, 12.0, 1.9, .55], [-1.5, 8.2, 5.8, .5]].forEach(([x, a, b, s]) => { const top = PL - b - .05; cut(cloud(x, a, s), {b, col: snow}); strut(x, b, top, 1.9 * s); for (const d of [-.8, .9]) line(x + d * s, b, a + .5 * s, top); });
    function line(x, b, a0, a1, n = .03) { const w = .012, q = [[x - w, a0], [x + w, a0], [x + w, a1], [x - w, a1]]; [0, 1, 2, 0, 2, 3].forEach(i => S.put(q[i][0], b, q[i][1], n, 0, 0, 0, 0, [.62, .56, .48], LINE)); S.pts.push({k: 'l', b, p: q}); }
    for (let i = 0; i < 26; i++) { const b = 2.2 + r() * 8, x = (r() - .5) * 9, hi = PL - b - .1, a = hi - 1 - r() * Math.max(.5, hi - 4.2), R = .07 + r() * .06; if (Math.abs(x) < 1.1 && a < 6) continue; cut(arc(x, a, R, R, 0, 6.05, 9), {b, col: snow, t: .03, ch: .01}); line(x, b, a + R, hi, .01); }
    /* 地页：封面的背面。外面那一面就是票 */
    const gp = [[-PW / 2, 0], [PW / 2, 0], [PW / 2, PL - Rr], ...arc(PW / 2 - Rr, PL - Rr, Rr, Rr, 0, Math.PI / 2, 8), ...arc(-PW / 2 + Rr, PL - Rr, Rr, Rr, Math.PI / 2, Math.PI, 8)]; cut(gp, {k: GND, col: snow, n0: -TH, back: [1, 1, 1], bk: FACE, tag: 'page'});
    return S;
  }
  const groundOnly = (C) => { const S = sheet(); S.cut([[-9, 0], [9, 0], [9, PL], [-9, PL]], {k: GND, col: C.snow, n0: -TH}); return S; };

  /* 从封面取颜色：最深的、最暖的、最多的一块。染成卡纸的颜色，明暗按层排，封面换成什么都排得开 */
  function dye(im, Rr) {
    const c = h('canvas', {width: 24, height: 36}), x = c.getContext('2d'); x.fillStyle = '#8a7350'; x.fillRect(0, 0, 24, 36); if (im) x.drawImage(im, 0, 0, 24, 36); const d = x.getImageData(0, 0, 24, 36).data, B = Array.from({length: 12}, () => [0, 0, 0, 0]);
    for (let i = 0; i < d.length; i += 4) { const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255, M = Math.max(r, g, b), m = Math.min(r, g, b), s = M - m; if (s < .07) continue; const q = M === r ? ((g - b) / s + 6) % 6 : M === g ? (b - r) / s + 2 : (r - g) / s + 4, k = B[Math.floor(q * 2) % 12], w = s * s; k[0] += r * w; k[1] += g * w; k[2] += b * w; k[3] += w; }
    const o = B.map((k, i) => ({i, w: k[3], c: k.slice(0, 3).map(v => v / (k[3] || 1))})).filter(k => k.w > .02), hot = i => Math.min(Math.abs(i - 1), 12 - Math.abs(i - 1)), W = o.filter(k => hot(k.i) <= 2.5).sort((a, b) => b.w - a.w)[0], K = o.filter(k => hot(k.i) > 2.5).sort((a, b) => b.w - a.w)[0];
    const lum = c => c[0] * .3 + c[1] * .59 + c[2] * .11, set = (c, l, sat) => { const L = lum(c) || 1, M = Math.max(...c.map(v => Math.abs(v - L))) || 1, k = Math.min(1, sat * l / M); return c.map(v => clamp(l + (v - L) * k * (l / L > 2 ? 1 : 1), .01, .97)); };
    const w = W ? W.c : [.72, .28, .17], k = K ? K.c : [.16, .30, .42];
    return {snow: [.93, .885, .79], cream: [.86, .775, .62], warm: set(w, .33, .95), deep: set(k, .155, .62), mid: set(k, .30, .42), dusk: set(k, .225, .52), sky: set(k, .115, .60), r: Rr};
  }

  /* ---------- 着色 ---------- */
  const VS = `attribute vec4 aP,aV,aC;uniform float uQ,uSh,uHz;uniform vec3 uE;uniform vec2 uPP,uPt;uniform mat4 uS;uniform vec4 uM;varying vec3 vW,vC;varying vec4 vU;varying float vK;
void main(){vC=aC.rgb;vK=aC.w;vU=vec4(aV.zw,aP.yz);float s=sin(uQ),c=cos(uQ);vec3 w;
if(aC.w>19.5){vU=vec4(aV.zw,0.,0.);vW=vec3(0.);gl_Position=uSh>.5?vec4(9.,9.,9.,1.):vec4(aP.xy,-.999,1.);return;}
if(aP.z<-50.)w=vec3(aP.x,aP.y*c+aP.w*s,aP.y*s-aP.w*c);else{float p=asin(clamp(abs(aV.y)*tan(uQ*.5),0.,1.)),d=sign(aV.y),t=aP.w;w=vec3(aP.x+aV.x*cos(p),aP.y*c+aP.z,aP.y*s+d*abs(aV.x)*sin(p));if(abs(aV.y)>0.)w+=t*vec3(-sign(aV.x)*d*sin(p),0.,cos(p));else w.z+=t;}
vW=w;if(uSh>.5){gl_Position=uS*vec4(w,1.);return;}
vec3 v=w-uE;v=vec3(v.x,v.y*uPt.x-v.z*uPt.y,v.y*uPt.y+v.z*uPt.x);gl_Position=vec4(v.x*uPP.x*2.,v.y*uPP.y*2.-uHz*v.z,-v.z*1.0012-.2,-v.z);}`;
  const FS = `#extension GL_OES_standard_derivatives:enable
precision highp float;varying vec3 vW,vC;varying vec4 vU;varying float vK;uniform sampler2D tC,tS,tF,tG;uniform vec3 uE,uLt,uBg,uSky,uBs;uniform float uSh,uLit,uGl,uOp,uDs,uIn,uA;uniform vec4 uFe;uniform mat4 uS;uniform vec3 uFull;
float dc(vec4 c){return dot(c,vec4(1.,1./255.,1./65025.,1./16581375.));}
float rnd(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
/* 影子：先找挡光的有多远，越远散得越开 */
float shd(vec3 N,float nl){vec3 q=(uS*vec4(vW+N*.05,1.)).xyz*.5+.5;if(q.x<.01||q.x>.99||q.y<.01||q.y>.99)return 1.;float b=.0012+.002*(1.-nl),a=rnd(gl_FragCoord.xy)*6.283,s=0.,z=0.,n=0.;for(int i=0;i<6;i++){float f=float(i),r=sqrt((f+.5)/6.)*.022,g=a+f*2.39996;float d=dc(texture2D(tS,q.xy+r*vec2(cos(g),sin(g))));if(d<q.z-b){z+=d;n+=1.;}}if(n<.5)return 1.;float w=clamp((q.z-z/n)*.32,.0010,.016);for(int i=0;i<16;i++){float f=float(i),r=sqrt((f+.5)/16.)*w,g=a+f*2.39996;s+=step(q.z-b-w*.12,dc(texture2D(tS,q.xy+r*vec2(cos(g),sin(g)))));}return s/16.;}
float ln(float x,float w){float q=fwidth(x);return 1.-smoothstep(w,w+q*1.4,abs(x));}
vec3 desk(vec3 w,vec3 e){/* 门里的地：就是掷骰那一屏那块地，按最后那个镜头投过去 */float z=max(e.z-w.z,.02)*7.;vec2 a=vec2(w.x*7./max(z,.1),9.6/max(z*uDs,.1)),q=vec2(.5+a.x*.6185,(5.4+603.*min(a.y,.984))/600.);vec4 t=texture2D(tC,vec2(q.x,1.-q.y));float in1=step(0.,q.x)*step(q.x,1.);vec3 d=mix(uBg,t.rgb,t.a*in1);vec3 fb=texture2D(tF,w.xz*.7).rgb;vec3 bs=uBs*(1.+(fb.r-.5)*.6+(fb.g-.5)*.5);d=mix(bs,d,smoothstep(8.6,10.6,z*uDs));return mix(d,uBg,smoothstep(120.,240.,z));}
void main(){if(uSh>.5){float z=gl_FragCoord.z;vec4 e=fract(z*vec4(1.,255.,65025.,16581375.));gl_FragColor=e-e.yzww*vec4(1./255.,1./255.,1./255.,0.);return;}
if(vK>19.5){gl_FragColor=vec4(uFull,1.);if(vK>20.5)gl_FragColor=vec4(vec3(0.),vU.x*vU.x*.5);return;}
vec2 u=vU.xy;
if(vK>13.5&&vK<14.5){vec4 t=texture2D(tC,vec2(u.x,1.-u.y));gl_FragColor=vec4(t.rgb,1.)*t.a*uA;return;}
if(vK>12.5&&vK<13.5){gl_FragColor=vec4(desk(vW,uFe.xyz),1.);return;}
vec3 dx=dFdx(vW),dy=dFdy(vW),N=normalize(cross(dx,dy)),V=normalize(uE-vW);if(dot(N,V)<0.)N=-N;float px=max(length(dx),length(dy));
vec3 fb=texture2D(tF,u*.17).rgb,f2=texture2D(tF,u*.53+.3).rgb,f3=texture2D(tF,u*1.45+.7).rgb;vec3 c=vC;float em=0.,al=1.,tr=.35;
if(vK>14.5&&vK<15.5){vec4 t=texture2D(tC,vec2(u.x,1.-u.y));if(t.a<.01)discard;c=t.rgb/max(t.a,.01);al=t.a;}
else if(vK>15.5){if(abs(vW.x)<2.&&vW.y>0.&&vW.y<6.)discard;c=vec3(.062,.058,.055);}
else if(vK>8.5&&vK<9.5){/* 门里那点光：地上一条，往里暗下去 */float d=length((vW.xy-vec2(0.,1.6))*vec2(1.1,.62));gl_FragColor=vec4(mix(vec3(.052,.040,.032),vec3(.98,.60,.24),exp(-d*d*.42)*uGl),1.);return;}
else if(vK<.5){}
else if(vK<1.5){vec4 t=texture2D(tC,vec2(u.x/10.+.5,1.-u.y/15.));c=t.rgb/max(t.a,.02);al=mix(t.a,1.,uLit);tr=0.;}
else if(vK<2.5){vec2 g=abs(vec2(u.x,rnd(vec2(1.,1.))*0.+u.y-.9));float bar=max(ln(u.x,.06),ln(u.y-.95,.09));c=mix(vec3(1.,.72,.32),vec3(.30,.17,.09),bar);em=(1.-bar)*(.95-.35*length(vec2(u.x,u.y-.7)*.6));}
else if(vK<3.5){float e=abs(u.x-.30*sin(u.y*.62)*smoothstep(0.,3.,u.y));float pw=.62+.05*sin(u.y*2.1);c=mix(c,c*vec3(.80,.70,.56),1.-smoothstep(pw,pw+.03+px,e));c=mix(c,vec3(.98,.95,.88),ln(e-pw-.03,.022)*.7);float cr=u.y;c=mix(c,vec3(1.,.98,.93),exp(-cr*cr*180.)*.85);c*=1.-.35*exp(-pow((cr-.10)*13.,2.));}
else if(vK<4.5){float h=u.y/15.;c=mix(c*1.9+vec3(.10,.05,.01),c*.95,smoothstep(.25,.95,h+(fb.r-.5)*.22));vec2 m=u-vec2(2.55,12.2);float l=length(m);c=mix(c,vec3(.95,.86,.66),1.-smoothstep(.86,.86+px,l));c=mix(c,vec3(1.,.96,.86),ln(l-.88,.025));vec2 g=u*1.15,id=floor(g);float s=rnd(id);vec2 o=fract(g)-.5-vec2(rnd(id+3.)-.5,rnd(id+7.)-.5)*.6;if(s>.60&&l>1.2&&u.y>6.6)c=mix(c,vec3(.95,.88,.72),1.-smoothstep(.028,.028+px*1.2,length(o)));}
else if(vK<5.5){vec4 t=texture2D(tG,vec2(u.x,1.-u.y));float b=min(min(u.x,1.-u.x)*4.,min(u.y,1.-u.y)*6.);c=mix(vec3(.96,.93,.86),t.rgb,smoothstep(.085,.09+px*.5,b));tr=.5;em=.0;}
else if(vK<6.5){c*=.97+.06*f3.g;tr=.8;}
else if(vK<7.5){tr=0.;}
/* 纸：纤维、压纹、偶尔一根长毛 */
float g1=(fb.r-.5),g2=(f2.g-.5),g3=(f3.b-.5);if(vK<14.5||vK>15.5)c*=1.+uLit*(g1*.20+g2*.26+g3*.20*smoothstep(16.,3.,length(uE-vW)));
vec3 Nb=normalize(N+vec3(f2.b-.5,f2.r-.5,0.)*.20);float nl=max(dot(Nb,uLt),0.),sh=shd(N,max(dot(N,uLt),0.));
/* 灯在左上。门里的光从后面出来，照地、照每一层的边 */
vec3 D=vec3(0.,2.2,-.9)-vW;float dl=length(D);D/=dl;float gl=uGl*exp(-dl*.17)*1.6/(1.+dl*dl*.02);vec3 dg=vec3(1.,.60,.26)*gl*(max(dot(Nb,D),0.)*1.25+tr*.30*max(-dot(N,D),0.));
float dp=clamp(vW.z/11.,0.,1.),ins=mix(mix(.46,1.,dp),1.,1.-uIn);if(vK>14.5)ins=1.;
float ao=1.;if(vK<.5||vK>5.5&&vK<6.5)ao=mix(.55,1.,smoothstep(-.1,1.5,vU.w<-50.?1.5:vU.w));
vec3 L=vec3(.25,.235,.27)*(.72+.28*N.y)*ao*ins+vec3(1.32,1.10,.80)*nl*sh*ins+dg;
vec3 hv=normalize(uLt+V);vec3 o=c*L*1.08+vec3(1.,.92,.75)*pow(max(dot(Nb,hv),0.),22.)*.05*sh+vec3(1.,.66,.28)*em*.95;
o=o/(1.+max(max(o.r,o.g),o.b)*.14);if(vK>15.5)o=mix(uBg*0.+vec3(.0),o,uLit);
o=mix(c,o,uLit);if(vK>15.5)al=uLit;gl_FragColor=vec4(o*al,al)*uA;}`;

  const load = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
  const fibre = () => { const c = h('canvas', {width: 512, height: 512}), x = c.getContext('2d'), r = rng(41), N = 512, d = x.createImageData(N, N), lay = (n, a) => { const g = Array.from({length: n * n}, () => r()), at = (p, w) => g[(w % n) * n + p % n]; return (i, j) => { const u = i / N * n, v = j / N * n, a0 = Math.floor(u), b0 = Math.floor(v), s = u - a0, t = v - b0, S = s * s * (3 - 2 * s), q = t * t * (3 - 2 * t); return a * mix(mix(at(a0, b0), at(a0 + 1, b0), S), mix(at(a0, b0 + 1), at(a0 + 1, b0 + 1), S), q); }; }, A = [lay(8, .5), lay(32, .3), lay(128, .2)], B = [lay(16, .3), lay(64, .35), lay(170, .35)]; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = (j * N + i) * 4; d.data[k] = A.reduce((s, f) => s + f(i, j), 0) * 255; d.data[k + 1] = 116 + r() * 24; d.data[k + 2] = B.reduce((s, f) => s + f(i, j), 0) * 255; d.data[k + 3] = 255; } x.putImageData(d, 0, 0); for (let i = 0; i < 1500; i++) { const a = r() * 6.28, l = 5 + r() * 26, px = r() * N, py = r() * N; x.strokeStyle = `rgba(128,${r() < .5 ? 40 : 230},128,${.12 + r() * .25})`; x.lineWidth = .6 + r() * .6; for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { if (px + ox < -40 || px + ox > N + 40 || py + oy < -40 || py + oy > N + 40) continue; x.beginPath(); x.moveTo(px + ox, py + oy); x.quadraticCurveTo(px + ox + Math.cos(a) * l * .5 + 3, py + oy + Math.sin(a) * l * .5, px + ox + Math.cos(a + .3) * l, py + oy + Math.sin(a + .3) * l); x.stroke(); } } return c; };

  /* 一块画布的家当。两半段各开一份也行：谁也不认得谁 */
  function stage(cv) {
    const gl = cv.getContext('webgl', {alpha: true, premultipliedAlpha: true, antialias: true, depth: true}); gl.getExtension('OES_standard_derivatives'); const an = gl.getExtension('EXT_texture_filter_anisotropic');
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(x)); return x; }, pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); ['aP', 'aV', 'aC'].forEach((n, i) => gl.bindAttribLocation(pr, i, n)); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(pr)); gl.useProgram(pr);
    const L = {}; for (let i = 0, n = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS); i < n; i++) { const q = gl.getActiveUniform(pr, i).name; L[q] = gl.getUniformLocation(pr, q); } ['tC', 'tS', 'tF', 'tG'].forEach((n, i) => gl.uniform1i(L[n], i));
    const mesh = (d, dyn) => { const a = d instanceof Float32Array ? d : new Float32Array(d), b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, a, dyn ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW); return {b, n: a.length / 12}; };
    const tex = (im, pot, rep) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !rep); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); const k = rep ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, k); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, k); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, pot ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); if (pot) { gl.generateMipmap(gl.TEXTURE_2D); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 4); } return t; }, bind = (u, t) => { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, t); };
    const SZ = 2048, st = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, st); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SZ, SZ, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(k => gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST)); [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(k => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE)); const fbo = gl.createFramebuffer(), rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, SZ, SZ); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, st, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const fib = tex(fibre(), 1, 1), LT = (v => { const l = Math.hypot(...v); return v.map(x => x / l); })([-.50, .70, .56]), z3 = LT, x3 = (v => { const l = Math.hypot(...v); return v.map(a => a / l); })([z3[2], 0, -z3[0]]), y3 = [z3[1] * x3[2] - z3[2] * x3[1], z3[2] * x3[0] - z3[0] * x3[2], z3[0] * x3[1] - z3[1] * x3[0]], dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], c0 = [0, 5.5, 6], hw = 13.5, dp = 34, SM = [x3[0] / hw, y3[0] / hw, -z3[0] / dp * 2, 0, x3[1] / hw, y3[1] / hw, -z3[1] / dp * 2, 0, x3[2] / hw, y3[2] / hw, -z3[2] / dp * 2, 0, -dt(x3, c0) / hw, -dt(y3, c0) / hw, dt(z3, c0) / dp * 2, 1];
    const draw = m => { gl.bindBuffer(gl.ARRAY_BUFFER, m.b); for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, i * 16); } gl.drawArrays(gl.TRIANGLES, 0, m.n); }, f1 = (n, v) => gl.uniform1f(L[n], v), f3 = (n, v) => gl.uniform3f(L[n], v[0], v[1], v[2]);
    return {gl, L, mesh, tex, bind, draw, f1, f3,
      /* c：镜头 {x,y,z,pt 俯仰,hz 地平线在屏幕哪一行}；q：卡开了多少 */
      begin(c, q, W, H, F, o) { gl.enable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(true); f1('uQ', q); gl.uniformMatrix4fv(L.uS, false, SM); f3('uLt', LT); f3('uE', [c.x, c.y, c.z]); gl.uniform2f(L.uPP, F / W, F / H); gl.uniform2f(L.uPt, Math.cos(-c.pt * D2R), Math.sin(-c.pt * D2R)); f1('uHz', 1 - 2 * c.hz / H); f1('uLit', o.lit); f1('uGl', o.gl); f1('uIn', o.in == null ? 1 : o.in); f1('uA', 1); f3('uFull', FULL.map(v => v / 255)); bind(2, fib); },
      shadow(ms) { bind(1, null); f1('uSh', 1); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, SZ, SZ); gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND); ms.forEach(draw); gl.enable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null); f1('uSh', 0); },
      clear() { bind(1, st); gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); }, free() { const x = gl.getExtension('WEBGL_lose_context'); x && x.loseContext(); }};
  }
  const quad = (p, uv, col, k) => [0, 1, 2, 0, 2, 3].flatMap(i => [p[i][0], 0, p[i][1], p[i][2], 0, 0, uv[i][0], uv[i][1], ...col, k]), UV = [[0, 0], [1, 0], [1, 1], [0, 1]];
  /* 擦过镜头的那层纸：e 是边在屏幕哪里，-1 左 1 右；sd=1 从右边进来盖住，sd=-1 往左边让开 */
  const wipe = (e, sd) => { const o = [], n = 24, bow = y => e + .16 * Math.sin(y * 1.5 + .5) + .05 * Math.sin(y * 4.1), far = sd > 0 ? 3 : -3; for (let i = 0; i < n; i++) { const y0 = i / n * 2 - 1, y1 = (i + 1) / n * 2 - 1, a = bow(y0), b = bow(y1), q = (p, uv, k) => [0, 1, 2, 0, 2, 3].forEach(j => o.push(p[j][0], p[j][1], 0, 0, 0, 0, uv[j], 0, 0, 0, 0, k)); q([[a - sd * .22, y0], [a, y0], [b, y1], [b - sd * .22, y1]], [0, 1, 1, 0], 21); q([[a, y0], [far, y0], [far, y1], [b, y1]], [0, 0, 0, 0], 20); } return o; };
  const track = K => t => { let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], p = K[i - 1] || a, n = K[i + 2] || b, h1 = b[0] - a[0], u = clamp((t - a[0]) / h1, 0, 1), u2 = u * u, u3 = u2 * u; return a.slice(1).map((v, j) => { const k = j + 1, m0 = i ? (b[k] - p[k]) / (b[0] - p[0]) * h1 : 0, m1 = K[i + 2] ? (n[k] - v) / (n[0] - a[0]) * h1 : 0; return (2 * u3 - 3 * u2 + 1) * v + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * b[k] + (u3 - u2) * m1; }); };

  /* ---------- 前半段：票夹页 ---------- */
  const T1 = 2880, T2 = 3010, T3 = 3410, T4 = 3560;   // 纸开始盖、盖满、开始让、让完
  function front(q) {
    const {S, W, H, F, tk, C, T} = q, sc = tk.w / PW, d0 = F / sc, hy = tk.y + tk.h, body = S.mesh(card(T, C, 'front').V), room = S.mesh(quad([[-7, -1, -4], [7, -1, -4], [7, 9, -4], [-7, 9, -4]], UV, [0, 0, 0], 9)), pg = S.mesh(quad([[-40, -40, -.09], [40, -40, -.09], [40, 40, -.09], [-40, 40, -.09]], [[-40, -40], [40, -40], [40, 40], [-40, 40]], [0, 0, 0], 16)), dyn = S.mesh(new Float32Array(12 * 400), 1), wx = x => (x - W / 2) / sc, wy = y => (hy - y) / sc;
    const Y0 = 170, cam = track([[0, 0, (hy - Y0) / sc, d0, 0, Y0], [560, 0, (hy - Y0) / sc, d0 + .2, 0, Y0], [1300, 0, 14.6, 20.5, -4, 190], [2150, .1, 7.6, 17.2, -6, 330], [2720, .1, 3.1, 11.9, -3, 420], [3010, .0, 2.4, 9.2, 0, 440]]);
    const ang = t => (t < 560 ? 21 * E.out3(clamp(t / 420, 0, 1)) : mix(21, 90, E.io(clamp((t - 560) / 1650, 0, 1)) * .5 + .5 * sm(560, 2150, t))) * D2R;
    return {ang, draw(t) { const [x, y, z, pt, hz] = cam(t), a = ang(t), lit = sm(0, 260, t), gl = S.gl, out = sm(120, 1500, t);
      S.begin({x, y, z, pt, hz}, a, W, H, F, {lit, gl: sm(200, 1500, t) * 1.0, in: sm(300, 1500, t)});
      /* 标题、按钮、旁边两张卡：被倒下来的封面推开。都是原来那几样，从票夹页上揭下来的 */
      const o = [], bit = (r, dx, dy, dz, rz, tp) => { const X = r[0] + r[2] / 2, Y = r[1] + r[3] / 2, c = Math.cos(rz), s = Math.sin(rz), p = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([i, j]) => { const u = i * r[2] / 2, v = j * r[3] / 2; return [wx(X + u * c - v * s) + dx, wy(Y + u * s + v * c) + dy, .02 + dz + tp * -j]; }); o.push(...quad(p, [[0, 1], [1, 1], [1, 0], [0, 0]].map(([i, j]) => [(r[0] + r[2] * i) / W, 1 - (r[1] + r[3] * j) / H]), [1, 1, 1], 15)); };
      bit(q.parts.L, -2.6 * out, -.3 * out, 1.4 * out, .16 * out, 0); bit(q.parts.R, 2.6 * out, -.3 * out, 1.4 * out, -.16 * out, 0); bit(q.parts.t, -.5 * out, 2.2 * out, 1.0 * out, .10 * out, .5 * out); bit(q.parts.b, .2 * out, -3.2 * sm(300, 1500, t), .8 * out, -.05 * out, -.5 * out); gl.bindBuffer(gl.ARRAY_BUFFER, dyn.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(o)); dyn.n = o.length / 12;
      if (lit > 0) S.shadow([body, dyn]); S.clear(); S.bind(0, q.X.page); S.f3('uBg', q.bg); S.draw(pg); if (a > .02) S.draw(room); S.draw(dyn); S.bind(0, q.X.face); S.bind(3, q.X.cover); S.draw(body);
      if (t > T1) { gl.disable(gl.DEPTH_TEST); gl.bindBuffer(gl.ARRAY_BUFFER, dyn.b); const v = wipe(mix(1.35, -1.35, sm(T1, T2, t)), 1); gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(v)); dyn.n = v.length / 12; S.draw(dyn); } }};
  }
  /* ---------- 后半段：游戏页 ---------- 门、门前一点地、门里真的那块地、阿蓬和骰子 */
  function back(q) {
    const {S, W, H, F, C, T} = q, HZ = 200 + (H - 350) * .1, YY = v => 200 + (H - 350) * v, D0 = 9.6 * F / (YY(.93) - HZ), D1 = 9.6 * F / (YY(.4) - HZ), D2 = D1 - 5, body = S.mesh(card(T, C, 'back').V), gnd = S.mesh(groundOnly(C).V), dyn = S.mesh(new Float32Array(12 * 400), 1), end = [0, 9.6 / KD, -2.0], fl = S.mesh(quad([[-60, 0, 0], [60, 0, 0], [60, 0, -45], [-60, 0, -45]], UV, [0, 0, 0], 13));
    /* 从最后那个镜头看过去，大小位置和真的那一屏一样 */
    const sp = (X0, Y0, X1, Y1, zd, uv) => { const x = v => (v - W / 2) * zd / F / KD, y = v => (9.6 - (v - HZ) * zd / F) / KD, z = end[2] - zd / KD; return quad([[x(X0), y(Y1), z], [x(X1), y(Y1), z], [x(X1), y(Y0), z], [x(X0), y(Y0), z]], [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]], [1, 1, 1], 14); };
    const px = W * .4, fy = YY(.4), k2 = F / D2 / 17.7, y2 = HZ + 7.42 * F / D2, k1 = F / D0 / 42.7, y1 = HZ + 7.97 * F / D0, pet = S.mesh(sp(px - 128.7, fy - 252.6, px + 128.7, fy + 20.4, D1 * .87, [0, 0, 1, 1])), die = S.mesh([...sp(W * .75 - 52.5 * k2, y2 - 50.8 * k2, W * .75 + 57.5 * k2, y2 + 59.2 * k2, D2 * .92, [400 / 640, 1 - 220 / 384, 620 / 640, 1]), ...sp(W / 2 - 90 * k1, y1 - 89.8 * k1, W / 2 + 95 * k1, y1 + 102.2 * k1, D0 * .85, [0, 0, 370 / 640, 1])]);
    const cam = track([[T2, 0, 2.6, 9.4, 0, 450], [3900, 0, 2.15, 7.0, 0, 440], [TL - 150, 0, end[1] + .05, -.9, 0, HZ + 16], [TL, ...end, 0, HZ]]);
    return {draw(t) { const [x, y, z, pt, hz] = cam(Math.min(t, TL)), gl = S.gl; S.begin({x, y, z, pt, hz}, Math.PI / 2, W, H, F, {lit: 1, gl: .55 * sm(-1, 3, z), in: 1}); if (z > 0) S.shadow([body, gnd]); S.clear(); S.f3('uBg', q.bg2); S.f3('uBs', q.bs); gl.uniform4f(S.L.uFe, ...end, 0); S.f1('uDs', 14.12 / D0); gl.clearColor(q.bg2[0], q.bg2[1], q.bg2[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      S.bind(0, q.X.desk); S.draw(fl); S.bind(0, q.X.face); S.bind(3, q.X.cover); if (z > -1.9) { S.draw(gnd); S.draw(body); } gl.depthMask(false); S.bind(0, q.X.pet); S.draw(pet); S.bind(0, q.X.dice); S.draw(die); gl.depthMask(true);
      if (t < T4) { gl.disable(gl.DEPTH_TEST); gl.bindBuffer(gl.ARRAY_BUFFER, dyn.b); const v = wipe(mix(1.35, -1.35, sm(T3, T4, t)), -1); gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(v)); dyn.n = v.length / 12; S.draw(dyn); } }};
  }

  /* ---------- 票夹页拆成几小块 ---------- */
  function peel(c, w, W, H, dpr) { const cv = h('canvas', {width: Math.round(W * dpr), height: Math.round(H * dpr)}), x = cv.getContext('2d'), k = c.hand.ticket, gc = w.el.querySelector('.wlt-gl'), tt = w.el.querySelector('.wlt-t'), go = w.go, g = getComputedStyle(go), s = getComputedStyle(tt); w.around(0); if (w.deck) w.deck.draw(); x.drawImage(gc, 0, 0, cv.width, cv.height); x.clearRect(k.x * dpr, k.y * dpr, k.w * dpr, k.h * dpr); x.scale(dpr, dpr); x.textBaseline = 'middle';
    const box = e => { let l = 0, t = 0, n = e; while (n && n !== ph()) { l += n.offsetLeft; t += n.offsetTop; n = n.offsetParent; } return [l, t, e.offsetWidth, e.offsetHeight]; }, b = box(go), a = box(tt), text = (e, st, r, al) => { x.font = `${st.fontWeight} ${st.fontSize} ${st.fontFamily}`; x.fillStyle = st.color; if ('letterSpacing' in x) x.letterSpacing = st.letterSpacing === 'normal' ? '0px' : st.letterSpacing; x.textAlign = 'left'; const m = x.measureText(e.textContent), X = al ? r[0] + (r[2] - m.width) / 2 : r[0] + parseFloat(st.paddingLeft || 0); x.fillText(e.textContent, X, r[1] + r[3] / 2 + 1); if ('letterSpacing' in x) x.letterSpacing = '0px'; };
    x.fillStyle = g.backgroundColor; x.beginPath(); x.roundRect(b[0], b[1], b[2], b[3], Math.min(b[3] / 2, parseFloat(g.borderRadius) || 0)); x.fill(); text(go, g, b, 1); text(tt, s, a); return {cv, parts: {L: [0, k.y - 20, k.x, k.h + 40], R: [k.x + k.w, k.y - 20, W - k.x - k.w, k.h + 40], t: [a[0], a[1] - 4, Math.min(a[2] + 8, W - a[0]), a[3] + 8], b: [b[0] - 2, b[1] - 2, b[2] + 4, b[3] + 4]}}; }

  let kit = null;
  const prep = T => { const id = [T.id, T.cover].join(); if (kit && kit.id === id) return kit.p; const pal = ['blue', 'red', 'yellow', 'white'].includes(T.pal) ? T.pal : 'default'; kit = {id, p: Promise.all([load(T.cover), load(DIR + 'desk-' + pal + '.webp'), load(DIR + 'dice-' + pal + '.webp'), load('pet/idle.webp')])}; return kit.p; };
  DREAM.of['in-paper'] = {ms: MS, land: LAND, hold: .72, prep, FOLD, card, async build(root, T, c, w) {
    const [cover, desk, dice, idle] = await prep(T), W = c.W, H = c.H, dpr = clamp(devicePixelRatio || 1, 1, 2), tk = c.hand.ticket, face = await MORPH.face(T, tk.w, tk.h, Math.max(2, dpr), false, w), cv = h('canvas', {class: 'inp', width: Math.round(W * dpr), height: Math.round(H * dpr), 'aria-hidden': 'true'}), S = stage(cv), P = peel(c, w, W, H, dpr), C = dye(cover, tk.r * PW / tk.w);
    const rgb = s => { const x = h('canvas', {width: 1, height: 1}).getContext('2d'); x.fillStyle = s; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3).map(v => v / 255); }, bg2 = rgb(getComputedStyle(ph()).getPropertyValue('--bg').trim() || '#1c1a18');
    const bs = (() => { const x = h('canvas', {width: 64, height: 8}).getContext('2d'); x.fillStyle = `rgb(${bg2.map(v => v * 255)})`; x.fillRect(0, 0, 64, 8); if (desk) x.drawImage(desk, desk.width * .3, desk.height * .93, desk.width * .4, desk.height * .07, 0, 0, 64, 8); const d = x.getImageData(0, 0, 64, 8).data; return [0, 1, 2].map(o => { const a = []; for (let i = o; i < d.length; i += 4) a.push(d[i]); return a.sort((p, v) => p - v)[a.length >> 1] / 255; }); })();
    const cp = h('canvas', {width: 1024, height: 1024}); { const x = cp.getContext('2d'); x.scale(1024 / 800, 1024 / 1200); if (cover) { const k = Math.max(800 / cover.width, 1200 / cover.height); x.drawImage(cover, (800 - cover.width * k) / 2, (1200 - cover.height * k) / 2, cover.width * k, cover.height * k); } }
    const pc = h('canvas', {width: 480, height: 508}); if (idle) pc.getContext('2d').drawImage(idle, 480, 508, 480, 508, 0, 0, 480, 508); const dk = h('canvas', {width: 2048, height: 1024}); if (desk) dk.getContext('2d').drawImage(desk, 0, 0, 2048, 1024);
    const q = {S, W, H, T, C, F: 603 * Math.max(.72, H / 844), tk, bg: [0, 0, 0], bg2, bs, parts: P.parts, X: {face: S.tex(face), cover: S.tex(cp, 1), page: S.tex(P.cv), desk: S.tex(dk, 1), dice: S.tex(dice || pc), pet: S.tex(pc)}}, A = front(q), B = back(q); root.append(cv); w.around = () => {}; let ln = 0; const tm = setInterval(() => { if (!cv.isConnected) { clearInterval(tm); S.free(); } }, 700);
    const mid = (T2 + T3) / 2;
    return {q, frame(u, n) { const t = u * MS; let tl = 0; if (t >= TL - .01) { if (!ln) ln = n; tl = t - TL + Math.min(500, n - ln); } else ln = 0; w.el.style.visibility = t > 0 ? 'hidden' : ''; if (t < mid) A.draw(t); else if (tl > 440) S.clear(); else B.draw(t); }, wait() {}};
  }};
})();
