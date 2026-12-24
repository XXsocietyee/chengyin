// 天、星星、纸上的光：放哪些东西、多快、隔多久。数都来自网页 proto/run/src/base.html，行号写在旁边。
const rand = (a, b) => a + Math.random() * (b - a);
const LEFT = 24;                                // 云、霾那几条左右各多铺一点，手机歪的时候不露边
const FROM = 9;                                 // 静的那张图取的是第 9 秒，从那里接着走
const TILE = {                                  // v 每秒往左几像素，n 几屏一循环，lean 手机歪到头挪多少
  far: { v: 4, n: 2, lean: [-12, -4] },         // 5501
  near: { v: 9, n: 2, lean: [-22, -4] },        // 5502
  haze: { v: 6, n: 1, lean: [0, 0] },           // 5499
};
const LEAVES = 6, MOTES = { slow: 36, fast: 62 };   // 5529：每秒 24 到 74，分成慢的一片、快的一片

/* ---------- 星尘 ---------- */
// 网页 220 颗星每秒往前 60，离镜头 3000 到 0（5339–5350）。这里分两片，一片从 2600 飞到 800，三段，每段近一样多倍，一条曲线就够
const FAR = 2600, NEAR = 800, SPEED = 60, STEPS = 3, RATIO = Math.pow(FAR / NEAR, 1 / STEPS);
const fly = (u) => u / (RATIO - (RATIO - 1) * u);   // 越近越快；样式里是 --cy-ease-star-fly
const SHINE = [0, 0.5, 0.72, 0];
function star(i) {
  const z0 = FAR / Math.pow(RATIO, i), s = Math.pow(RATIO, i), ms = (z0 - z0 / RATIO) / SPEED * 1000;
  return { a: { s, o: SHINE[i] }, b: { s: s * RATIO, o: SHINE[i + 1] }, ms, f: fly, o: [[0, ms * 0.4], [0, ms], [ms * 0.45, ms * 0.55]][i] };
}
const LIFE = (FAR - NEAR) / SPEED;
/** 流星（5352）：飞 1.1 秒，走 (-260, +130)；第 5 秒来第一颗，以后每颗出发时再等 8 到 18 秒 */
const METEOR = { ms: 1100, dx: -260, dy: 130, tail: [120, -60], o: 0.85, first: 5, gap: [8, 18] };

/* ---------- 雷暴 ---------- */
// 5506–5514。一次打闪亮两下或三下；每一下 30 毫秒最亮，再用 170 毫秒暗下去
const UP = 0.03, OUT = 0.17, GLOW = 0.22;
/** 从第几秒开始排：返回下一件 { at, kind: 'flash' | 'glow', beats? }。任何一秒里最多亮三下，多出来的云里那一下不亮 */
function storm(t0) {
  let strike = t0 + rand(1.2, 3.2), glow = t0;
  const lit = [];
  let beats = null;
  const plan = () => { beats = Math.random() < 0.6 ? [0, rand(0.09, 0.15), rand(0.26, 0.36)] : [0, 0.12]; };
  plan();
  return () => {
    for (;;) {
      if (strike <= glow) {
        const e = { kind: 'flash', at: strike, beats }; beats.forEach((b) => lit.push(strike + b));
        strike += rand(1.6, 4.8); plan(); return e;
      }
      const at = glow; glow += rand(0.5, 2);
      const all = lit.concat(beats.map((b) => strike + b), at).filter((x) => Math.abs(x - at) < 1.05).sort((a, b) => a - b);
      if (all.some((x, i) => all[i + 3] !== undefined && all[i + 3] - x <= 1)) continue;
      lit.push(at); if (lit.length > 12) lit.splice(0, 6);
      return { kind: 'glow', at };
    }
  };
}
/** 打闪那半秒里亮度怎么走：[毫秒, 亮几成] */
function curve(beats) {
  const at = (t, upto) => beats.slice(0, upto).reduce((k, s) => { const d = t - s; return d < 0 || d >= UP + OUT ? k : Math.max(k, d <= UP ? 1 : 1 - (d - UP) / OUT); }, 0), out = [];
  beats.forEach((s, i) => {
    if (i) out.push([s * 1000 - 1, at(s, i)]);
    out.push([s * 1000, 1], [(s + UP) * 1000, 1]);
    const end = s + UP + OUT; if (beats[i + 1] === undefined || beats[i + 1] - 0.002 > end) out.push([end * 1000, 0]);
  });
  return out.map(([t, k]) => [Math.round(t), +k.toFixed(3)]);
}

