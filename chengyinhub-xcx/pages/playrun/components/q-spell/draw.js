'use strict';
// 选字的画面和一举一动，照原型 kinds/spell/kind.js。不碰 wx：真机的 index.js 和截图的 demo.js 都用它。
// Play({ canvas, webgl, data, area, look, pal, dice, reduced, clock, out })
//   keep 上一回的 snapshot()：转屏、版面变了重开时接着来
//   out.set(patch) 普通界面要变的几项（字块、手指、拖着的字、缺口按钮）；out.fire(name, detail) 发事件
const { mix, clamp, smooth, fb } = require('../q-kit/u.js');
const { stage } = require('../q-kit/stage.js');
const { shot } = require('../q-kit/shot.js');
const { colors } = require('../q-kit/colors.js');
const { breath, demos } = require('../q-kit/still.js');
const { Mat, glyph, stub, tube, blur } = require('./mat.js');
const { Model, tray, board, FIXED } = require('./model.js');
const S = require('./style.js');
const { lead } = require('../q-kit/lead.js');
const { SMALL } = require('../q-kit/break.js');
const { mark } = require('./pet.js');

const D = 2;
const GX = 96, GY = 48;   // 存抹到哪用的格子
const rimInset = size => Math.min(10, Math.max(2, size - Math.round(size * .74) - 4));
const NEAR = 64;    // 字少放大时，笔画离屏边至少多远：再近从那里起手擦会变成返回
const LEAST = 36;   // 匾上一格最小多大，再小认不清
const FACE = 'CyMaShan,STKaiti,"Kaiti SC",KaiTi,serif';
const SHIFT = [[-0.1, 0.1], [0.1, 0.1], [0.08, -0.08], [-0.08, -0.1], [0, 0.12], [0.12, 0], [-0.12, 0], [0, -0.1]];
const TIP = { first: 2, again: 4, sec: 1.2, most: 2, back: 0.25 };   // 填满了没擦：手停多久示范、隔多久再来、一次多长、最多几次、手碰上来多久收回
const PAD = { survival: 7, cyber: 24, paper: 5, stardust: 8 };

