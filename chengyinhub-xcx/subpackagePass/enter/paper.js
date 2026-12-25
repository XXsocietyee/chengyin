'use strict';
/* 纸本进场：票夹这一屏像立体贺卡一样打开，门里是一条街，走进去阿蓬在等。
   怎么演只认 finale/in-paper cc541c6e 的 in-paper.js；接法见 artifacts-enter/MOVE.md。不碰 wx。
     front(o) 票夹那半，cover(o) 交接那一格，back(o) 游戏页那半，三个都给回 Promise（准备的活切成小段，段间 await o.rest()）。
     o：gl, w, h, dpr, make(w, h), rest(), page, die, buddy；纸本另认 pal 配色、seed、art 封面图（没给就从票面上裁）。
     die：两颗骰子的图 {img}，1024×640，大的在左 640 见方，小的在 (656, 0) 360 见方。buddy：{img, cols, w, h}，发呆那一套 32 格。 */
const T = require('./paper-time.js');
const { TL, HAND, HOLD, PW, PL, D2R, SWAY, clamp, mix, sm, fold, walk, lampOf, drift, on } = T;
const { stage, raw } = require('./paper-gl.js');
const { quad, lantern, longs, inside } = require('./paper-land.js');
const { PAPER, paperTexture, fibre, dye } = require('./paper-sheet.js');
const { card } = require('./paper-card.js');
const Cells = require('./pet-cells.js');

const MS = TL + 240;   /* 网页走到底以后这一层就撤了，底下是真的那一屏；这里用 0.24 秒变透 */
const none = () => Promise.resolve(), KITS = new WeakMap();
/* 票在哪（page-shot.js 里正中那张是 card0）：没给票夹的画（游戏页那半）就照票夹现在的排法算，两半的镜头才是同一条。数字照 signup/index.js 的 _glassSync、_glassInit */
const ticket = (o) => {
  const b = ((o.page && o.page.boxes) || []).find((x) => x.id === 'card0'), r = o.w / 750;
  return b || { x: 86.5 * r, y: Math.max(o.h / 2 - 414 * r, 290 * r), w: 577 * r, h: 865 * r };
};

/* 前后两半都要的：编译、地上的纸、门里那块地。同一块画布只备一份 */
async function room(o) {
  const rest = o.rest || none, { make } = o, S = stage(o), pal = PAPER[o.pal] ? o.pal : 'default', P = PAPER[pal], W = o.w, H = o.h; await rest();
  const tk = ticket(o), had = o.keep && o.keep.pal === pal ? o.keep : null, kept = had || { pal };   /* 票夹算好的纸：给了就不重算 */
  const papers = async () => { const sheet = await paperTexture(make, rest, pal, 410, 864); return [0, 1024].map((y) => { const c = make(1024, 1024), x = c.getContext('2d'); x.translate(0, 2048 - y); x.scale(1024 / 410, -2048 / 864); x.drawImage(sheet, 0, 0, 410, 864); return c; }); };   /* 1024×2048 分上下两半画：微信的二维画布一边最多 1365 */
  const pc = make(420, 420), q = { S, W, H, P, pc, tk, F: 603 * Math.max(.72, H / 844), buddy: o.buddy && { cols: 8, ...o.buddy }, X: {} }; pc.getContext('2d').clearRect(0, 0, 420, 420);
  const one = async (name, k, draw) => { const r = kept[name] = kept[name] || await raw(await draw(), k.alpha, rest); q.X[name] = await S.load(r, k, rest); await rest(); };
  await one('fib', { mip: 1, wrap: 'repeat' }, () => fibre(make, rest)); await one('sheet', { mip: 1, wrap: 'mirror' }, papers); await one('longs', { mip: 1, wrap: 'repeat', alpha: 1 }, () => longs(P, make));
  q.X.pet = S.tex(pc, { alpha: 1 });
  if (o.die) await one('dice', { alpha: 1 }, () => { const c = make(1024, 640), d = c.getContext('2d'); d.clearRect(0, 0, 1024, 640); d.drawImage(o.die.img || o.die, 0, 0, 1024, 640); return c; }); q.kept = had ? null : kept; o.keep = null;   /* 只有票夹那半留着，换页时交出去 */
  const big = o.buddy && Cells.fits(o.gl, q.buddy); if (big) { q.cells = S.tex({ empty: 1, ...big }); await Cells.fill({ gl: o.gl, t: q.cells, at: 0, b: q.buddy, make, rest, last: o.last }); await rest(); }
  q.inn = inside(q); q.cam = walk(W, H, q.F, tk); q.lamp = S.mesh(lantern()); return q;
}
const kit = (o) => { let k = KITS.get(o.gl); if (!k) { k = { n: 0, q: room(o) }; KITS.set(o.gl, k); k.q.catch(() => KITS.delete(o.gl)); } k.n += 1; return k; };
const leave = (o, k) => { let gone = false; return () => { if (gone) return; gone = true; k.n -= 1; if (!k.n) { KITS.delete(o.gl); k.q.then((q) => q.S.free()); } }; };

