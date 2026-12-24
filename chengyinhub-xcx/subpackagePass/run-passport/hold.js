// 把页上一样东西拿起来看：从原处揭起，飞到面前，左右拨转到背面，两指放大；再点一下或往下甩，转回正面、贴回原处。时长、弹簧、力度照网页 badge.js 的 LIFT。不碰 wx。
// 东西 = {front 画布, back 画布, w, h 真样子的宽高（谁大谁小只看比例）, win 刚揭起来时图露出几成, rim [白边占宽、高几成], rimC 白边的颜色}
const { clamp, mix } = require('./kit.js');
const UP = 680, DOWN = 520, WIDE = .7, TALL = .54, TOP = .405, TAU = Math.PI * 2, SLOP = 7;
const inout = (u) => (u < .5 ? 4 * u * u * u : 1 - Math.pow(2 - 2 * u, 3) / 2), over = (u) => 1 + 2.70158 * (u - 1) ** 3 + 1.70158 * (u - 1) ** 2;
const spin = ([rx, ry, rz]) => { const [a, b, c, d, e, f] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(rz), Math.sin(rz)]; return [c * e, a * f + b * d * e, b * f - a * d * e, -c * f, a * e - b * d * f, b * e + a * d * f, d, -b * c, a * c]; }; // 一列一列
// 弹簧 [在哪, 多快]
const pull = (v, to, dt, k, z) => { v[1] += ((to - v[0]) * k - v[1] * z) * dt; v[0] += v[1] * dt; };

/* from：在屏上的 {x, y 正中, w, h, rz 弧度}；book() 把揭走以后的书画一格；print 浅印 {c 颜色, a 多深}；gloss 反光；still 减弱动态：直接到位
   frame(毫秒) 画一格，回 false 就是贴回去了；down、move、up 收手指的位置和时刻，up 回 'close' 就是要放下了 */