/* ---------- 每一套放哪些东西 ---------- */
const box = (x, y, w, h, more = '') => `left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;width:${w.toFixed(1)}px;height:${h.toFixed(1)}px;${more}`;
const pic = (u) => `background-image:url(${u});`;
/** 一直往左的那几条，走完一圈回到头 */
const drift = (v, span) => (t) => { const x = ((t + FROM) * v) % span; return { a: { x: -x }, b: { x: -span }, ms: (span - x) / v * 1000 }; };

/**
 * air 见 story/air.js；part：'' 全放一处（WebView，在字下面），under / over 是 Skyline 的字下面和字上面。
 * 回 { list: [{ k, css, kid, star, lean, end }], tracks, storm }。kid：里面还有一层，外面那层跟手机歪
 */
function build(air, part) {
  const { W, H } = air, list = [], tracks = {}, low = part !== 'over', top = part !== 'under';
  const put = (k, css, o = {}) => list.push(Object.assign({ k, css }, o));
  if (air.k === 'paper') { if (top) put('light', '', { light: true }); return { list, tracks }; }
  if (air.k === 'calm') { if (low) air.tiles.forEach((t, i) => put('st' + i, box(0, t.y, t.w, t.h, pic(t.u)))); return { list, tracks }; }   // 不动的几块
  if (low) put('bg', air.bg ? box(0, 0, W, H, pic(air.bg)) : box(0, 0, W, H, `background-color:${air.tone};`));
  if (air.k === 'star') {
    if (!top) return { list, tracks };
    const n = air.neb, lean = [-20, -13];
    put('neb', box((W - n.w) / 2, (H - n.h) / 2, n.w, n.h, pic(n.u)), { kid: true, lean: [-7.5, -5] });   // 5341
    const deg = 0.004 * 180 / Math.PI;
    tracks.neb = (t) => ({ a: { r: (t + FROM) * deg, o: 0.9 }, b: { r: (t + FROM + 600) * deg, o: 0.9 }, ms: 600000 });
    air.stars.forEach((u, i) => {
      const k = 's' + i; let at = i ? 0 : -1;   // 第二片从第二段开始，两片错开
      put(k, box(0, 0, W, H, pic(u)), { kid: true, star: true, lean });
      tracks[k] = () => { at = (at + 1) % STEPS; return star(at); };
    });
    const [tx, ty] = METEOR.tail, len = Math.hypot(tx, ty), r = Math.atan2(ty, tx) * 180 / Math.PI;
    put('met', box(0, -0.6, len, 1.2, `transform-origin:0 50%;background-image:linear-gradient(90deg,rgba(${air.star},1),rgba(${air.star},0));`));
    let wait = METEOR.first, flying = true;
    tracks.met = () => {
      flying = !flying;
      if (!flying) { const off = { x: -200, y: -200, r, o: 0 }, ms = wait * 1000; wait = rand(...METEOR.gap) - METEOR.ms / 1000; return { a: off, b: off, ms }; }
      const x = W * rand(0.3, 1), y = H * rand(0, 0.45);
      return { a: { x, y, r, o: METEOR.o }, b: { x: x + METEOR.dx, y: y + METEOR.dy, r, o: 0 }, ms: METEOR.ms };
    };
    return { list, tracks };
  }
  Object.keys(TILE).filter((k) => air[k]).forEach((k) => {
    const g = air[k], T = TILE[k], span = W * T.n, wide = span + W + LEFT * 2;
    if (low) put(k, box(-LEFT, g.y, wide, g.h, pic(g.u)), { kid: true, lean: T.lean });
    else ['top', 'bottom'].filter((e) => g[e]).forEach((e) => { put(k + e, box(-LEFT, g[e].y, wide, g[e].h, pic(g[e].u)), { kid: true, lean: T.lean, end: true }); tracks[k + e] = drift(T.v, span); });
    if (low) tracks[k] = drift(T.v, span);
  });
  if (air.rays && low) {
    const R = air.rays; put('rays', box(W * 0.84 - 100, H * 0.075 - 100, 200, 200, pic(R)));
    tracks.rays = (t) => { const deg = ((t + FROM) * 0.02 * 180 / Math.PI) % 360; return { a: { r: deg }, b: { r: 360 }, ms: (360 - deg) / (0.02 * 180 / Math.PI) * 1000 }; };   // 5489
    Object.keys(MOTES).forEach((k) => { const g = air.motes; put(k, box(-g.w, 0, g.w * 2, H, pic(g[k]))); tracks[k] = (t) => { const v = MOTES[k], x = ((t + FROM) * v) % g.w; return { a: { x }, b: { x: g.w }, ms: (g.w - x) / v * 1000 }; }; });
    for (let i = 0; i < LEAVES; i += 1) {   // 5532：每秒 70 到 180，往下 14，每秒转 4 弧度
      const s = rand(4, 9); let first = true;
      put('leaf' + i, box(-s, -s * 0.42, s * 2, s * 0.84, `border-radius:50%;background-color:${air.leaf};`));
      tracks['leaf' + i] = () => { const x = first ? rand(-30, W) : -30, v = rand(70, 180), sec = (W + 30 - x) / v, y = rand(0, H), r = rand(0, 360), q = rand(0, 360); first = false; return { a: { x, y, r, q }, b: { x: W + 30, y: y + 14 * sec, r: r + 229 * sec, q: q + 160 * sec }, ms: sec * 1000 }; };
    }
  }
  if (!air.flash || !top) return { list, tracks };
  put('glow', box(-W * 0.7, -(W * 0.7 - H * 0.12), W * 1.4, W * 1.4, 'opacity:0;background-image:radial-gradient(circle closest-side,rgba(170,185,255,1),rgba(170,185,255,0));'));   // 5509
  put('flash', box(0, 0, air.flash.w * 2, H, `opacity:0;${pic(air.flash.u)}`));
  return { list, tracks, storm: true };
}
/** 两张闪电图，左右翻过来又是两张；cell 一张多宽。整条在屏上怎么摆 */
function strikeAt(cell, W) {
  const i = Math.random() < 0.5 ? 0 : 1, flip = Math.random() < 0.5, x = -i * cell - (cell - W) * Math.random();
  return `transform:translate(${x.toFixed(1)}px,0) scale(${flip ? -1 : 1},1)`;
}

