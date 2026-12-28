/* 跳：它在四块垫子上跳一串，照着跳回去，每一轮多一块。错一块就输。照原型 play3d.js 的 hopg。 */
const K = require('./_kit.js'), NOTE = [262, 330, 392, 523], NEED = [4, 5, 7], BEAT = [420, 340, 270], UP = .4;
const jump = (s, i, ms, then, arg) => { const p = s.pet; s.fly = { x: p.x, d: p.d, i, t0: s.t, ms, then, arg }; K.pose(s, 'poke', 3); K.later(s, ms, 'land'); };
function show(s) { s.st = 'show'; s.k = 0; K.later(s, 650, 'next', 0); }
function grow(s) { s.seq.push(Math.floor(K.rnd(s) * 4)); show(s); }
const light = (s, i) => { s.lit[i] = 1; K.tone(s, NOTE[i], .3, .18); K.buzz(s, 'tick'); };
module.exports = K.define('hop', {
  pu: c => 3.5 * c.h / 844 + .3,
  init(s) {
    const c = s.cam, far = K.C.distRow(c, .56), d = K.C.distRow(c, .88), w = c.wide(d), x = w * .26;
    Object.assign(s, { pads: [[far, -x], [far, x], [d, -x], [d, x]], r: w * .19, need: NEED[s.lv], seq: [], k: 0, lit: [0, 0, 0, 0], fly: null, st: 'show' }); K.place(s, far + 14, 0, .9); s.pet.d = d + 1; s.pet.x = 0; grow(s);
  },
  on: {
    grow, next(s, i) { if (i >= s.seq.length) return K.later(s, 180, 'you'); jump(s, s.seq[i], BEAT[s.lv] * .8, 'shown', i); },
    you(s) { s.st = 'you'; K.ask(s); K.act(s, 'idle'); },
    land(s) {
      const f = s.fly, p = s.pads[f.i]; s.fly = null; s.pet.d = p[0]; s.pet.x = p[1]; K.squash(s, -3);
      if (f.then === 'bad') { K.tone(s, 150, .5, .22); K.buzz(s, 'stomp'); K.act(s, 'sad'); return K.later(s, 900, 'fin', false); }
      light(s, f.i); if (f.then === 'shown') return K.later(s, Math.max(0, f.t0 + BEAT[s.lv] - s.t), 'next', f.arg + 1);
      if (f.then !== 'last') return; if (s.seq.length >= s.need) { K.act(s, 'cheer'); K.later(s, 500, 'fin', true); } else K.later(s, 420, 'grow');
    },
    fin(s, win) { K.end(s, win); }
  },
  input(s, ev) {
    if (ev.type !== 'down' || s.st !== 'you' || s.fly) return;
    let b = 0, bd = 9; s.pads.forEach((p, i) => { const a = K.C.px(s.cam, p[0], p[1], UP), r = s.r * s.cam.f / p[0], d = Math.hypot((ev.x - a.x) / r, (ev.y - a.y) / r * 1.7); if (d < bd) { bd = d; b = i; } });
    if (bd > 1.35) return;
    const ok = b === s.seq[s.k]; if (ok) s.k++; const last = ok && s.k >= s.seq.length; if (!ok || last) s.st = ok ? 'wait' : 'bad'; jump(s, b, 170, !ok ? 'bad' : last ? 'last' : 'ok');
  },
  /* 停手五秒，它从头再跳一遍给你看 */
  step(s, dt) { s.lit = s.lit.map(v => v * Math.exp(-dt * 4.2)); if (s.st === 'you' && !s.fly && s.idle >= K.IDLE) show(s); },
  view(s) {
    const f = s.fly, c = s.cam; let y = UP;
    if (f) { const u = s.reduced ? 1 : K.clamp((s.t - f.t0) / f.ms, 0, 1), p = s.pads[f.i]; s.pet.x = f.x + (p[1] - f.x) * u; s.pet.d = f.d + (p[0] - f.d) * u; y += Math.sin(u * Math.PI) * 3.4; }
    return {
      pet: Object.assign(K.petView(s), { lift: y / c.pu }),
      things: [K.propView(s)].concat(s.pads.map((p, i) => Object.assign({ id: 'p' + i, img: 'x:pad', d: p[0], X: p[1], r: s.r, on: +Math.min(1, s.lit[i] * 1.4).toFixed(3) }, K.C.put(c, p[0], p[1], 0, s.r * 2, UP)))),
      prog: { n: s.over && s.over.win ? s.need : s.seq.length - 1, of: s.need },
      hint: s.st === 'you' && !f && s.seq.length === 1 ? K.hint(s, 'tap', K.spotAt(s, s.pads[s.seq[0]][0], s.pads[s.seq[0]][1], UP)) : null
    };
  }
});