function createHold(G, { sw, sh, thing, from, book, print, gloss, still }) {
  let u = still ? 1 : 0, dir = 1, rest = 0, dirty = true, live = true, pair = null, done = false; const R = [0, 0], Y = [0, 0], Z = [1, 0], P = [0, 0], Q = [0, 0], fingers = new Map();
  G.lend(); book(); const under = G.copy(), front = G.tex(thing.front), side = { front, back: G.tex(thing.back) };
  const big = Math.min(sw * WIDE / thing.w, sh * TALL / thing.h), W = thing.w * big, H = thing.h * big, win = thing.win || [1, 1];
  function draw() {
    const a = inout(clamp((u - .16) / .84)), peel = Math.sin(clamp(u / .5) * Math.PI) * (still ? 0 : 1), lift = dir > 0 ? over(clamp((u - .1) / .9)) : a, x = mix(from.x, sw / 2, a) + P[0] * a - sw / 2, y = mix(from.y, sh * TOP, a) - Math.sin(a * Math.PI) * 26 + Q[0] * a - sh / 2;
    const w = Math.max(1, mix(from.w, W * Z[0], lift)), h = Math.max(1, mix(from.h, H * Z[0], lift)), rx = R[0] * a - peel * .5, ry = Y[0] * a + peel * .28, M = spin([rx, ry, mix(from.rz, 0, a)]), bk = M[8] < 0, z = peel * 14 + a * 150, open = [mix(win[0], 1, a), mix(win[1], 1, a)];
    G.ready(); G.quad(under, [0, 0, sw, sh], null, { uM: 0, uA: a });
    G.quad(side.front, [from.x - sw / 2, from.y - sh / 2, from.w, from.h], spin([0, 0, from.rz]), { uM: 1, uA: print.a * clamp(u * 9) * (1 - .35 * a), uC: print.c.map((v) => v * (1 - .5 * a)) });
    G.quad(side.front, [x + z * .10, y + z * .13, w * 1.25, h * 1.25], M, { uM: 2, uG: 1.25, uA: .5 / (1 + z / 160) * clamp(u * 9) });
    G.quad(bk ? side.back : side.front, [x, y, w, h], M, { uBk: bk ? 1 : 0, uB: bk ? [0, 0] : thing.rim || [0, 0], uC: thing.rimC || [1, 1, 1], uWin: bk ? [1, 1] : open, uGl: gloss, uTl: [Math.sin(ry) * (bk ? -1 : 1), -rx] });
  }
  const end = () => { if (done) return; done = true; live = false; G.drop(under); G.drop(side.front); G.drop(side.back); G.back(); };
  function close() { if (dir < 0) return; dir = -1; fingers.clear(); pair = null; Y[0] -= Math.round(Y[0] / TAU) * TAU; Y[1] = 0; rest = 0; dirty = true; } // 转到最近的正面再放下
  const span = () => { const [a, b] = [...fingers.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
  return {
    get turned() { return Math.cos(Y[0]) < 0; }, get open() { return live && dir > 0; }, close, end, touch() { dirty = true; },
    // 更清楚的那张到了，换上
    swap(canvas) { if (!live) return; const t = G.tex(canvas); G.drop(side.front); side.front = t; dirty = true; },
    frame(ms) {
      if (!live) return false; const dt = clamp(ms, 1, 34) / 1000; let go = dirty; dirty = false;
      if (dir > 0 && u < 1) { u = Math.min(1, u + dt * 1000 / UP); go = true; } else if (dir < 0) { u = still ? 0 : Math.max(0, u - dt * 1000 / DOWN); go = true; if (u <= 0) { end(); return false; } }
      if (!fingers.size) {
        const n = Math.ceil(dt / .004), h = dt / n;
        for (let i = 0; i < n; i += 1) {
          if (Math.abs(Y[1]) > 2.4) { Y[0] += Y[1] * h; Y[1] *= Math.exp(-h * 1.5); rest = null; } else { if (rest === null) rest = Math.round((Y[0] + Y[1] * .22) / Math.PI) * Math.PI; pull(Y, rest + (dir > 0 ? -.2 : 0), h, 26, 7.4); }
          pull(R, dir > 0 ? .1 : 0, h, 34, 8.6); if (Z[0] <= 1.02 || dir < 0) { pull(Z, 1, h, 170, 24); pull(P, 0, h, 170, 24); pull(Q, 0, h, 170, 24); }
        }
        if (still && dir > 0) { Y[0] = (rest || 0) - .2; Y[1] = R[1] = 0; R[0] = .1; } // 减弱动态：不摆，直接停在那一面
        go = go || [Y, R, Z, P, Q].reduce((s, v) => s + Math.abs(v[1]), 0) > .004;
      }
      if (go || fingers.size) draw(); return true;
    },
    down(id, x, y, t) { if (dir < 0 || !live) return; fingers.set(id, { x, y, sx: x, sy: y, t, vx: 0, vy: 0, far: 0 }); if (fingers.size === 2) pair = { ...span(), z: Z[0], p: P[0], q: Q[0] }; [Y, R, Z, P, Q].forEach((v) => { v[1] = 0; }); },
    move(id, x, y, t) {
      const q = fingers.get(id); if (!q) return; const dt = Math.max(4, t - q.t) / 1000, dx = x - q.x, dy = y - q.y; q.vx = mix(q.vx, dx / dt, .45); q.vy = mix(q.vy, dy / dt, .45); Object.assign(q, { x, y, t, far: Math.max(q.far, Math.hypot(x - q.sx, y - q.sy)) });
      if (pair && fingers.size === 2) { const s = span(); Z[0] = clamp(pair.z * s.d / pair.d, .7, 4); P[0] = pair.p + s.x - pair.x; Q[0] = pair.q + s.y - pair.y; } else if (fingers.size === 1) { const k = 1 / Math.max(1, Z[0]); if (Z[0] > 1.05) { P[0] += dx; Q[0] += dy; } else { Y[0] += dx * .0115 * k; R[0] = clamp(R[0] - dy * .0095 * k, -1.15, 1.15); rest = null; } } // 放大以后是挪着看
      dirty = true;
    },
    up(id, t, cut) {
      const q = fingers.get(id); if (!q) return ''; fingers.delete(id); const two = !!pair; if (fingers.size < 2) pair = null; if (cut) return ''; if (t - q.t > 90) q.vx = q.vy = 0;
      if (!two && !fingers.size && q.far < SLOP) { close(); return 'close'; }
      if (!two && !fingers.size && Z[0] < 1.05 && q.vy > 900 && q.vy > Math.abs(q.vx) * 1.5 && q.y - q.sy > 60) { close(); return 'close'; }
      if (Z[0] <= 1.05) { Y[1] = clamp(q.vx * .0115, -26, 26); rest = null; } dirty = true; return '';
    },
  };
}
module.exports = { createHold, UP, DOWN };