/* 剪纸是从远到近剪的，画要从近到远：前面的先占住，后面被挡住的就不用算光和影子 */
const near = (V) => { const n = V.length, o = new Float32Array(n); for (let i = 0; i < n; i += 36) for (let j = 0; j < 36; j++) o[n - 36 - i + j] = V[i + j]; return o; };

/* ---------- 前半：票夹页 ---------- */
async function front(o) {
  const k = kit(o), rest = o.rest || none, { make } = o, q = await k.q, { S, W, H, F, tk, inn, cam, lamp } = q, { gl } = S, sc = tk.w / PW, hy = tk.y + tk.h, X = q.X, pg0 = o.page.canvas, kx = pg0.width / W, ky = pg0.height / H; await rest();
  const art = o.art || (() => { const c = make(400, 600); c.getContext('2d').drawImage(pg0, tk.x * kx, tk.y * ky, tk.w * kx, tk.h * ky, 0, 0, 400, 600); return c; })();
  const cp = make(1024, 1024), x = cp.getContext('2d'), kc = Math.max(800 / art.width, 1200 / art.height); x.scale(1024 / 800, 1024 / 1200); x.drawImage(art, (800 - art.width * kc) / 2, (1200 - art.height * kc) / 2, art.width * kc, art.height * kc);
  X.cover = S.tex(cp, { mip: 1 }); await rest(); X.page = S.tex(pg0); await rest();
  const C = dye(make, art, (tk.r || 54 / 577 * tk.w) * PW / tk.w); await rest(); const body = S.mesh(near(card({ seed: o.seed }, C, 'front').V)); await rest(); ['card', 'page', 'glow', 'dark'].forEach(S.need); await rest();
  const hall = S.mesh([...quad([[-9, -.03, -10.98], [9, -.03, -10.98], [9, 12, -11], [-9, 12, -11]], [[0, 0], [0, 0], [0, 0], [0, 0]], [.082, .066, .054], 9), ...quad([[-9, -.012, .12], [9, -.012, .12], [9, -.012, -11], [-9, -.012, -11]], [[1, 0], [1, 0], [1, 0], [1, 0]], [.115, .088, .066], 9)]);
  /* 背后那张底：一整块的给第 0 格；中间挖出门洞的给后面，用不着在着色器里一点点丢 */
  const plate = (x0, y0, x1, y1) => quad([[x0, y0, -.09], [x1, y0, -.09], [x1, y1, -.09], [x0, y1, -.09]], [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], [0, 0, 0], 16), pg = S.mesh(plate(-40, -40, 40, 40)), pgd = S.mesh([...plate(-40, -40, -2, 40), ...plate(2, -40, 40, 40), ...plate(-2, 6, 2, 40), ...plate(-2, -40, 2, 0)]), dyn = S.mesh(new Float32Array(12 * 400), 1);
  /* 整页是同一张卡纸，沿票的四条边折：票往下倒，带按钮的一条往上翻；两边带着旁边两张卡、上边带着标题，也都朝人立起来 */
  const X0 = -W / 2 / sc, X1 = -X0, YT = hy / sc, YB = (hy - H) / sc, lo = -.42, hi = PL + .42, hx = PW / 2 + .06, dot0 = [[0, 0], [0, 0], [0, 0], [0, 0]];
  const flaps = (a) => {
    const v = [], flap = (p, ax, len, turn) => {
      const c = Math.cos(turn), s = Math.sin(turn), e = [p[0], p[1], ...[p[1], p[0]].map((n) => [n[0] + ax[0] * len * c, n[1] + ax[1] * len * c, len * s])].map((n) => [n[0], n[1], (n[2] || 0) - .02]);
      const uv = [p[0], p[1], [p[1][0] + ax[0] * len, p[1][1] + ax[1] * len], [p[0][0] + ax[0] * len, p[0][1] + ax[1] * len]].map(([m, n]) => [(m * sc + W / 2) / W, 1 - (hy - n * sc) / H]); v.push(...quad(e, uv, [1, 1, 1], 17));
      /* 纸边 */ const t = .055, nx = [-ax[0] * s * t, -ax[1] * s * t, c * t], ed = (m, n) => v.push(...quad([m, n, n.map((g, i) => g - nx[i]), m.map((g, i) => g - nx[i])], dot0, [1, 1, 1], 18)); ed(e[3], e[2]); ed(e[0], e[3]); ed(e[1], e[2]);
    };
    flap([[-hx, lo + .03], [-hx, hi - .03]], [-1, 0], hx + X0 < 0 ? -X0 - hx : .1, a * .92); flap([[hx, lo + .03], [hx, hi - .03]], [1, 0], X1 - hx, a * .92); flap([[X0, hi], [X1, hi]], [0, 1], YT - hi, a * .42); flap([[X0, lo], [X1, lo]], [0, -1], lo - YB, a * .74); return v;
  };
  const face = [tk.x / W, tk.y / H, tk.w / W, tk.h / H], lampAt = lampOf(HAND, 1);
  const draw = (t, now, idle) => {
    /* 等故事页：灯轻轻晃、忽明忽暗一点点，阿蓬接着喘气；放行以后到交接那一刻正好收回 0 */ const w = idle ? 1 - sm(T.STAY, HAND, t) : 0, br = Math.sin((idle || 0) / 380) * w, ck = (((idle || 0) + T.BREATH / 2) % T.BREATH - T.BREATH / 2) * w;
    t = clamp(t, 0, HAND); const [cx, cy, z, pt, hz] = cam(t), c = { x: cx, y: cy, z, pt, hz }, a = fold(t) * D2R, lit = sm(0, 260, t), see = sm(1080, 1380, t);
    const set = () => { S.begin(c, a, W, H, F, { lit, gl: sm(200, 1300, t) * mix(1.45, lampAt, sm(1900, HAND, t)) * (1 + br * .1), in: sm(300, 1300, t), sw: SWAY.map((f) => f(t)), fe: [0, 0, 0, sm(900, 1500, t)], fc: face }); S.bind(2, X.fib); };
    /* 第 0 格就是玩家眼前这一屏，一个点不差 */ set(); if (!lit) { S.clear(); S.bind(0, X.page); S.draw(pg, 'page'); return; }
    const v = new Float32Array(flaps(a)); gl.bindBuffer(gl.ARRAY_BUFFER, dyn.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, v); dyn.n = v.length / 12;
    if (t >= HAND) { S.clear(); inn.draw(t, c, t); set(); S.draw(lamp, 'glow'); return; }
    /* 从近到远：剪纸、整页的纸，背后的底，再把门里那块地垫到最后面，被挡住的都不算 */
    S.shadow([body, dyn]); S.clear(); S.bind(3, X.cover); S.bind(0, X.page); if (a > .6) S.first([body, dyn]); S.draw(body, 'card'); S.draw(dyn, 'page'); S.draw(a > .02 ? pgd : pg, 'page');
    /* 纸还没立住，门里就已经是真的那块地、那只阿蓬；到交接那一刻和后半第一格是同一张 */
    if (see > 0) { S.behind(() => inn.draw(t, c, t + ck, null, true)); set(); }
    if (a > .02) { if (see < 1) { S.set('uA', 1 - see); S.draw(hall, 'glow'); S.set('uA', 1); } if (w) S.set('uE', [c.x - Math.sin((idle || 0) / 620) * w * .13, c.y, c.z]); S.draw(lamp, 'glow'); }
  };
  /* 空画两次，把驱动里拖着没编的都逼出来，再停回第一格 */ draw(900); await rest(); draw(2400); await rest(); draw(0);
  const off = leave(o, k); return { draw, keep: () => q.kept, off() { off(); Cells.later(); }, grade(n) { S.low = n; } };
}

