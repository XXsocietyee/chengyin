/* 把状态机的指令演出来：两颗骰子、宠物的站位和神气、镜头、普通视图、手势。
   不碰 wx，不碰页面：画布、时钟、宠物组件、setData 都由外面给。全场只有这一个循环，stop() 以后什么都不剩。 */
'use strict';
const { createFlow } = require('./flow.js'), { createUi } = require('./ui.js'), { petPort } = require('./pet-port.js'), { puffs } = require('./puff.js'), { flatDie, flatRest } = require('./flat.js'), { BEAT } = require('./beat.js');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), soft = (dt, k) => 1 - Math.exp(-dt * k);

function createStage(o) {
  const { parts, kind, look, pal, clock, run, from, W, H } = o, still = !!o.reduced;
  let scene, die, rival, dust, view, win = null, off = false, raf = null, last = 0, un = null, out = null;
  const open = canvas => { scene = parts.createScene({ canvas, W, H, dpr: o.dpr, look, pal, reduced: still, clock, canvas2d: o.canvas2d, onLost: () => flatten() }); view = scene.view; };
  open(o.canvas);
  const need = run && run.need ? run.need[{ first: 'start', mid: 'mid', end: 'end' }[kind]] : 0, luck0 = kind === 'first' ? 0 : run && run.stat && run.stat.luck || 0;
  const F = view.dist(view.Y(0.4)), Rd = F - 5, rx = W * Rd / view.f * 0.25;
  const dice = hidden => {
    const glless = !scene.gl; die = (glless ? flatDie : parts.makeDie)(scene, { luck: luck0, hidden }); rival = (glless ? flatRest : parts.restDie)(scene, { n: need, d: Rd, x: rx, scale: 1.34 }); dust = puffs(scene);
    un = die.on((k, d) => { d = d || {}; if (k === 'bounce') flow.bounce(d.i || 0, d.v || 0); if (k === 'slow') flow.slow(d.near); });
  };
  const icons = o.icons || (() => '');
  const ui = createUi({ W, H, safe: o.safe || 0, look, clock, reduced: still, set: o.set, icons });
  const pet = petPort(view, o.pet, (t, ms) => ui.say(t, ms));
  const flow = createFlow({ kind, from: !!from, reduced: still, now: clock.now, emit: (who, what, ...a) => { if (!off) (DO[who][what] || DO[who]._)(...a, what); } });

  /* ---------- 宠物：站位用 d（多远）和 x，身子用 sq（拔高、缩）和 ln（歪） ---------- */
  const HOME = [F, -W * F / view.f * 0.1], pose = { d: HOME[0], x: HOME[1], sq: 0, ln: 0, v: 5, eye: false }, at = { d: HOME[0], x: HOME[1] };
  let seen = '', busy = 0, sway = 0, shuf = 0, rollAt = 0, flip = 1, theirs = false;
  const see = (k, f) => { const s = k + f; if (seen === s) return; seen = s; pet.pose(k, f); };
  const eyes = () => { const d = die.at().x - pet.box().x; see(d < -34 ? 'walk' : d > 46 ? 'walkr' : 'walkf', 1); };
  const step = (d, x, v) => { pose.d = d; pose.x = x; pose.v = v || 5; };
  const jolt = v => { if (still) return; pet.squash(-3.2 * v); flip = -flip; pet.lean(flip * 0.8 * v); };
  /* 可以在自己那颗后面、旁边，不许走到前面挡住它：走得比那颗近的时候，身子靠左让开 */
  const clear = (d, x) => { if (d > Rd + 2) return x; const k = Math.min(1, (Rd + 2 - d) / 2), R = rival.body && rival.body.R || 2.75, m = view.dx + (d - view.dz) * (rx - R - 0.4 - view.dx) / (Rd - view.dz) - 6.6; return x > m ? x + (m - x) * k : x; };

  let cz = 0, cx = 0, hot = 0.1, hotTo = 0.1, foe = 0, foeTo = kind === 'end' ? 0 : 0.8, finger = null, burnHold = false;
  const here = () => die.at();
  const DO = {
    act: { _: (payload, type) => o.act(type, payload) }, feel: { _: name => o.feel(name) }, done: { _: () => {} },
    cam: { _: (...a) => { const [z, x] = typeof a[0] === 'number' ? a : [0, 0]; cz = z; cx = x || 0; } },
    rival: { heat: v => { foeTo = v; }, hop: v => rival.hop(v), _() {} },
    die: {
      heat: v => { hotTo = v; }, kick: v => { hot = v; if (die.body && die.body.kick) die.body.kick(0.8); },
      nudge: () => (die.hint ? die.hint() : 0), throw: (v, q) => { rollAt = clock.now(); shuf = 0; die.throw(v, q); },
      land: (n, q) => die.land(n, q).then(r => { if (!off) flow.settled(r); }), abort: () => { const p = die.abort(); if (p && p.then) p.then(() => !off && flow.back()); },
      place: (n, total) => { die.show(); die.throw([0, -1], { tense: 0 }); const p = die.land(n, { tense: 0 }); die.skip(); p.then(() => { if (!off) { die.face(String(total), { ms: 0 }); die.glow(flow.cur ? flow.cur.ok : null); } }); },
      _: (...a) => { const m = a.pop(); if (die[m]) die[m](...a); }
    },
    pet: {
      act: (n, ms) => { if (n === 'idle' && theirs) return; seen = ''; pose.eye = false; busy = ms ? clock.now() + ms : 0; pet.act(n, ms); }, pose: (n, f) => { pose.eye = false; see(n, f); }, watch: () => { pose.eye = true; },
      step: (d, x, v) => step(HOME[0] + d, HOME[1] + x, v), nudge: (d, x, v) => step(pose.d + d, pose.x + x, v), home: v => { step(HOME[0], HOME[1], v); pose.sq = pose.ln = 0; theirs = false; },
      close: u => { const d1 = HOME[0] - 5.7, r = rival.at(), x1 = Math.min(HOME[1], (r.x - r.r - 120 - W / 2) * d1 / view.f); step(HOME[0] + (d1 - HOME[0]) * u, HOME[1] + (x1 - HOME[1]) * u, 4); theirs = false; },
      sq: v => { pose.sq = v; }, ln: v => { pose.ln = v; }, free: () => { pose.eye = false; seen = ''; theirs = true; }, flinch: jolt, squash: v => !still && pet.squash(v), hop: n => !still && pet.hop(n),
      puff: n => { const g = view.ground(at.d - view.dz, at.x - view.dx); dust.add(g[0], g[2], n); }, puffAt: n => { const p = die.pos; dust.add(p.x, p.z, n); }, _() {}
    },
    win: {
      play: q => { ui.calm(); win = parts.playWin(Object.assign({ scene, die, rival, pet, clock, look, pal }, q)); const w = win; w.promise.then(() => { if (!off && win === w) flow.won(); }); },
      skip: () => win && win.skip(), leave: () => { const w = win; win = null; if (w) w.free(); theirs = false; }
    },
    ui: {
      say: (t, ms) => ui.say(t, ms), fly: (i, ms, s1, leap) => ui.fly(i, ms, s1, leap, here), burn: (n, gap, ms) => ui.burn(n, gap, ms, here),
      arrive: ms => ui.arrive(from, view.proj(0, die.r || 1.6, -view.dist(view.Y(0.93))), ms), arrived: () => ui.dot(null), regrab: () => { burnHold = false; if (finger) take(finger); },
      cast: () => { ui.calm(); ui.cast(); }, row: l => { ui.row(l); }, _: (...a) => { const m = a.pop(); if (ui[m]) ui[m](...a); }
    }
  };
  DO.done._ = r => { finger = null; out = r; if (r.off) return o.done(r); o.done(r); };
  dice(!!from);

  /* ---------- 手势 ---------- */
  const mine = p => { const c = here(); return Math.hypot(p.x - c.x, p.y - c.y) < 96; };
  function take(p) { if (!flow.grab()) return; finger = p; hist = [[p.x, p.y, clock.now()]]; moved = 0; mark = 40; charge = 0; }
  let hist = [], moved = 0, mark = 40, charge = 0;
  const hand = {
    down(p) { if (flow.st === 'ask' && mine(p)) { finger = p; burnHold = true; flow.again(true); return true; } if (flow.st === 'wait') { if (!flow.held && mine(p)) { take(p); return true; } return false; } return flow.tap(); },
    move(p) {
      if (!finger) return; const dx = p.x - finger.x, dy = p.y - finger.y, m = Math.hypot(dx, dy); finger = p; if (!flow.held) return;
      die.spin(dx, dy); moved += m; charge = Math.min(1.1, charge + m / 620); if (moved > mark) { mark = moved + 46; o.feel('drag'); jolt(0.18); }
      hist.push([p.x, p.y, clock.now()]); if (hist.length > 6) hist.shift();
    },
    up(cancel) {
      const was = finger; finger = null; burnHold = false; if (!was || !flow.held) return;
      const a = hist[0], b = hist[hist.length - 1], dt = Math.max(16, b[2] - a[2]); flow.cast(cancel ? [0, 0] : [(b[0] - a[0]) / dt, (b[1] - a[1]) / dt]);
    }
  };

  /* ---------- 每一帧 ---------- */
  function frame(ms) {
    if (off) return; const dt = Math.min(0.05, ms / 1000), t = clock.now(); flow.tick(); if (off) return;
    if (flow.held && finger) die.carry(finger, dt);
    view.dz += (cz - view.dz) * soft(dt, cz <= 0 ? 5 : 3.2); view.dx += (cx - view.dx) * soft(dt, 5);
    charge *= Math.exp(-dt * 1.1); if (flow.held) hotTo = 0.14 + 0.7 * Math.min(1, charge);
    hot += (hotTo - hot) * soft(dt, 13); foe += (foeTo - foe) * soft(dt, 11);
    if (!win && flow.st !== 'done') { if (flow.st !== 'roll' && flow.st !== 'net') die.heat(clamp(hot, 0, 1)); rival.heat(clamp(foe * (flow.st === 'wait' && !still ? 0.9 + Math.sin(t / 420) * 0.1 : 1), 0, 1)); }
    if (!theirs) {
      const tx = clear(pose.d, pose.x), ex = tx - at.x, ed = pose.d - at.d, L = Math.hypot(ex, ed), m = still ? L : Math.min(L, dt * pose.v * (1 + L)); if (L > 0.001) { at.x += ex / L * m; at.d += ed / L * m; }
      pet.place({ x: at.x - view.dx, d: at.d - view.dz });
      if (!still && (flow.st === 'net' || flow.st === 'roll')) { const e = Math.min(1, (t - rollAt) / 2600); sway += (5 + e * 9) * dt; pose.ln = Math.sin(sway) * (0.05 + 0.1 * e); if (t > shuf) { shuf = t + 420 - 200 * e; const c = HOME[1] - 0.4; pose.x = c + (pose.x > c ? -0.55 : 0.55); pet.squash(-0.9 - e); } }   // 越滚越坐不住
      if (!still) { if (pose.sq) pet.squash(pose.sq * 210 * dt); if (pose.ln) pet.lean(pose.ln * 150 * dt); }
      if (pose.eye && t > busy) eyes();
    }
    scene.tick(ms); if (off) return;
    ui.step(ms, pet.box(), here()); if (die.flat) ui.flats([die, rival].map(face)); ui.flush();
  }
  const face = k => { const b = k.flat, q = k.at(), z = Math.round(q.r / 66 * 100) / 100; return !b.visible ? '' : `${b.tone || (b.luck && k === die && +b.num <= b.luck ? 'warm' : '')}|${b.num}|transform:translate(${Math.round(q.x - 70)}px,${Math.round(q.y - 70)}px) scale(${z}) rotate(${Math.round(b.rot % 360)}deg)`; };
  const loop = () => { raf = clock.raf(loop); const n = clock.now(), d = n - last; last = n; frame(clamp(d, 1, 50)); };

  /* 显卡丢了：换成静态画面，步骤接着走 */
  function flatten() {
    if (off || !scene.gl) return; const old = [un, die, rival, dust, scene], st = flow.st, r = flow.cur; un(); if (win) DO.win.leave();
    const keep = view; old[1].free(); old[2].free(); old[3].free(); old[4].free(); open(null); scene.gl = null; view.dz = keep.dz; view.dx = keep.dx; dice(false); o.flat && o.flat();
    if (st === 'net' || st === 'roll') { die.throw([0, -1]); if (st === 'roll') DO.die.land(r.n); } else if (r && (st === 'sum' || st === 'show' || st === 'ask')) { DO.die.place(r.n, r.total); if (st === 'show') flow.won(); }
  }

  return {
    flow, ui, pet, hand, frame, get scene() { return scene; }, get die() { return die; }, get rival() { return rival; },
    open() { flow.open(run); ui.flush(); }, start() { if (raf !== null || off) return; last = clock.now(); raf = clock.raf(loop); }, stop() { if (raf !== null) clock.caf(raf); raf = null; },
    geo() { const b = pet.box(); return { die: here(), rival: rival.at(), pet: { x: b.x, t: b.top, b: b.bottom, w: b.w, h: b.h } }; },
    /* 盖在上面的组件要谁做什么：只认真有的方法 */
    cue(who, what, args) { const t = { die, rival, pet }[who]; if (off || !t || typeof t[what] !== 'function' || /^(free|on|land|throw|abort)$/.test(what)) return undefined; if (who === 'pet') theirs = true; return t[what](...(args || [])); },
    /* 交还给故事：路上那颗飞回它原来那个字后面 */
    leave(done) { if (from && out && out.n && !still && kind === 'mid') { const q = here(); die.free(); ui.leave(from, q, out, done); } else done(); },
    free() { if (off) return; off = true; flow.free(); if (raf !== null) clock.caf(raf); raf = null; if (win) { const w = win; win = null; w.free(); } un && un(); die.free(); rival.free(); dust.free(); scene.free(); ui.free(); }
  };
}
module.exports = { createStage, BEAT };