/* ---------- 纸 ---------- */
// 5833：光从左上到右下，最亮的一道在正中，手机往右歪它往右下走，最多走四分之一。分成两半，各自拉长压短，合起来就是那道光
const light = (x) => { const k = 0.5 + Math.max(-1, Math.min(1, x)) * 0.25; return [k * 2, 2 - k * 2].map((s) => `transform:scaleY(${s.toFixed(3)})`); };
function sheen({ W, H, light: day }) {
  const deg = 155.2, a = deg * Math.PI / 180, L = Math.abs(W * Math.sin(a)) + Math.abs(H * Math.cos(a)), w = Math.abs(W * Math.cos(a)) + Math.abs(H * Math.sin(a)), c = day ? '255,255,255' : '255,240,200', o = day ? 0.05 : 0.03;
  return { box: box((W - w) / 2, (H - L) / 2, w, L, `transform:rotate(${deg - 180}deg);`), a: `background-image:linear-gradient(180deg,rgba(${c},0),rgba(${c},${o}));`, b: `background-image:linear-gradient(180deg,rgba(${c},${o}),rgba(0,0,0,.04));` };
}
const lean = (s) => { const [x, y] = String(s || '').split(',').map((v) => Math.max(-1, Math.min(1, Number(v) || 0))); return { x: x || 0, y: y || 0 }; };

module.exports = { build, storm, curve, star, fly, strikeAt, light, sheen, lean, TILE, METEOR, STEPS, RATIO, LIFE, LEFT, FROM, LEAVES, GLOW };
