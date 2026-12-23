/* 小游戏里的那颗骰子：用 dice 组的身子和滚法（../run-die/engine），颜色跟着四种外观、五种配色走。画在第二块画布上，镜头对齐小游戏那一套。
   const D = createDie({canvas, W, H, dpr, hor, look, pal, reduced, clock, canvas2d, random?, onLost, onHit});
   没有 WebGL、着色器编不过都回 null，外面接着用画好的那张顶着。
   D.put({n, d, x, r, drop})  摆出来，drop 是从上面落下来    D.roll(n) → Promise，停稳了才好    D.glow(true|false|'crit')  停下以后亮哪种颜色
   原地抛起来再落回来，滚远了也会往原来的地方收，照原型 play3d.js 的 spawn / roll。 */
const { createScene } = require('../run-die/engine/scene.js'), { body, FLAT, RAD } = require('../run-die/engine/body.js'), { createRoll, field } = require('../run-die/engine/roll.js'), { pose } = require('../run-die/engine/geom.js');
const DROP = 13, GRAV = 34;
function createDie(o) {
  let S = null; try { S = createScene(o); } catch (e) { return null; }
  if (!S.gl) { S.free(); return null; }
  S.view.hz = o.hor; let B = null, home = null, R = RAD, FL = 0, y = 0, vy = 0, act = null, last, off = false;
  const at = () => ({ d: -B.p[2], x: B.p[0] }), hit = v => { if (o.onHit) o.onHit(Object.assign({ v }, at())); };
  const step = dt => {
    if (act) act.step(dt);
    else if (y > 0 || vy > 0) { vy -= GRAV * dt; y += vy * dt; if (y <= 0) { y = 0; if (vy < -3) { B.kick(Math.min(1, -vy / 24)); hit(-vy / 26); vy *= -.42; } else vy = 0; } B.p[1] = FL + y; }
    B.tick(dt);
  };
  const D = {
    scene: S, get up() { return !!B; }, get rolling() { return !!act; },
    put(q) {
      if (B || off) return !!B; R = q.r; FL = FLAT(R); home = q;
      try { B = body(S, R, q.n); B.p = [q.x, FL, -q.d]; B.q = pose(q.n, Math.atan2(-q.x, q.d)); B.light(true, true); B.layer.step = step; if (q.drop && !S.reduced) { y = DROP; B.p[1] = FL + y; } S.tick(1); } catch (e) { B = null; D.free(); return false; }
      if (!off) S.start(); return !off;
    },
    roll(n) {
      if (!B || off) return Promise.resolve(false); if (act) act.skip(); y = vy = 0; last = undefined;
      B.light(false); B.tint(null); B.tex(null); B.want('heat', .4, 8); const F = field(S.view, { near: home.d - 3.2 * R, far: home.d + 1.6 * R }); F.walls[0] = [1, 0, home.x - 2.6 * R]; F.walls[1] = [-1, 0, -home.x - 2.6 * R];
      const a = act = createRoll(S, B, { field: F, still: S.reduced, len: 1.3, random: o.random, beat: (k, d) => { if (k === 'bounce') hit(d.v); }, launch: (p, r) => ({ power: .4, v: [(home.x - p[0]) * .5 + (r() - .5) * 3, 15 * Math.sqrt(R / RAD), (-home.d - p[2]) * .5 + (r() - .5) * 3], w: [(r() - .5) * 26, (r() - .5) * 10, (r() - .5) * 26] }) });
      return a.land(n).then(() => { if (off || act !== a) return false; act = null; B.light(true, S.reduced); return true; });
    },
    glow(k) { if (!B || act || k === last || k == null) return; last = k; const c = B.k; B.light(true, true); B.tint(k === 'crit' ? c.crit : k ? c.ok : c.no, 620); B.kick(.8); },
    look: () => Object.assign(at(), { body: B }),
    start() { if (B && !off) S.start(); }, stop() { S.stop(); },
    free() { if (off) return; off = true; act = null; S.free(); }
  };
  return D;
}
module.exports = { createDie };