function Play(o) {
  const { clock, out, reduced } = o;
  const C = colors(o.look, o.pal, o.dice), mat = C.mat, cy = mat === 'cyber';
  const m0 = Model(o.keep ? Object.assign({}, o.data, { done: { picks: o.keep.picks } }) : o.data);
  const now = () => clock.now() || Number.EPSILON;   // 首帧也可能收到确认或回执，0 留给未开始
  const steps = o.dice === true;   // 开了掷骰：每一步停手都示范，擦到一半、判错以后也算
  const shows = demos(steps);
  const did = (k) => Object.keys(k.picks || {}).length || k.wet.length || k.bad.length || k.hurt || k.rub;
  const K = o.keep && did(o.keep) ? o.keep : null;   // 看一眼就退出去也会存一份空的：不算做过，开场那一抹照演，不然只剩一张白纸
  // said 这一份已经交过或说过错；wait 在等回执，dim 等久了；won 开始收尾的时刻
  const G = { t: now(), idle: now(), said: false, wait: 0, won: 0, down: false, demo: null, hurt: 0, phase: 'play', ended: false, off: false, dead: false, dim: false, gl: {}, mine: !!(K && K.rub) };   // mine：玩家自己抹过
  // 擦给他看：示范过几次、上次什么时候完、玩家擦过没有、正在示范哪一格、手碰上来的时刻和那时开了多少
  const H = { n: 0, end: -99, rubbed: false, on: null, back: -1, from: 0, lit: false, due: 0, wait: null };
  const modern = !!o.data.modern;
  const area = Object.assign({}, o.area, { bottom: o.area.bottom - 2 });
  // 故事页已在题下留了 46px，窄屏留了 56px。
  if (modern) area.trayTop = area.top + (area.w >= SMALL ? 10 : 0);
  const side = modern ? 0 : lead(area.w, o.dice, true);
  let few = false;
  let deal = side;   // 字块盘让开多少。屏矮、字又多，盘多排一行会把匾上的字挤到认不清：盘照原来摆，字块点一下就能放
  let seen = o.keep ? o.keep.seen : null, L, B, m, st, id;

  // ---------- 摆匾 ----------
  const shape = (ch) => {
    if (G.gl[ch]) return G.gl[ch];
    return (G.gl[ch] = pipe(glyph(ch, B.cw, B.ch, cy ? 1.06 : 0, m0.abc ? S.SANS : FACE)));
  };
  const pipe = (k) => (cy ? tube(k, B.cw, B.ch, Math.max(Math.min(5, B.cw * 0.05), Math.min(8.5, B.cw * 0.03))) : k);
  // 缺口外面露着的那几笔
  const rest = (v) => v.left || (v.left = pipe(stub(v.stub, B.cw, B.ch, cy ? 1.06 : 0, v.o)));
  // 残笔够不够看出这里缺一个字：缺口四周分八面，两面有笔画就够，和网页一样不画圈。末世只剩一面或一点不剩的字才给一圈淡的；城市照网页，一概不画
  const enough = (v) => {
    if (v.see != null) return v.see;
    const s = rest(v), n = new Array(8).fill(0);
    for (let y = 0; y < B.ch; y += 2) for (let x = 0; x < B.cw; x += 2) if (s[y * B.cw + x] > 0.3 && oval(v, x, y) >= 0.94) n[Math.floor((Math.atan2(y / B.ch - 0.5 - v.o[1], x / B.cw - 0.5 - v.o[0]) / Math.PI + 1) * 4) % 8] += 1;
    return (v.see = n.filter((k) => k > B.cw * 0.06).length >= 2);
  };
  const oval = (v, x, y) => { const dx = x / B.cw - 0.5 - v.o[0], dy = y / B.ch - 0.5 - v.o[1]; return Math.sqrt(dx * dx / 0.152 + dy * dy / 0.14) / v.radius; };
  // 缺口的边：一个毛边的椭圆，和网页同一条。毛边往里缩的地方，残笔由 mat.js 的 stub 顺着续进去，不露白
  const dist = (v, x, y) => oval(v, x - v.x, y - v.y) + (fb(x * 1.1 + v.i * 97, y * 1.1) - 0.5) * 0.62;
  const inGap = (list) => (x, y) => { const q = y < B.RH && id[(y | 0) * B.RW + (x | 0)]; return !!q && (!list || list.indexOf(m0.vs[q - 1]) >= 0); };
  const tubeIn = (list) => (c, hw) => { const t = inGap(list); return c.px.some((p) => t((p % hw) * 2, (p / hw | 0) * 2)); };
  const near = (x, y) => { const t = inGap(m0.vs.filter((v) => !m0.char(v))); for (let a = -4; a < 5; a += 4) for (let c = -4; c < 5; c += 4) if (t(x + c, y + a)) return true; return false; };

  function lines() {
    const z = st.make2d(B.RW, B.RH), { RW, RH, px, py, pw, ph, cw, sheet } = B;
    if (!z) return;
    const c = z.ctx;
    c.strokeStyle = '#fff'; /* ds-ok 只当遮罩用 */
    if (mat === 'survival' || cy) {
      c.lineWidth = 1.5 * D;
      const rh = (cy ? 30 : 58) * D, bw = (cy ? 84 : 128) * D, o3 = 3 * D;
      c.beginPath();
      for (let y = (py % rh) - rh, k = 0; y < RH; y += rh, k++) { c.moveTo(0, y); c.lineTo(RW, y); for (let X = (k % 2 ? 0.3 : -0.2) * bw; X < RW; X += bw) { c.moveTo(X, y); c.lineTo(X, y + rh); } }
      c.stroke();
      c.clearRect(px - o3, py - o3, pw + o3 * 2, ph + o3 * 2); // 原型用反向剪裁空出匾，小程序没有，画完擦掉一样
    }
    if (mat === 'survival') { c.lineWidth = 3.4 * D; c.strokeRect(px, py, pw, ph); c.lineWidth = 1.1 * D; c.strokeRect(px + 6 * D, py + 6 * D, pw - 12 * D, ph - 12 * D); }
    if (mat === 'paper') { c.lineWidth = D; c.beginPath(); for (let X = px + 18 * D - cw * 4; X < RW; X += cw / (cw > 200 ? 3 : 2)) if (X > sheet[0] + 14 * D && X < sheet[0] + sheet[2] - 14 * D) { c.moveTo(X, sheet[1] + 22 * D); c.lineTo(X, sheet[1] + sheet[3] - 22 * D); } c.stroke(); }
    const d = c.getImageData(0, 0, RW, RH).data;
    for (let i = 0; i < m.l.length; i++) m.l[i] = d[i * 4 + 3] / 255;
    z.canvas.width = z.canvas.height = 1;
  }

  function build() {
    const set = () => {
      L = tray(m0.tiles.length, area, deal, few);
      const room = modern ? { ...area, top: L.y + L.h + 14 } : area;
      B = board(m0.slots.map((s) => s.ch), room, modern ? area.bottom : L.y - 12, mat, D, few ? NEAR : side);
    };
    set();
    // 开了掷骰、字少：匾和字块加起来不到空当一半的，两样都放大
    if (!modern && steps && area.w >= SMALL && m0.slots.length <= 3 && (B.ph / D + L.h) < (area.bottom - area.top) * 0.5) { few = true; set(); }
    if (deal && Math.min(B.cw, B.ch) < LEAST * D) { deal = 0; set(); }
    st = stage(o.canvas, { w: B.W, h: B.H, dpr: D, type: o.webgl ? 'webgl' : '2d', attrs: { preserveDrawingBuffer: true } });
    if (o.webgl && !st.gl) return false;
    id = new Uint8Array(B.RW * B.RH);
    m = Mat(st, { C, w: B.RW, h: B.RH, board: B.board, sheet: B.sheet, now, bad: (c, hw) => c.px.some((p) => near((p % hw) * 2, (p / hw | 0) * 2)) });
    lines();
    m0.slots.forEach((s, i) => {
      const k = i % B.co, cx = B.px + 18 * D + (m0.rtl ? B.co - 1 - k : k) * B.cw, cyy = B.py + 13 * D + (i / B.co | 0) * B.ch;
      if (FIXED.indexOf(s.kind) >= 0) { stamp(shape(s.ch), cx, cyy, 0); return; }
      const v = m0.vs.find((q) => q.slot === i);
      v.x = cx; v.y = cyy; v.o = v.stub ? v.stub.o : SHIFT[(i * 3) % 8].map((k, j) => k * (j ? 0.6 : 0.2)); // 偏向跟残笔一起来；老题没有，按格号挑，横着少偏，不然切到格子边是一刀直线
      // 新版空格有虚线边。无残笔时居中，毛边最远处也给两侧的线各留 3px；有残笔仍要和服务端轮廓接上。
      v.radius = 1;
      if (modern && !v.stub) {
        v.o = [0, 0];
        const size = Math.min(B.cw, B.ch) / D;
        v.radius = Math.max(1, size - rimInset(size) - 6) / (2 * Math.sqrt(.152) * 1.31 * size);
      }
      for (let y = 0; y < B.ch; y++) for (let X = 0; X < B.cw; X++) { const q = (cyy + y) * B.RW + cx + X, z = (dist(v, cx + X, cyy + y) - 1) * 0.384 * Math.min(B.cw, B.ch); m.v[q] = z; if (z < 0) id[q] = v.no; }
    });
    mark(o.area, B.y + (B.py + B.ph) / D + 3, { tray: L.y + L.h, top: B.y + B.sheet[1] / D, foot: B.y + (B.sheet[1] + B.sheet[3]) / D }, deal, few, modern);
    m0.vs.forEach((v) => { v.off = !!K && K.bad.indexOf(v.i) >= 0; ink(v); });
    // 手指示范时从笔画最多的那一行抹过去
    let top = 0;
    B.dy = B.py + Math.round(B.ph * 0.36);
    for (let y = B.py + 24 * D; y < B.py + B.ph - 24 * D; y += 6) { let su = 0; for (let k = -16; k <= 16; k += 8) for (let X = B.px + (B.pw * 0.2 | 0); X < B.px + B.pw * 0.84; X += 3) su += m.g[(y + k) * B.RW + X]; if (su > top) { top = su; B.dy = y; } }
    bloom();
    m.sync();
    const known = m0.vs.filter((v) => m0.char(v));
    // 重开：只把摸过的那几格摆回来，没摸过的还要玩家自己摸；交过、说过错的不会再交一次
    const wet = K ? known.filter((v) => K.wet.indexOf(v.i) >= 0) : known;
    if (wet.length) m.soak(round(wet));
    if (mat === 'survival') open(wet);
    if (modern) {
      const [x, y, w, h] = B.board;
      for (let t = .02; t < 1; t += .13) m.line(x, y + h * t, x + w, y + h * (t + .06), true);
    } else if (K && K.rub) rubIn(K.rub); else if (reduced || K) lay(known.filter((v) => wet.indexOf(v) < 0));
    if (K) { G.said = K.said; G.off = K.off; G.wait = K.wait ? now() : 0; }
    m.I = modern || reduced || K ? 1 : 0;
    return true;
  }
  // 开场那一抹走的路，k 0～1
  const trail = (k) => { const e = k * k * (3 - 2 * k); return [B.board[0] + B.board[2] * mix(0.24, 0.8, e), B.dy + Math.sin(e * 13) * 12 * D]; };
  // 不演那一抹的（减少动态、做到一半回来）：直接铺上，匾上的字才看得见。放好了没抹开的那几格不算，还要自己抹
  function lay(dry) {
    for (let i = 1, p = trail(0); i <= 40; i++) { const q = trail(i / 40); m.line(p[0], p[1], q[0], q[1], i === 1); p = q; }
    if (dry.length) { m.wipe(inGap(dry)); if (cy) m.dark(tubeAt(dry)); }
  }
  // 抹到哪：整张图 GX×GY 个点，一点一个 0～9。灯管记的是哪几条亮着。换了大小照比例摆回去
  function rubOut() {
    const x0 = 0, y0 = 0, w = B.RW, h = B.RH, a = new Float32Array(m.gw * m.gh); let t = '';
    if (cy) m.co.forEach((c) => { if (c.t0 >= 0 && !c.bad) c.px.forEach((p) => { a[((p / (B.RW >> 1) | 0) >> 1) * m.gw + ((p % (B.RW >> 1)) >> 1)] = 1; }); });
    else for (let i = 0; i < a.length; i++) a[i] = Math.min(1, Math.max(m.R[i], m.Q[i]));
    for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) t += Math.round(9 * (a[Math.min(m.gh - 1, (y0 + h * (j + 0.5) / GY) >> 2) * m.gw + Math.min(m.gw - 1, (x0 + w * (i + 0.5) / GX) >> 2)] || 0));
    return t;
  }
  function rubIn(t) {
    const x0 = 0, y0 = 0, w = B.RW, h = B.RH, v = (i, j) => Number(t[Math.max(0, Math.min(GY - 1, j)) * GX + Math.max(0, Math.min(GX - 1, i))]) / 9;
    const at1 = (x, y) => { const X = (x - x0) / w * GX - 0.5, Y = (y - y0) / h * GY - 0.5, i = Math.floor(X), j = Math.floor(Y); return X < -1 || Y < -1 || X > GX || Y > GY ? 0 : mix(mix(v(i, j), v(i + 1, j), X - i), mix(v(i, j + 1), v(i + 1, j + 1), X - i), Y - j); };
    if (cy) { const hw = B.RW >> 1; m.co.forEach((c) => { let n = 0; c.px.forEach((p) => { if (at1((p % hw) * 2, (p / hw | 0) * 2) > 0.2) n += 1; }); if (!c.bad && n > c.px.length * 0.6) { c.t0 = Math.max(0, now() - 9); c.die = -1; c.arr = null; } }); } else m.rim(at1);
    m.dirty = true;
  }
  // 末世一开场是一整块黑石头：给好的字整格显出来，没有残笔的空位外面抹一圈淡的，数得出有几个
  function open(wet) {
    const own = m0.slots.map((s, i) => { const k = i % B.co; return FIXED.indexOf(s.kind) >= 0 && String(s.ch).trim() ? { x: B.px + 18 * D + (m0.rtl ? B.co - 1 - k : k) * B.cw, y: B.py + 13 * D + (i / B.co | 0) * B.ch } : wet.find((v) => v.slot === i); }).filter(Boolean);
    if (own.length) m.show((x, y) => own.reduce((a, c) => Math.min(a, Math.max(c.x - x, x - c.x - B.cw, c.y - y, y - c.y - B.ch)), 99));
    const bare = m0.vs.filter((v) => !m0.char(v) && !(v.stub && enough(v))), w = 0.384 * Math.min(B.cw, B.ch), off = 9 * (side ? Math.min(1, Math.min(B.cw, B.ch) / (42 * D)) ** 3 : 1);   // 让开屏边以后格子更小：圈贴着空位画，不然出了格子会断
    m.rim((x, y) => bare.reduce((a, v) => (cell([v])(x, y) ? Math.max(a, 0.62 * (1 - Math.min(1, Math.abs((dist(v, x, y) - 1) * w - off) / 7))) : a), 0));
  }
  const cell = (list) => (x, y) => list.some((v) => x >= v.x && x < v.x + B.cw && y >= v.y && y < v.y + B.ch);
  // 缺口连同外面一圈，毛边，不露出方框
  const round = (list) => (x, y) => list.some((v) => cell([v])(x, y) && dist(v, x, y) < 1.6);
  const tubeAt = (list) => { const t = cell(list); return (c, hw) => t((c.px[0] % hw) * 2, (c.px[0] / hw | 0) * 2); };
  function stamp(a, x0, y0, no) {
    const tame = mat === 'stardust' && B.cw < 60 * D ? 0.5 : 1; // 小格子里错太开就认不出是哪个字了
    const dx = Math.round(B.cw * 0.16 * tame), dy = Math.round(B.ch * -0.14 * tame);
    for (let y = 0; y < B.ch; y++) for (let x = 0; x < B.cw; x++) { const i = (y0 + y) * B.RW + x0 + x, on = no && id[i] === no, X = on ? x - dx : x, Y = on ? y - dy : y; m.g[i] = X >= 0 && X < B.cw && Y >= 0 && Y < B.ch ? a[Y * B.cw + X] : 0; }
  }
  // 有残笔：外面一直是残笔，里面是放的字，接不接得上自己看得出，和网页一样；全对以后（sure）换成整个字。
  // 没有残笔的老题：里外一起换字，判错的那格（off）里面那一块错开，一直留到换字
  function ink(v) {
    const ch = m0.char(v), a = ch ? shape(ch) : null;
    if (v.stub && !v.sure) {
      const s = rest(v);
      for (let y = 0; y < B.ch; y++) for (let x = 0; x < B.cw; x++) { const i = (v.y + y) * B.RW + v.x + x, q = y * B.cw + x; m.g[i] = id[i] !== v.no ? s[q] : a ? a[q] : 0; m.f[i] = a ? 1 : 0; }
      return;
    }
    if (a) stamp(a, v.x, v.y, v.off ? v.no : 0);
    for (let y = 0; y < B.ch; y++) for (let x = 0; x < B.cw; x++) { const i = (v.y + y) * B.RW + v.x + x; if (!a) m.g[i] = 0; m.f[i] = a ? 1 : 0; }
  }
  // 星尘：字周围一圈光晕
  function bloom() {
    if (mat !== 'stardust') return;
    const w = B.RW >> 2, h = B.RH >> 2, q = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) q[y * w + x] = m.g[y * 4 * B.RW + x * 4 + 1];
    blur(q, w, h, 4, 3);
    for (let y = 0; y < B.RH; y++) {
      const v = Math.min(h - 1.01, y / 4), j = v | 0, t = v - j;
      for (let x = 0; x < B.RW; x++) { const u = Math.min(w - 1.01, x / 4), i = u | 0, s = u - i, k = j * w + i; m.l[y * B.RW + x] = (q[k] * (1 - s) + q[k + 1] * s) * (1 - t) + (q[k + w] * (1 - s) + q[k + w + 1] * s) * t; }
    }
  }
  function fill(vs) {
    shut(true);
    vs.forEach((v) => { v.off = false; ink(v); });
    bloom();
    m.wipe(inGap(vs));
    m.sync();
    clock.kick(loop);
  }

  // ---------- 手 ----------
  const free = () => !G.dead && !G.won && !G.wait && !(modern && G.hurt) && G.phase !== 'judging' && G.phase !== 'right';
  const covered = (v) => m.cover(inGap([v]), 2) > 0.55;
  const ready = () => m0.full() && (o.data.modern || m0.vs.every(covered));
  const at = (x, y) => m0.vs.find((v) => x >= v.x && x < v.x + B.cw && y >= v.y && y < v.y + B.ch);
  const mine = (x, y) => [(x - B.x) * D, (y - B.y) * D]; // 组件里的 px → 图像素
  const touched = () => { shows.touch(); stopDemo(); shut(); m.I = 1; G.cut = false; G.idle = now(); };

  function put(b, v, sure) {
    if (!free()) return;
    if (m0.full()) anew();
    const r = m0.put(b, v);
    G.said = false;
    fill(r.from ? [r.v, r.from] : [r.v]);
    out.fire('feel', { name: 'touch' });
    G.idle = now();
    told(`${b.t}，放进第 ${m0.vs.indexOf(r.v) + 1} 个空`, sure);
    if (sure && !modern) scrub([r.v]);
  }
  function take(v) {
    if (!free() || !v.tile) return;
    const t = v.tile.t;
    if (m0.full()) anew();
    m0.take(v);
    m0.last = v;
    G.said = false;
    fill([v]);
    if (m0.char(v)) m.soak(round([v])); // 露出服务器揭开的字，本来就看得见
    told(`${t}，拿回来了`);
  }
  // 挪到另一格。看得见的字挪过去还看得见，不用再抹一遍
  function shift(from, to) {
    if (!free()) return;
    const wet = [from, to].map((v) => !!m0.char(v) && covered(v)), t = from.tile.t;
    if (m0.full()) anew();
    if (!m0.move(from, to)) return;
    G.said = false;
    fill([from, to]);
    const seen2 = [wet[0] ? to : null, wet[1] ? from : null].filter((v) => v && m0.char(v));
    if (seen2.length) m.soak(round(seen2));
    out.fire('feel', { name: 'touch' });
    G.idle = now();
    told(`${t}，挪到第 ${m0.vs.indexOf(to) + 1} 个空`);
  }
  // 判错以后：自己放的字全飞回原位，缺口空出来重新放
  function home() {
    const vs = m0.vs.filter((v) => v.tile);
    if (!vs.length) return;
    anew();
    const fit = modern && o.squeeze && o.squeeze();
    const fly = vs.map((v) => {
      const q = L.at(m0.tiles.indexOf(v.tile)), cx = area.w / 2;
      const x = B.x + (v.x + B.cw / 2) / D, y = B.y + (v.y + B.ch / 2) / D;
      const scale = fit ? fit.k : 1;
      return { b: v.tile, dx: cx + (x - cx) * scale - q.x - L.size / 2,
        dy: y + (fit ? (fit.y - y) * (1 - scale) : 0) - q.y - L.size / 2,
        scale: modern ? Math.round(Math.min(B.cw, B.ch) / D * .74) * scale / L.size : 1.12 };
    });
    vs.forEach((v) => { m0.take(v); v.wrong = ''; });
    m0.last = null;
    G.said = false;
    G.idle = now();
    fill(vs);
    const srv = vs.filter((v) => m0.char(v));
    if (srv.length) m.soak(round(srv));
    if (!reduced) G.fly = { list: fly, t: now(), go: false };
    paint();
    out.fire('step', { n: m0.filled(), total: m0.vs.length });
    out.set({ said: modern ? '字已回到上方，重新放' : '字回到下面了，重新放' });
  }
  function told(t, sure) {
    paint();
    const n = m0.filled(), all = m0.vs.length;
    out.set({ said: n < all ? `${t}，还差 ${all - n} 个` : modern ? t + '，可以确认' : sure ? t : `${t}，点一下匾` });
    out.fire('step', { n, total: all });
  }
  // 摸不动的人：点一下匾，没摸过的缺口全算摸过。读屏点字块，放上就算摸过那一格，照网页
  function scrub(list) {
    H.rubbed = true;
    (list || m0.vs).filter((v) => !covered(v)).forEach((v) => {
      if (cy) { m.co.forEach((c) => { const p = c.px[0]; if (c.t0 < 0 && tubeIn([v])(c, B.RW >> 1)) m.touch((p % (B.RW >> 1)) * 2, (p / (B.RW >> 1) | 0) * 2, true); }); return; }
      for (let k = 0; k < 2; k++) for (let y = 0.08; y < 1; y += 0.1) m.line(v.x, v.y + B.ch * y, v.x + B.cw, v.y + B.ch * (y + 0.05), true);
    });
    G.said = false;
    G.idle = now();
    paint();
    clock.kick(loop);
  }
  function judge(t, confirmed) {
    if (G.said || G.cut || !free() || G.down || !ready() || (!confirmed && t - G.idle < (cy ? 0.8 : 0.3))) return;
    if (modern) scrub();
    G.said = true;
    G.wait = t;
    G.dim = false;
    paint();
    shows.done();
    out.fire('answer', { answer: { picks: m0.picks() } });
  }

  let hand = null, tile = null;
  const board_ = {
    down(x, y) {
      if (!free()) return false;
      touched();
      const p = mine(x, y);
      const v0 = (modern || steps) && at(p[0], p[1]);
      hand = { x: p[0], y: p[1], mv: 0, sx: x, sy: y, grab: v0 && v0.tile && (modern || covered(v0)) ? v0 : null };   // 看得见的字能拿起来；还没抹出来的照旧是抹
      G.down = true;
      if (mat === 'stardust') m.touch(p[0], p[1], 1);
      out.fire('busy', { on: true });
      clock.kick(loop);
      return true;
    },
    move(x, y) {
      if (!hand) return;
      if (hand.grab) {
        const v = hand.grab, q = L.at(m0.tiles.indexOf(v.tile)), far = Math.hypot(x - hand.sx, y - hand.sy);
        hand.px = x; hand.py = y;
        if (!hand.on && far <= 6) return;
        if (!hand.on) { hand.on = true; hand.mv = 99; if (modern) paint(); out.fire('feel', { name: 'touch' }); }
        ghost(m0.tiles.indexOf(v.tile), x - q.x - L.size / 2, y - (modern ? 0 : 26) - q.y - L.size / 2, 1.12);
        G.idle = now();
        return;
      }
      if (modern) { if (Math.hypot(x - hand.sx, y - hand.sy) > 10) hand.mv = 99; return; }
      const p = mine(x, y), d = Math.hypot(p[0] - hand.x, p[1] - hand.y);
      if (d < 3 * D) return;
      hand.mv += d / D;
      if (hand.mv > 7) {
        H.rubbed = G.mine = true;
        if (steps) H.n = 0;
        m.line(hand.x, hand.y, p[0], p[1]);
        const v = at(p[0], p[1]);
        if (v) m0.last = v;
        if (G.off) { G.off = false; G.said = false; }
      }
      hand.x = p[0]; hand.y = p[1];
      G.idle = now();
      clock.kick(loop);
    },
    up(x, y) {
      if (!hand) return;
      const h = hand;
      board_.cancel();
      G.cut = false;
      if (h.grab && h.on) {
        const to = modern
          ? at(...mine(x == null ? h.px : x, y == null ? h.py : y))
          : at(...mine(h.px, h.py - 26)) || at(...mine(h.px, h.py));
        if (!to) take(h.grab); else if (to !== h.grab) shift(h.grab, to);
        return;
      }
      if (h.mv >= 7) return;
      const v = at(h.x, h.y);
      if (v) m0.last = v;
      if (m0.full() && !ready()) scrub();
      else if (v && v.tile && (modern || id[(h.y | 0) * B.RW + (h.x | 0)] === v.no)) take(v);
    },
    // 第二根手指、来电、下拉打断：松开手，已经摸出来的留着；正好摸满了也不交，手再碰一下才算
    cancel() {
      if (!hand) return;
      if (hand.on) ghost(-1);
      hand = null;
      G.cut = true;
      G.down = false;
      G.idle = now();
      out.fire('busy', { on: false });
      paint();
      clock.kick(loop);
    },
  };
  // 开着掷骰的：一按下就把那块字拿起来（盖在原处，看着是按下去），拖的时候由渲染层挪，不 setData。没开的照旧
  const live = !o.data.modern && o.dice !== false && !!out.hand;
  const tiles = {
    down(k, x, y) {
      const b = m0.tiles[k];
      if (!b || !free()) return false;
      touched();
      tile = { b, k, x, y, on: false, up: live && !b.v };
      if (tile.up) { out.hand(null); ghost(k, 0, 0, 0.95); out.fire('busy', { on: true }); }
      paint();
      return true;
    },
    move(x, y) {
      if (!tile || (tile.b.v && !steps)) return;
      const dx = x - tile.x, dy = y - tile.y;
      if (o.data.modern) { if (Math.hypot(dx, dy) > 10) tiles.cancel(); return; }
      if (!tile.on && Math.hypot(dx, dy) > 6) { tile.on = true; out.fire('feel', { name: 'touch' }); if (!tile.up) { out.fire('busy', { on: true }); paint(); } }
      if (!tile.on) return;
      if (tile.up) out.hand(dx, dy - 26, 1.12); else ghost(tile.k, dx, dy - 26, 1.12);
    },
    up(x, y) {
      if (!tile) return;
      const q = tile;
      tiles.cancel();
      if (!q.on) { tiles.tap(q.k); return; }
      const v = at(...mine(x, y - 26)) || at(...mine(x, y));
      if (v && q.b.v) { if (v !== q.b.v) shift(q.b.v, v); } else if (v) put(q.b, v);
    },
    cancel() {
      if (!tile) return;
      const on = tile.on || tile.up;
      tile = null;
      G.idle = now();
      if (on) { ghost(-1); out.fire('busy', { on: false }); }
      paint();
      clock.kick(loop);
    },
    tap(k, read) {
      const b = m0.tiles[k];
      if (!b || !free()) return;
      touched();
      if (b.v) take(b.v); else put(b, null, read);
    },
  };
  // 读屏点缺口：放满了就算摸过，摸过的再点拿回来，空的就选中它
  function tapGap(k) {
    const v = m0.vs[k];
    if (!v || !free()) return;
    touched();
    m0.last = v;
    if (m0.full() && !ready()) scrub(); else if (v.tile) take(v); else out.set({ said: `第 ${k + 1} 个空` });
  }

  // ---------- 普通界面 ----------
  // 飞回去：先摆在缺口上，下一拍再放手让它走
  const flown = (b) => {
    const f = G.fly && G.fly.list.find((q) => q.b === b);
    return !f || b.v ? '' : G.fly.go ? 'transform:translate(0px,0px) scale(1);transition:transform .42s ease-out;' : `transform:translate(${f.dx.toFixed(1)}px,${f.dy.toFixed(1)}px) scale(${f.scale.toFixed(3)});transition:none;`;
  };
  let shown = '';
  function paint() {
    const wait = !!G.wait;
    const p = {
      tray: S.tray(L, G.won ? 'won' : wait && G.dim ? 'wait' : ''),
      tiles: m0.tiles.map((b, k) => { const q = L.at(k), off = !!b.v || (tile && (tile.on || tile.up) && tile.b === b); return { k, t: b.t, style: S.tile(C, m, L.size, m0.abc) + S.place(q.x - L.x, q.y - L.y) + (off ? 'opacity:.13;' : '') + flown(b) + (tile && tile.b === b ? 'transform:scale(.95);' : ''), label: b.v ? `${b.t}，已放上，点一下拿回来` : `${b.t}，点一下放进空里` }; }),
      gaps: m0.vs.map((v, k) => ({ k, style: S.gap(B, v, D) + (H.on && H.on.v === v && reduced ? S.glow(C, H.lit) : steps && !G.won && !G.wait && v.wrong && m0.char(v) === v.wrong ? S.pale(mat === 'survival' ? C.k : mat === 'stardust' ? '#1b1b1b' : mat === 'cyber' ? C.bg : m.colors.sheet) : ''),   /* ds-ok 画布里的材料色 */ label: `第 ${k + 1} 个空${m0.char(v) ? `，${m0.char(v)}` : ''}` })),
      locked: wait || !!G.won || !!(modern && G.hurt),
    };
    if (modern && !G.won) {
      const w = B.cw / D, h = B.ch / D, size = Math.round(Math.min(w, h) * 0.74);
      p.gaps.forEach((g, k) => {
        const v = m0.vs[k];
        if (!v.tile && v.srv) return;
        const inset = rimInset(Math.min(w, h));
        if (!v.tile || (hand && hand.on && hand.grab === v)) {
          g.rim = S.rim(C, w - inset, h - inset);
          return;
        }
        g.text = v.tile.t;
        g.chip = S.tile(C, m, size, m0.abc);
        if (p.locked && !G.hurt) g.chip += reduced ? 'opacity:0;transition:none;' : 'opacity:0;transition-delay:' + Math.min(330, 50 + 280 * k) + 'ms;';
      });
    }
    const key = JSON.stringify(p);
    if (key !== shown) { shown = key; out.set(p); }
  }
  const pad = (x, y, on) => out.set({ pad: S.pad(mat, C, B.x + x, B.y + y, on) });
  const ghost = (k, dx, dy, z, a) => out.set(k < 0 ? { ghost: null } : { ghost: { t: m0.tiles[k].t, style: S.tile(C, m, L.size, m0.abc) + S.lift(mat) + S.place(L.at(k).x, L.at(k).y) + `transform:translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px) scale(${z});opacity:${a == null ? 1 : a};` } });

  // ---------- 示范 ----------
  function demo() {
    if (!shows.can() || !free() || G.down || tile || (G.demo && !(G.demo.sweep && now() < G.demo.t))) return;
    const bad = steps && m0.full() && ready() ? m0.vs.find((v) => v.wrong && m0.char(v) === v.wrong) : null;   // 判错了还没换：演换一个字，落在错的那格
    const kind = m0.full() && !bad ? 'rub' : 'put';
    if (kind === 'rub' && ((ready() && !G.cut) || (steps && !G.cut))) return;   // 开了掷骰的，填满没擦归 tip()
    shows.did();
    G.demo = { t: Math.max(now(), G.t + 0.75), kind, v: bad || m0.vs.find((v) => !m0.char(v) || (kind === 'rub' && !covered(v))) || m0.vs[0], k: m0.tiles.findIndex((b) => !b.v), p: null };
    clock.kick(loop);
  }
  function nudge() {
    if (!free() || G.down || tile) return false;
    const v = m0.vs.find((x) => !m0.char(x));
    if (!v) return false;
    G.demo = { t: now(), kind: 'put', v, k: m0.tiles.findIndex((b) => !b.v), p: null };
    clock.kick(loop);
    return true;
  }
  function stopDemo() { if (!G.demo) return; G.demo = null; pad(0, 0, false); ghost(-1); }
  function runDemo(t) {
    const d = G.demo;
    let u = t - d.t;
    if (u < 0) return;
    if (reduced) { // 不动的样子：手指停在该去的地方
      const v = d.v;
      if (!d.p) { d.p = 1; pad((v.x + B.cw / 2) / D, (v.y + B.ch / 2) / D, true); if (d.kind === 'put' && d.k >= 0) ghost(d.k, 0, -10, 1.12); }
      if (u > 1.6) stopDemo();
      return;
    }
    if (d.sweep) {
      const k = clamp(u / 1.15), [X, y] = trail(k);
      if (d.p) { m.line(d.p[0], d.p[1], X, y, !d.p2); d.p2 = 1; }
      d.p = [X, y];
      pad(X / D, y / D, k < 0.97);
      if (k >= 1) stopDemo();
      return;
    }
    if (d.kind === 'rub') {
      const k = clamp(u / 1.15), e = k * k * (3 - 2 * k);
      pad((d.v.x + B.cw * (0.5 + 0.34 * Math.sin(e * 15))) / D, (d.v.y + B.ch * mix(0.14, 0.86, e)) / D, k < 0.97);
      if (k >= 1) stopDemo();
      return;
    }
    if (d.k < 0) { stopDemo(); return; }
    // 字块自己往缺口飞一趟，到边上淡掉，不落进去
    const q = L.at(d.k), dx = B.x + (d.v.x + B.cw / 2) / D - q.x - L.size / 2, dy = B.y + (d.v.y + B.ch / 2) / D - q.y - L.size / 2;
    const k = clamp(u / 1.1), e = k * k * (3 - 2 * k);
    ghost(d.k, dx * e, dy * e - Math.sin(e * Math.PI) * 14, (1 + 0.12 * Math.min(1, e * 6)).toFixed(2), clamp((1 - k) / 0.22).toFixed(2));
    if (k >= 1) stopDemo();
  }

  // ---------- 填满了没擦：自己擦开一小块再合上 ----------
  // 开在缺口里靠边、笔画最多的那一处，露出字的一角。只是画出来的，不算玩家擦的
  function corner(v) {
    const z = Math.min(B.cw, B.ch), r = Math.max(0.2 * z, Math.min(17 * D, 0.32 * z)), cx = v.x + B.cw * (0.5 + v.o[0]), cyy = v.y + B.ch * (0.5 + v.o[1]);
    let best = { v, x: cx, y: cyy, r, a: 0, px: [] }, top = -1;
    for (let k = 0; k < 8; k++) {
      const X = Math.round(cx + Math.cos(k * Math.PI / 4) * B.cw * 0.23), Y = Math.round(cyy + Math.sin(k * Math.PI / 4) * B.ch * 0.22);
      let su = 0;
      for (let y = -r; y <= r; y += 4) for (let x = -r; x <= r; x += 4) if (x * x + y * y < r * r * 0.6) su += m.g[Math.round(Y + y) * B.RW + Math.round(X + x)] || 0;
      if (su > top) { top = su; best = { v, x: X, y: Y, r, a: 0, px: [] }; }
    }
    if (cy) {
      const hw = B.RW >> 1, far = (p) => Math.hypot((p % hw) * 2 - best.x, (p / hw | 0) * 2 - best.y), t = inGap([v]);
      let c = null, d = 1e9;
      m.co.forEach((q) => { if (q.t0 < 0) q.px.forEach((p) => { const z = far(p); if (z < d && t((p % hw) * 2, (p / hw | 0) * 2)) { d = z; c = q; } }); });
      if (c) best.px = c.px.map((p) => [far(p), p]).filter((q) => q[0] < d + r).sort((a, b) => a[0] - b[0]).map((q) => q[1]);
    }
    return best;
  }
  function anew() { H.n = 0; H.end = -99; H.rubbed = false; }
  // 收：手碰上来的慢慢合上，hard 是字换了，当场没有
  function shut(hard) {
    if (!H.on) return;
    if (!hard && !reduced) { if (H.back < 0) { H.back = now(); H.from = m.peek.a; } return; }
    H.on = null; H.lit = false; H.end = now();
    if (m.peek) { m.peek = null; m.dirty = true; }
    if (reduced) paint();
  }
  function tip(t) {
    if (H.on) {
      const u = t - H.on.t, b = H.back < 0 ? 0 : (t - H.back) / TIP.back;
      if (!free()) shut();
      if (u >= TIP.sec || b >= 1) shut(true);
      else if (reduced) { const lit = u > 0.03 && u < 0.7; if (lit !== H.lit) { H.lit = lit; paint(); } } else {
        m.peek.a = H.back < 0 ? smooth(0, 0.42, u) * (1 - smooth(0.72, TIP.sec, u)) : H.from * (1 - smooth(0, 1, b));
        m.dirty = true;
      }
      if (H.on) return true;
    }
    if (o.dice === false || (H.rubbed && !steps) || H.n >= TIP.most || !free() || G.down || tile || G.demo || G.off || !m0.full()) return false;
    const due = Math.max(G.idle + TIP.first, H.end + TIP.again);
    if (t < due - 1e-6) {
      if (H.due !== due) { if (H.wait) H.wait(); H.due = due; H.wait = clock.after(due - t, () => { H.wait = null; H.due = 0; clock.kick(loop); }); }
      return false;
    }
    const v = m0.vs.find((q) => !covered(q));
    if (!v) return false;
    H.n += 1; H.back = -1; H.on = { v, t };
    if (reduced) paint(); else m.peek = corner(v);
    return true;
  }

  // ---------- 每一帧 ----------
  let developed = 0;
  function loop(dt, t) {
    if (G.dead) return false;
    let on = false;
    if (m.I < 1 && !G.wait) { m.I = reduced ? 1 : Math.max(m.I, smooth(0, 0.55, t - G.t)); m.dirty = true; on = true; }
    if (G.demo) { runDemo(t); on = true; }
    if (!modern && tip(t)) on = true;
    // 在等：整块停住，0.4 秒以后字块盘暗下来，等久了匾慢慢明暗，不挪位置
    if (G.wait) {
      const u = t - G.wait;
      if (u > 0.4 && !G.dim) { G.dim = true; paint(); }
      const dk = reduced ? 1 : 1 - 0.2 * breath(u);
      if (dk !== m.dk) { m.dk = dk; m.dirty = true; }
      on = true;
    } else if (m.dk < 1) { m.dk = 1; m.dirty = true; on = true; }
    if (G.hurt) { on = true; if (t - G.hurt >= (cy ? 1.1 : 0.7)) { G.hurt = 0; if (modern || steps) home(); out.fire('settle', { seq: seen.seq }); } }
    if (G.fly) { const u = t - G.fly.t; on = true; if (u > 0.05 && !G.fly.go) { G.fly.go = true; paint(); } else if (u > 0.55) { G.fly = null; paint(); } }
    if (G.won) {
      m.W = clamp((t - G.won - 0.2) / 1.5);
      m.dirty = true;
      // 收场前 0.2 秒已经不变样了，先去存成品图：存图要两三帧，等演完再存，往上移就比网页晚。存了就停住不画，换上图的时候不跳
      if (!G.pic && t - G.won > 1.9) { m.W = 1; m.step(dt, t); m.draw(t); G.pic = snap(); }
      if (G.pic) { if (t - G.won <= 2.1) return true; end(); return false; }
      on = true;
    }
    m.calm = !!G.wait;
    const preview = modern && !G.preview && !G.wait && !G.won && (reduced || t - G.t >= .45);
    // 时钟每帧最多推进 50ms。截匾前补齐显影时间，灯管则按绝对时间点亮。
    const extra = preview ? Math.max(0, .45 - developed - dt) : 0;
    developed += dt;
    const a = m.step(dt + extra, reduced ? t + extra : t);
    if (a) m.draw(t);
    // 原生画布会挡住缺口上的虚线和字块。摆字时只铺一次空匾，确认后再显示动态画布。
    if (preview) {
      G.preview = true;
      const { at, image } = snap();
      image.then(src => {
        if (src && !G.dead) out.set({ plate: { src, style: S.place(at.x, at.y) + 'width:' + at.w + 'px;height:' + at.h + 'px;' } });
      });
    }
    if (!o.data.modern) judge(t);
    return (modern && !G.preview && t - G.t < .5) || on || a || !!G.wait || (!G.said && m0.full() && t - G.idle < 1.2);   // 这一帧刚交出去的也算：石头不像纸会接着洇，不记上就整块停住
  }

  // ---------- 对和错 ----------
  function wrong(ids) {
    const bad = ids ? m0.vs.filter((v) => ids.indexOf(String(v.i)) >= 0) : m0.vs;
    out.fire('feel', { name: 'wrong' });
    bad.forEach((v) => { v.wrong = m0.char(v); });
    // 匾不动、灯也不灭：错的那格笔画接不上。有残笔的本来就接不上，老题把里面那块错开
    const old = (bad.length ? bad : m0.vs).filter((v) => !v.stub);
    if (old.length) { old.forEach((v) => { v.off = true; ink(v); }); bloom(); m.sync(); if (cy) m.soak(round(old)); }
    G.hurt = now();
    paint();
    out.set({ said: '不对，换一个字' });
    clock.kick(loop);
  }
  function right() {
    G.hurt = 0;
    shut(true);
    join();
    stopDemo();
    board_.cancel(); tiles.cancel();
    G.wait = 0;
    m.I = 1;
    G.won = now();
    G.said = true;
    out.fire('feel', { name: 'right' });
    out.set({ said: '对了' });
    if (cy) m.strikeAll(m.C[0], m.C[1]);
    paint();
    clock.kick(loop);
  }
  const join = () => { const L2 = m0.vs.filter((v) => v.off || v.stub); L2.forEach((v) => { v.off = false; v.sure = true; ink(v); }); if (L2.length) { bloom(); m.sync(); } };
  function offline() {
    G.wait = 0;
    m.I = 1;
    G.off = true;
    // 开了掷骰、外壳给「再交一次」的：放好的字留着。别的照旧淡回去，再摸一遍就是再交一次
    const held = (modern || steps) && G.phase === 'off';
    if (!held) { if (cy) m.dark(tubeAt(m0.vs)); else m.wipe(inGap()); }
    out.set({ said: held ? '没交上，可以再交一次' : '没交上，点一下匾再交' });
    paint();
    clock.kick(loop);
  }
  // 要在画完的同一刻叫，隔一帧画布就空了
  function snap() {
    const s = mat === 'survival' || cy ? B.board : B.sheet, p = PAD[mat] * D;
    const x = Math.max(0, s[0] - p), y = Math.max(0, s[1] - p), w = Math.min(B.RW, s[0] + s[2] + p) - x, h = Math.min(B.RH, s[1] + s[3] + p) - y;
    const at2 = { x: B.x + x / D, y: B.y + y / D, w: w / D, h: h / D };
    return { at: at2, image: shot(st, { x: x / D, y: y / D, w: w / D, h: h / D }).catch(() => '') };
  }
  function end() {
    if (G.ended) return;
    G.ended = true;
    const { at, image } = G.pic || (G.pic = snap()), seq = seen ? seen.seq : 0;
    image.then((src) => { if (!G.dead) out.fire('settle', { seq, image: src || '', at }); });
  }

  // 初始化抛错时组件还没拿到 play，换到二维之前要在这里收掉旧画布。
  function dispose(gone) {
    if (G.dead) return;
    G.dead = true;
    clock.stop();
    if (m) m.free();
    if (st) st.free(gone);
    id = null;
    G.gl = {};
  }
  let ok;
  try { ok = build(); }
  catch (err) { dispose(true); throw err; }
  const me = {
    ok,
    demo,
    nudge,
    board: board_,
    tiles,
    tapGap,
    model: m0,
    state: () => ({ B, L, m, G, now }),
    /** 外壳给的 phase 和 receipt。seq 涨了演一次，fail 涨了是没交上 */
    apply(phase, r) {
      if (G.dead) return;
      const rc = r || { seq: 0, fail: 0 }, first = !seen, old = seen || rc;
      seen = { seq: rc.seq, fail: rc.fail, all: !!rc.all };
      G.phase = phase || 'play';
      if (steps && G.phase === 'judging') G.off = false;   // 点了「再交一次」：字没淡，不用等手再摸才算回来
      if (rc.all) { if (first || (old.all && !G.won)) me.skip(); else if (!G.won) right(); return; }
      if (first) return;
      if (rc.seq > old.seq && !rc.ok) { G.wait = 0; m.I = 1; paint(); wrong(rc.wrong); return; }
      if (rc.fail > old.fail || (phase === 'off' && G.wait)) { offline(); return; }
      if (rc.seq > old.seq) { G.wait = 0; m.I = 1; paint(); clock.kick(loop); }
    },
    /** 题面数据变了（提示拿走字、服务器揭开字）；换了题回 false，外面重开 */
    submit() {
      if (!m0.full() || (modern && (G.phase !== 'play' || G.down || tile))) return;
      if (modern && G.cut) touched();   // 拖动中断不交，之后主动按确认算一次新操作
      judge(now(), true);
      clock.kick(loop);
    },
    sync(data) {
      if (!m0.same(data)) return false;
      const n = m0.tiles.length;
      stopDemo();
      if (modern && hand) board_.cancel();
      tiles.cancel();
      const full = m0.full();
      const ch = m0.sync(data);
      if (m0.tiles.length !== n) L = tray(m0.tiles.length, area, deal, few);
      if (ch.length) { if (full) anew(); if (!G.wait) G.said = false; fill(ch); const srv = ch.filter((v) => !v.tile && m0.char(v)); if (srv.length) m.soak(round(srv)); }
      paint();
      if (ch.length) out.fire('step', { n: m0.filled(), total: m0.vs.length });
      return true;
    },
    snapshot: () => ({ picks: m0.picks(), wet: m0.vs.filter((v) => m0.char(v) && covered(v)).map((v) => v.i), said: G.said, bad: m0.vs.filter((v) => v.off).map((v) => v.i), off: G.off, wait: !!G.wait, seen, hurt: !!G.hurt, rub: G.mine || Object.keys(m0.picks()).length ? rubOut() : null }),
    /** 演完的样子 */
    skip() {
      if (G.ended || !(seen && seen.all)) return;
      join(); stopDemo(); shut(true);
      G.wait = 0;
      if (!G.won) { G.won = now(); if (cy) m.strikeAll(m.C[0], m.C[1]); }
      m.I = 1; m.W = 1;
      m.R.fill(1);
      m.co.forEach((c) => { c.arr = null; c.bad = false; c.die = -1; c.t0 = Math.max(0, now() - 9); });
      m.step(0.001, now()); m.draw(now());
      paint();
      end();
    },
    free: dispose,
  };
  if (me.ok) { paint(); out.fire('step', { n: m0.filled(), total: m0.vs.length }); if (K && K.hurt) G.hurt = now(); if (K) shows.touch(); if (!modern && !K && !reduced && m0.blank()) shows.did(); if (!modern && !K && !reduced && m0.blank()) G.demo = { t: G.t + 0.75, sweep: true, p: null }; clock.kick(loop); }
  return me;
}

module.exports = { Play };