/* ---------- 后半：游戏页 ---------- 从同一格接着走到掷骰那屏。门框已经在画外，不用画。
   live：底下真的那屏开了以后 {up 骰子离地多高, dy 地平线差几个像素}，照它弹 */
async function back(o) {
  o.last = true; const k = kit(o), rest = o.rest || none, q = await k.q, { S, W, H, F, inn, cam, lamp } = q; q.land = o.land; let extra = 0, late = 0;
  const paint = (t, clock, live) => {
    const [x, y, z, pt, h0] = cam(clamp(t, HAND, TL)), c = { x, y, z, pt, hz: h0 + (live ? live.dy || 0 : 0) }, l = { lit: 1, gl: lampOf(t, z), in: 1, fe: [0, 0, 0, 1] };
    S.begin(c, Math.PI / 2, W, H, F, l); S.clear(); inn.draw(t, c, clock, live && { up: live.up || 0 });
    S.begin(c, Math.PI / 2, W, H, F, l); S.bind(2, q.X.fib); if (z > -2.4) S.draw(lamp, 'glow');
  };
  const draw = (t, now, live) => { t = Math.max(HAND, t); paint(on(t, extra), t + late, live); if (t > TL) inn.veil(1 - sm(TL, MS, t)); };
  draw(3400); await rest(); draw(HAND);
  return { draw, foot: inn.foot, off: leave(o, k), grade(n) { S.low = n; },
    /* 骰子没到，已经等了 ms：接着往里走，越走越慢，8 秒以后不再走，灯和阿蓬照样动。到了就照旧 draw(HOLD 以后的时刻)，不会往回跳 */
    wait(ms) { late = Math.max(0, ms); extra = drift(late); paint(Math.min(TL, HOLD + extra), HOLD + late, null); } };
}

/* 交接那一格：票夹停着时先画好存成一张，换页时两边都放它。门里的街，不是平色 */
async function cover(o) { const b = await back(o), k = KITS.get(o.gl), q = await k.q; b.draw(HAND); const c = q.S.shot(o.make); b.off(); return c; }

module.exports = { AA: true, ART: true /* 要干净的封面原图：染卡纸、贴门扇，票面上的字不带进去 */, MS, HAND, HOLD, STAY: T.STAY, /* 底下那屏从 4240 开始搭，没画出来就停在 4500 */ LAND: T.OPEN, SHOW: TL, GRADES: 2, after: T.after, front, cover, back };
