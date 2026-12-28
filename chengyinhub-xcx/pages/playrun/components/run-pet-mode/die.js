/* 小游戏里的两种骰子。一、二十面那颗：用 dice 组的身子和滚法（../run-die/engine），颜色跟着四种外观、五种配色走。画在第二块画布上，镜头对齐小游戏那一套。
   const D = createDie({canvas, W, H, dpr, hor, look, pal, reduced, clock, canvas2d, random?, onLost, onHit});
   没有 WebGL、着色器编不过都回 null，外面接着用画好的那张顶着。
   D.put({n, d, x, r, drop})  摆出来，drop 是从上面落下来    D.roll(n) → Promise，停稳了才好    D.glow(true|false|'crit')  停下以后亮哪种颜色
   原地抛起来再落回来，滚远了也会往原来的地方收，照原型 play3d.js 的 spawn / roll。
   二、比大小那颗六面的：和宠物、立着的字画在同一块画布上，谁在前谁盖住谁。平的面、平的光，二维画出来和网页一样。
   const c = cube.spawn(d, x)  摆好，1 朝上    cube.roll(c, n, 随机数)  抛    cube.step(c, 秒) → 'hit' 磕了一下 / 'done' 停稳了    c 是能存成 JSON 的普通对象
   cube.draw(c, look, f)  → draw(画笔, 镜头, 透明度)    cube.blob(c)  地上那摊影子的半径 */
const { createScene } = require('../run-die/engine/scene.js'), { body, FLAT, RAD } = require('../run-die/engine/body.js'), { createRoll, pen } = require('../run-die/engine/roll.js'), { pose, qm, qn, qv, qa } = require('../run-die/engine/geom.js'), { ink } = require('./ink.js'), { shine, fill, hull } = require('./sprites.js'), { EYE } = require('./cam.js');
const { FLY } = require('./games/_kit.js');
const DROP = 13, GRAV = 34;
function createDie(o) {
  // 暂停后仍可能收到旧帧。只让本次启动的循环进入共用骰子引擎。
  let loop = null;
  const clock = {
    now: () => o.clock.now(),
    raf(fn) {
      if (!loop) {
        const tick = () => { if (loop === tick) fn(); };
        loop = tick;
      }
      return o.clock.raf(loop);
    },
    caf(id) { loop = null; o.clock.caf(id); }
  };
  let S = null; try { S = createScene({ ...o, clock }); } catch (e) { return null; }
  if (!S.gl) { S.free(); return null; }
  S.view.hz = o.hor; let B = null, home = null, R = RAD, FL = 0, y = 0, vy = 0, act = null, last, off = false;
  const at = () => ({ d: -B.p[2], x: B.p[0] }), hit = v => { if (o.onHit) o.onHit(Object.assign({ v }, at())); };
  const step = dt => {
    if (act) {
      // 沿用真实轨迹与碰撞。轨迹排好后按剩余时间走，和无 WebGL 时同一拍停稳。
      const left = act.heft && act.heft.left;
      const span = act.remaining;
      act.remaining -= dt;
      if (act.remaining <= 1e-6) { act.skip(); if (!act.done) act.step(dt); }
      else act.step(left > 0 && left < 9 ? dt * left / span : dt);
    } else if (y > 0 || vy > 0) { vy -= GRAV * dt; y += vy * dt; if (y <= 0) { y = 0; if (vy < -3) { B.kick(Math.min(1, -vy / 24)); hit(-vy / 26); vy *= -.42; } else vy = 0; } B.p[1] = FL + y; }
    B.tick(dt);
  };
  const D = {
    scene: S, get up() { return !!B; }, get rolling() { return !!act; }, get high() { return B ? B.p[1] - FL : 0; },
    put(q) {
      if (B || off) return !!B; R = q.r; FL = FLAT(R); home = q;
      try { B = body(S, R, q.n); B.p = [q.x, FL, -q.d]; B.q = pose(q.n, Math.atan2(-q.x, q.d)); B.light(true, true); B.layer.step = step; if (q.drop && !S.reduced) { y = DROP; B.p[1] = FL + y; } S.tick(1); } catch (e) { B = null; D.free(); return false; }
      if (!off) S.start(); return !off;
    },
    roll(n) {
      if (!B || off) return Promise.resolve(false); if (act) act.skip(); y = vy = 0; last = undefined;
      B.light(false); B.tint(null); B.tex(null); B.want('heat', .4, 8);
      const a = act = createRoll(S, B, { ...pen(S.view, R, home.d, home.x, [1.6, 1.7, 1.5, 1.8]), still: S.reduced, random: o.random, beat: (k, d) => { if (k === 'hit') hit(d.k); } });
      a.remaining = FLY / 1000;
      return a.land(n).then(() => { if (off || act !== a) return false; act = null; B.light(true, S.reduced); return true; });
    },
    glow(k) { if (!B || act || k === last || k == null) return; last = k; const c = B.k; B.light(true, true); B.tint(k === 'crit' ? c.crit : k ? c.ok : c.no, 620); B.kick(.8); },
    look: () => Object.assign(at(), { body: B }),
    start() { if (B && !off) S.start(); }, stop() { S.stop(); },
    free() { if (off) return; off = true; act = null; S.free(); B = home = null; }
  };
  return D;
}

/* ---------- 六面 ---------- */
const HALF = 1.5, DOT = { paper: '#fbf4e2', survival: '#ffffff', cyber: '#f3f5fa', stardust: '#f3f5fa', ink: '#1c1f26' };   /* ds-ok 骰子的底和点，照原型 dieTex */
const turnY = a => qa([0, 1, 0], a), LIE = { 1: [0, 0, 0, 1], 6: qa([1, 0, 0], Math.PI), 2: qa([1, 0, 0], -Math.PI / 2), 5: qa([1, 0, 0], Math.PI / 2), 3: qa([0, 0, 1], Math.PI / 2), 4: qa([0, 0, 1], -Math.PI / 2) };
/* 每一面：几点、朝哪、贴图往右是哪、往下是哪 */
const SIDE = [[3, [1, 0, 0], [0, 0, -1], [0, -1, 0]], [4, [-1, 0, 0], [0, 0, 1], [0, -1, 0]], [1, [0, 1, 0], [1, 0, 0], [0, 0, 1]], [6, [0, -1, 0], [1, 0, 0], [0, 0, -1]], [2, [0, 0, 1], [1, 0, 0], [0, -1, 0]], [5, [0, 0, -1], [-1, 0, 0], [0, -1, 0]]];
const PIP = [, [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]].map(l => l.map(i => [60 + i % 3 * 68, 60 + Math.floor(i / 3) * 68]));
const slerp = (a, b, k) => { let c = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; const g = c < 0 ? -1 : 1; c = Math.min(1, c * g); const t = Math.acos(c), s = Math.sin(t), [m, n] = s < 1e-4 ? [1 - k, k] : [Math.sin((1 - k) * t) / s, Math.sin(k * t) / s]; return qn(a.map((v, i) => v * m + b[i] * g * n)); };
const cube = {
  SIDE, LIE,
  spawn: (d, x) => ({ n: 1, k: 0, on: 0, t: 0, home: [x, -d], p: [x, HALF, -d], v: [0, 0, 0], w: [0, 0, 0], q: turnY(.5), q1: turnY(.5) }),
  roll(c, n, rnd) { Object.assign(c, { n, k: c.k + 1, on: 1, t: 0, v: [(c.home[0] - c.p[0]) * .5, 17, (c.home[1] - c.p[2]) * .5], w: [9 + rnd() * 5, 3, 7 + rnd() * 5], q1: qm(turnY(.35), LIE[n]) }); },
  step(c, dt, still) {
    if (!c.on) return ''; c.t += dt; let r = ''; const { p, v } = c, lay = () => { c.on = 0; c.q = c.q1.slice(); p[1] = HALF; return 'done'; }; if (still) return c.t > .2 ? lay() : r;
    v[1] -= GRAV * dt; for (let i = 0; i < 3; i++) p[i] += v[i] * dt; const l = Math.hypot(...c.w); if (l > .01) c.q = qn(qm(qa(c.w.map(n => n / l), l * dt), c.q));
    if (p[1] < HALF) { p[1] = HALF; if (v[1] < -3) r = 'hit'; v[1] *= -.42; v[0] *= .6; v[2] *= .6; c.w = c.w.map(n => n * .62); }
    if (c.t > 1.2) { c.q = slerp(c.q, c.q1, 1 - Math.exp(-dt * 12)); if (c.t > 1.7) return lay(); } return r;
  },
  blob: c => 2.5 * Math.max(.4, Math.min(1, 1 - c.p[1] / 16)),
  /* 哪几面看得见：[几点, 四个角, 点的中心和半径…]，世界里的位置 */
  faces(c) { return SIDE.map(([n, ...a]) => { const [N, U, V] = a.map(e => qv(c.q, e)), at = (s, t) => [0, 1, 2].map(i => c.p[i] + (N[i] + U[i] * s + V[i] * t) * HALF), m = at(0, 0); return { n, N, at, see: N[0] * -m[0] + N[1] * (EYE - m[1]) + N[2] * -m[2] > 0 }; }).filter(f => f.see); },
  draw: (c, look, f) => (x, v, al) => {
    const put = p => { const k = f / -p[2]; return [v.w / 2 + p[0] * k, v.hor + (EYE - p[1]) * k]; }, on = cube.faces(c).map(s => ({ ...s, box: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(e => put(s.at(...e))) }));
    x.globalAlpha = al; if (on.length) fill(x, shine(look, 0, on[0].N, DOT[look]), hull(on.reduce((l, s) => l.concat(s.box), [])));   // 先垫一整块，两面交界的地方才不透出地来
    on.forEach(s => { fill(x, shine(look, 0, s.N, DOT[look]), s.box); const r = s.n === 1 ? 34 : 23, col = shine(look, 0, s.N, s.n === 1 ? ink(look).lit : DOT.ink); PIP[s.n].forEach(([a, b]) => fill(x, col, Array.from({ length: 32 }, (_, i) => put(s.at((a + r * Math.cos(Math.PI * i / 16)) / 128 - 1, (b + r * Math.sin(Math.PI * i / 16)) / 128 - 1))))); }); x.globalAlpha = 1;
  }
};
module.exports = { createDie, cube };
